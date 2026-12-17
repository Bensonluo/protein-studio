/* UI contract fixtures only: synthetic heavy-atom coordinates test the
   interface overview card; no protein prediction, real scientific results
   or production API mutation. ChimeraX `interfaces` conventions: a chain
   pair is an interface from 300 A^2 buried, a residue is an interface
   residue from 15 A^2 buried. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=(v)=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// Only the atoms the rules read, placed by hand.
// A1 CB / A2 CB: one clash inside chain A (not counted for any chain pair).
// B1 ND2 2.0 A from the CA of A1: one cross-chain clash A-B.
// B1 OD1 2.73 A from OG of A3: one polar contact A-B; OD1 also sits 2.2 A
// from the C and CA of A3: two more cross-chain clashes.
// C1 NH1 3.0 A from OE1 of D1: one salt bridge C-D. E is far from everything.
const residues=[
 ['ALA','A',1,{N:[0,0,0],CA:[1.46,0,0],C:[2.5,1,0],CB:[2.5,-1,0]}],
 ['ALA','A',2,{N:[6,0,0],CA:[7.46,0,0],C:[8.5,1,0],CB:[4.7,-1.5,0]}],
 ['SER','A',3,{N:[11.5,0,0],CA:[12.96,0,0],C:[14,1,0],OG:[13,0,2.4]}],
 ['ASN','B',1,{N:[30,0,0],CA:[31.46,0,0],ND2:[1.46,0,2],OD1:[14.3,0,0]}],
 ['ARG','C',1,{N:[50,0,0],CA:[51.46,0,0],NH1:[20.5,0,0]}],
 ['GLU','D',1,{N:[60,0,0],CA:[61.46,0,0],OE1:[17.5,0,0]}],
 ['GLY','E',1,{CA:[200,0,0]}]
];
let serial=0;
const pdbOf=list=>list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c)).join('\n')).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_io\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} . ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const allJobs=[mkJob('io-a',['A','B','C','D','E']),mkJob('io-cif',['A','B']),mkJob('io-empty',['A','B']),mkJob('io-single',['A']),mkJob('io-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/io-models/samples/1',structureFormat:'pdb'}])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'io-a/structure':fullPdb,'io-cif/structure':cifOf(residues),'io-empty/structure':'END\n','io-models/structure':fullPdb,'io-models/samples/1':cifOf(residues)};
const fetched={};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return allJobs;
 if(byId[url.pathname.split('/')[3]])return byId[url.pathname.split('/')[3]];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const text=async(locator)=>locator.textContent();
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-matrix',{timeout:20000});}
async function runExpectingError(page){await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-error',{timeout:20000});return text(page.locator('#interface-overview-error'));}
const rows=page=>page.locator('#interface-overview-matrix tbody tr[data-edge]');
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i),count:state.interfaceOverviewResidues}));
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined){fetched[key]=(fetched[key]||0)+1;return route.fulfill({contentType:'text/plain',body:files[key]});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===5);

 // 1. Card needs a completed multi-chain structure, starts idle and sits before the three detail cards.
 await mount(page,'io-a');
 assert.equal(await page.locator('#interface-overview-card').count(),1);
 assert.equal(await page.locator('#interface-overview-matrix').count(),0);
 assert.match(await text(page.locator('#interface-overview-card')),/界面总览/);
 const order=await page.evaluate(()=>['interface-overview-card','interface-bonds-card','interface-area-card','clash-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order.every((top,i)=>i===0||top>order[i-1]),`card order ${order}`);
 await mount(page,'io-single');
 assert.equal(await page.locator('#interface-overview-card').count(),0);
 checks.push('card shown only for multi-chain structures, idle until requested, placed before the detail cards');

 // 2. One record per chain pair, sorted by area, with the hand-placed counts.
 await mount(page,'io-a');await run(page);
 assert.equal(await rows(page).count(),4);
 const texts=await rows(page).allTextContents();
 const pairs=texts.map(t=>t.replace(/↔/,'').replace(/\s+/g,''));
 assert.deepEqual(pairs.map(p=>p.slice(0,2)),['AB','CD','BD','AD']);
 assert.match(texts[0],/3/);assert.match(texts[0],/0/);assert.match(texts[1],/1/);
 const cells=t=>t.split('\t').map(s=>s.trim());
 const rowCells=await rows(page).first().evaluate(tr=>[...tr.children].map(td=>td.textContent.trim()));
 assert.deepEqual(rowCells.slice(2),['3','0','1','5','否'],'A-B: 3 interface residues, 0 salt, 1 polar, 5 cross-chain clashes, not an interface');
 const cd=await rows(page).nth(1).evaluate(tr=>[...tr.children].map(td=>td.textContent.trim()));
 assert.deepEqual(cd.slice(2),['2','1','0','0','否'],'C-D: one salt bridge');
 assert.equal(await text(page.locator('[data-stat="interfaces"] b')),'0');
 assert.match(await text(page.locator('[data-stat="largest"] b').first()),/^95 Å²$/);
 checks.push('per-pair records: area order, interface residues, salt bridges, polar contacts and cross-chain clashes match the fixtures');

 // 3. Network diagram: one node per chain, one line per pair, dotted below half the largest interface.
 const network=await page.evaluate(()=>({nodes:document.querySelectorAll('#interface-overview-card .io-node').length,labels:[...document.querySelectorAll('#interface-overview-card .io-node-label')].map(t=>t.textContent),edges:document.querySelectorAll('#interface-overview-card .io-edge').length,dotted:document.querySelectorAll('#interface-overview-card .io-edge[stroke-dasharray]').length,edgeLabels:[...document.querySelectorAll('#interface-overview-card .io-edge-label')].map(t=>t.textContent)}));
 assert.deepEqual(network,{nodes:5,labels:['A','B','C','D','E'],edges:4,dotted:3,edgeLabels:['95']});
 checks.push('chain network: 5 nodes, 4 edges, 3 dotted, only the largest interface labelled');

 // 4. Row click / keyboard highlights interface residues; second click and clear button remove them.
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows(page).first().click();
 await page.waitForFunction(()=>state.interfaceOverviewResidues===3,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','A:3','B:1']);
 assert.ok(await page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).every(a=>a.style.cartoon)),'highlight keeps the cartoon');
 assert.equal(await rows(page).first().getAttribute('aria-current'),'true');
 await rows(page).first().focus();await page.keyboard.press('Space');
 await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000});
 assert.equal(await rows(page).first().getAttribute('aria-current'),null);
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.interfaceOverviewResidues===2,null,{timeout:8000});
 await page.click('#interface-overview-clear');
 await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 checks.push('row, keyboard and clear button highlight interface residues in the 3D viewer and clear again');

 // 5. The three detail cards are filled by the same run, without their own fetch.
 assert.equal(await page.locator('#interface-bonds-matrix tbody tr[data-bond]').count(),2);
 assert.equal(await page.locator('#interface-area-matrix tbody tr[data-pair]').count(),4);
 assert.match(await text(page.locator('#clash-card')),/没有发现重原子空间冲突|显示全部/);
 assert.equal(await text(page.locator('[data-stat="total"] b').last()),'6');
 checks.push('one run fills the bonds, area and clash cards');

 // 6. Accessibility and layout: scopes, table and diagram labels, no page overflow.
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#interface-overview-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#interface-overview-matrix').getAttribute('aria-label'),diagram:document.querySelector('#interface-overview-card .io-network').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&a11y.diagram&&!a11y.overflow);
 checks.push('accessibility: th scopes, table and diagram labels, no overflow');
 await page.locator('#interface-overview-card').scrollIntoViewIfNeeded();
 await page.locator('#interface-overview-card').screenshot({path:path.join(artifacts,'interface-overview-card.png')});

 // 7. Empty file refuses; mmCIF input and a ranked sample's own file work; result cached per structure.
 await mount(page,'io-empty');
 assert.match(await runExpectingError(page),/没有可分析的重原子/);
 await mount(page,'io-cif');await run(page);
 assert.equal(await rows(page).count(),4);
 await mount(page,'io-models');
 await page.evaluate(()=>{switchViewerModel(1);});
 await page.waitForFunction(()=>state.modelIndex===1,null,{timeout:8000});
 await run(page);
 assert.equal(await rows(page).count(),4);
 assert.ok(fetched['io-models/samples/1']>=1);
 await mount(page,'io-a');
 assert.equal(await rows(page).count(),4,'cached summary is restored without recomputing');
 assert.equal(await page.locator('#interface-bonds-matrix tbody tr[data-bond]').count(),2);
 checks.push('empty file refuses; mmCIF parses; ranked samples use their own file; results cached per structure');

 // 8. Pure anchors for the join.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceInterfaceOverview,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const area={pairs:[{first:'A',second:'B',area:950,polar:.4,residues:[{resn:'ALA',chain:'A',resi:1,buried:40},{resn:'LEU',chain:'B',resi:2,buried:15},{resn:'GLY',chain:'A',resi:3,buried:14.9}]},{first:'B',second:'C',area:299.9,polar:0,residues:[]},{first:'A',second:'C',area:1,polar:0,residues:[{resn:'ALA',chain:'C',resi:9,buried:16}]}],chains:['A','B','C'],truncated:false};
  const bonds={rows:[{type:'salt',first:{chain:'B',resi:2},second:{chain:'C',resi:5}},{type:'salt',first:{chain:'C',resi:5},second:{chain:'B',resi:2}},{type:'polar',first:{chain:'A',resi:1},second:{chain:'B',resi:2}}]};
  const clash={rows:[{first:{chain:'A',resi:1},second:{chain:'A',resi:4}},{first:{chain:'C',resi:5},second:{chain:'B',resi:2}},{first:{chain:'A',resi:1},second:{chain:'B',resi:2}}]};
  const s=api.summarize({area,bonds,clash,chainSasa:{A:900,B:400,C:100}});
  chk('300 A^2 is an interface, 299.9 is not',s.edges[0].isInterface===true&&s.edges[1].isInterface===false&&s.interfaces===1,s.edges.map(e=>e.isInterface));
  chk('15 A^2 is an interface residue, 14.9 is not',s.edges[0].residues===2&&s.edges[0].residueList.length===2,s.edges[0].residues);
  chk('salt / polar / clash counts join on the unordered chain pair',s.edges[0].salt===0&&s.edges[0].polar===1&&s.edges[0].clashes===1&&s.edges[1].salt===2&&s.edges[1].clashes===1&&s.edges[2].clashes===0,[s.edges[0].salt,s.edges[0].polar,s.edges[0].clashes,s.edges[1].salt]);
  chk('same-chain clashes stay out of every pair',s.edges.every(e=>e.clashes<2));
  chk('nodes carry chain SASA and interface count',JSON.stringify(s.nodes.map(n=>[n.chain,n.sasa,n.interfaces]))===JSON.stringify([['A',900,1],['B',400,1],['C',100,0]]),s.nodes);
  chk('edge order and maximum follow the area result',s.maxArea===950&&s.edges[2].area===1);
  chk('defaults are the ChimeraX ones',s.areaCutoff===300&&s.residueCutoff===15);
  const custom=api.summarize({area,bonds,clash,chainSasa:{}},{areaCutoff:100,residueCutoff:1});
  chk('cutoffs are adjustable',custom.interfaces===2&&custom.edges[2].residues===1);
  const bare=api.summarize({area});
  chk('missing bonds and clash results count as zero',bare.edges.every(e=>e.salt===0&&e.polar===0&&e.clashes===0));
  let thrown='';try{api.summarize({});}catch(error){thrown=error.message;}
  chk('missing area result is refused',thrown==='缺少界面面积结果',thrown);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure join anchors');
 checks.push(`pure join: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'interface-overview-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
