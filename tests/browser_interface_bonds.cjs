/* UI contract fixtures only: synthetic heavy-atom coordinates with
   hand-placed donor / acceptor / charged groups test the interface
   salt-bridge and polar-contact card; no protein prediction, real
   scientific results or production API mutation.
   Criteria: salt bridge = charged N (Lys NZ, Arg NE/NH1/NH2) to charged O
   (Asp OD1/OD2, Glu OE1/OE2) within 4.0 A (Barlow & Thornton 1983); polar
   contact = donor to acceptor heavy atoms within 3.5 A, an approximation
   of a hydrogen bond in structures without hydrogens. Cross-chain only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=(v)=>v.toFixed(3).padStart(8);
const atom=(i,name,resn,ch,rn,c,alt='')=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)}${alt||' '}${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// A residue needs only the atoms the criteria read; backbone N / O let the
// parser see proper residues and cover the proline / backbone rules.
const residues=[
 ['LYS','A',1,{N:[-5,0,0],CA:[-4,1,0],C:[-3,0,0],O:[-3,-1,0],NZ:[0,0,0]}],          // salt bridge to Asp B1
 ['GLU','A',2,{N:[9,0,0],CA:[10,1,0],C:[11,0,0],O:[11,-1,0],OE1:[10,0,0]}],          // salt bridge + polar contact to Arg B1
 ['SER','A',3,{N:[19,0,0],CA:[20,1,0],C:[21,0,0],O:[21,-3,0],OG:[20,0,0]}],          // polar contact to His B1
 ['LYS','A',4,{N:[29,0,-5],CA:[30,1,-5],C:[31,0,-5],O:[31,-1,-5],NZ:[30,0,-5]}],          // 4.1 A from Asp B2: no bond
 ['ASP','A',5,{N:[39,0,-5],CA:[40,1,-5],C:[41,0,-5],O:[41,-1,-5],OD1:[40,0,-5]}],         // same chain as Arg A6: ignored
 ['ARG','A',6,{N:[42,0,-5],CA:[43,1,-5],C:[44,0,-5],O:[44,-1,-5],NH1:[43,0,-5]}],
 ['PRO','A',7,{N:[50,0,-5],CA:[51,1,-5],C:[52,0,-5],O:[52,-1,-5]}],                      // proline backbone N is not a donor
 ['ASP','B',1,{N:[4,3,0],CA:[5,4,0],C:[6,3,0],O:[6,2,0],OD1:[3.8,0,0],OD2:[4,0,1]}],
 ['ARG','B',1,{N:[13,3,0],CA:[14,4,0],C:[15,3,0],O:[15,2,0],NH1:[13,0,0]}],
 ['HIS','B',1,{N:[24,3,0],CA:[25,4,0],C:[26,3,0],O:[26,2,0],ND1:[23.4,0,0]}],
 ['ASP','B',2,{N:[35,3,0],CA:[36,4,0],C:[37,3,0],O:[37,2,0],OD1:[34.1,0,0]}],
 ['GLN','B',9,{N:[53,3,0],CA:[54,4,0],C:[55,3,0],O:[55,2,0],OE1:[52.9,0,0]}],
];
let serial=0;
const pdbOf=(list,altOf=()=> '')=>list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c,altOf())).join('\n')).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_ib\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} . ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
// Second copy of every residue as altloc B at 1 A closer: altloc A / blank must win.
const shift=([resn,ch,rn,atoms])=>[resn,ch,rn,Object.fromEntries(Object.entries(atoms).map(([k,c])=>[k,c.map(v=>v+1)]))];
const altlocPdb=pdbOf([...residues,...residues.map(shift)],()=> 'B')+pdbOf(residues);
const caOnly=residues.map(([resn,ch,rn])=>atom(++serial,'CA',resn,ch,rn,[rn,0,0])).join('\n')+'\n';
const bond=(type,a,b,atoms,d)=>({type,a,b,atoms,d});
const EXPECT=[bond('salt','LYS A1','ASP B1','NZ–OD1',3.8),bond('salt','GLU A2','ARG B1','OE1–NH1',3.0),bond('polar','SER A3','HIS B1','OG–ND1',3.4)];
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAAAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const allJobs=[mkJob('ib-a',['A','B']),mkJob('ib-cif',['A','B']),mkJob('ib-alt',['A','B']),mkJob('ib-ca',['A','B']),mkJob('ib-single',['A']),mkJob('ib-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/ib-models/samples/1',structureFormat:'pdb'}])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'ib-a/structure':fullPdb,'ib-cif/structure':cifOf(residues),'ib-alt/structure':altlocPdb,'ib-ca/structure':caOnly,'ib-models/structure':fullPdb,'ib-models/samples/1':cifOf(residues)};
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
async function run(page){await page.click('#interface-bonds-run');await page.waitForSelector('#interface-bonds-matrix',{timeout:20000});}
async function runExpectingError(page){await page.click('#interface-bonds-run');await page.waitForSelector('#interface-bonds-error',{timeout:20000});return text(page.locator('#interface-bonds-error'));}
const rows=page=>page.locator('#interface-bonds-matrix tbody tr[data-bond]');
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i),lines:state.interfaceBondLines}));
const same=(a,b)=>Math.abs(a-b)<=1e-6;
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===6);

 // 1. Card needs a completed multi-chain structure and starts idle.
 await mount(page,'ib-a');
 assert.equal(await page.locator('#interface-bonds-card').count(),1);
 assert.equal(await page.locator('#interface-bonds-matrix').count(),0);
 assert.match(await text(page.locator('#interface-bonds-card')),/盐桥/);
 await mount(page,'ib-single');
 assert.equal(await page.locator('#interface-bonds-card').count(),0);
 checks.push('card shown only for multi-chain structures, idle until requested');

 // 2. Bonds equal the hand-placed anchors; same-chain and out-of-range pairs are absent.
 await mount(page,'ib-a');await run(page);
 assert.equal(await rows(page).count(),3);
 const texts=await rows(page).allTextContents();
 assert.match(texts[0],/盐桥/);assert.match(texts[0],/LYS A1/);assert.match(texts[0],/ASP B1/);assert.match(texts[0],/3\.80/);
 assert.match(texts[1],/GLU A2/);assert.match(texts[1],/ARG B1/);assert.match(texts[1],/3\.00/);
 assert.match(texts[2],/极性接触/);assert.match(texts[2],/SER A3/);assert.match(texts[2],/HIS B1/);assert.match(texts[2],/3\.40/);
 assert.equal(await text(page.locator('[data-stat="salt"] b')),'2');assert.equal(await text(page.locator('[data-stat="polar"] b')),'1');
 assert.ok(texts.every(t=>!/LYS A4|ASP A5|ARG A6|PRO A7|GLN B9/.test(t)),'out-of-range, same-chain and proline-backbone pairs are not reported');
 const titles=await page.evaluate(()=>[...document.querySelectorAll('#interface-bonds-matrix tbody tr[data-bond]')].map(tr=>tr.dataset.bond));
 assert.deepEqual(titles,['0','1','2']);
 checks.push('salt bridges (4.0 A) and polar contacts (3.5 A) match the fixtures');

 // 3. Row click / keyboard highlights the bond in the viewer; all / clear buttons.
 assert.deepEqual(await highlighted(page),{sticks:[],lines:0});
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 let hl=await highlighted(page);
 assert.deepEqual(hl.sticks.sort(),['A:2','B:1']);assert.equal(await rows(page).nth(1).getAttribute('aria-current'),'true');
 await page.click('#interface-bonds-all');
 await page.waitForFunction(()=>state.interfaceBondLines===3,null,{timeout:8000});
 hl=await highlighted(page);
 assert.deepEqual([...new Set(hl.sticks)].sort(),['A:1','A:2','A:3','B:1']);
 assert.equal(await page.locator('#interface-bonds-all').getAttribute('aria-pressed'),'true');
 await page.click('#interface-bonds-clear');
 await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 await rows(page).nth(2).focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 hl=await highlighted(page);assert.deepEqual(hl.sticks.sort(),['A:3','B:1']);
 await page.click('#interface-bonds-clear');await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 checks.push('row, keyboard and buttons highlight bonds in the 3D viewer and clear again');

 // 4. Accessibility and layout: scopes, contrast of type chips, no page overflow.
 const a11y=await page.evaluate(()=>{
  const lum=c=>{const [r,g,b]=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2;});return 0.2126*r+0.7152*g+0.0722*b;};
  const chips=[...document.querySelectorAll('#interface-bonds-matrix .ib-type')].map(td=>{const cs=getComputedStyle(td),a=lum(cs.color),b=lum(cs.backgroundColor);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);});
  return {chips,scoped:[...document.querySelectorAll('#interface-bonds-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#interface-bonds-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth};
 });
 assert.ok(a11y.chips.length>=2&&Math.min(...a11y.chips)>=4.5,`chip contrast ${a11y.chips}`);
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push(`accessibility: chip contrast >= ${Math.min(...a11y.chips).toFixed(2)}:1, th scopes, table label, no overflow`);
 await page.locator('#interface-bonds-card').scrollIntoViewIfNeeded();
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-card.png')});

 // 5. Honest refusals: Cα-only structures cannot be analysed.
 await mount(page,'ib-ca');
 assert.match(await runExpectingError(page),/Cα/);
 assert.equal(await page.locator('#interface-bonds-matrix').count(),0);
 checks.push('Cα-only structures refuse with a named reason');

 // 6. mmCIF input and alternate locations (altloc A / blank win over B).
 await mount(page,'ib-cif');await run(page);
 assert.equal(await rows(page).count(),3);
 assert.match((await rows(page).allTextContents())[0],/3\.80/);
 await mount(page,'ib-alt');await run(page);
 assert.equal(await rows(page).count(),3);
 assert.match((await rows(page).allTextContents())[0],/3\.80/,'altloc B (1 A closer) must not be used');
 checks.push('mmCIF parses; alternate location B is ignored');

 // 7. Result is cached per structure; remounts never refetch for the card.
 const before={...fetched};
 await mount(page,'ib-a');
 assert.equal(await rows(page).count(),3);
 assert.ok(fetched['ib-a/structure']-(before['ib-a/structure']||0)<=1,'only the 3D viewer may reload the structure');
 checks.push('per-structure cache: returning to a job restores the table');

 // 8. A ranked sample is analysed by its own structure file.
 await mount(page,'ib-models');
 await page.evaluate(()=>{switchViewerModel(1);});
 await page.waitForFunction(()=>state.modelIndex===1,null,{timeout:8000});
 await run(page);
 assert.equal(await rows(page).count(),3);
 assert.ok(fetched['ib-models/samples/1']>=1);
 checks.push('ranked samples use their own structure file');

 // 9. Pure API anchors.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceInterfaceBonds,ok=[],fail=[];
  const same=(x,y)=>Math.abs(x-y)<=1e-6;
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const line=(name,resn,ch,rn,c)=>({name,resn,chain:ch,resi:rn,xyz:c});
  const at=line,empty=[];
  const salt=d=>api.find([at('NZ','LYS','A',1,[0,0,0])],[at('OD1','ASP','B',1,[d,0,0])],[4,3.5]).filter(r=>r.type==='salt');
  const polar=(a,b)=>api.find([a],[b],[4,3.5]).filter(r=>r.type==='polar');
  const row=salt(4);chk('salt at 4.000',row.length===1&&same(row[0].distance,4),row);
  chk('salt at 4.001 not counted',salt(4.001).length===0,salt(4.001));
  const pc=polar(at('OG','SER','A',3,[0,0,0]),at('ND1','HIS','B',1,[3.5,0,0]));chk('polar at 3.5 counted',pc.length===1&&same(pc[0].distance,3.5),pc);
  chk('polar at 3.501 not counted',polar(at('OG','SER','A',3,[0,0,0]),at('ND1','HIS','B',1,[3.501,0,0])).length===0);
  chk('charged pair within both cutoffs is one salt row, not also polar',api.find([at('NZ','LYS','A',1,[0,0,0])],[at('OD1','ASP','B',1,[3,0,0])],[4,3.5]).length===1);
  chk('proline backbone N is not a donor',polar(at('N','PRO','A',7,[0,0,0]),at('OE1','GLN','B',9,[2.9,0,0])).length===0);
  chk('backbone O accepts from Ser OG',polar(at('OG','SER','A',3,[0,0,0]),at('O','GLN','B',9,[3.2,0,0])).length===1);
  chk('same-chain pairs ignored',api.find([at('NZ','LYS','A',1,[0,0,0])],[at('OD1','ASP','A',2,[3,0,0])],[4,3.5]).length===0);
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('empty input refused with exact message',thrown==='结构中没有可分析的重原子（仅 Cα 或空文件）',thrown);
  const pdb=api.parseHeavyAtoms(['ATOM      1  N   LYS A   1       1.000   2.000   3.000  1.00 20.00           N  ','ATOM      2  CA  LYS A   1       4.000   5.000   6.000  1.00 20.00           C  '].join('\n'),'pdb');
  chk('PDB fixed columns',pdb.length===2&&pdb[0].name==='N'&&pdb[0].xyz.join()==='1,2,3'&&pdb[1].resn==='LYS'&&pdb[1].chain==='A'&&pdb[1].resi===1,pdb);
  const cif=api.parseHeavyAtoms(['data_x','loop_','_atom_site.label_atom_id','_atom_site.label_alt_id','_atom_site.label_comp_id','_atom_site.auth_asym_id','_atom_site.auth_seq_id','_atom_site.Cartn_x','_atom_site.Cartn_y','_atom_site.Cartn_z','_atom_site.pdbx_PDB_model_num','OD1 B ASP B 1 1.000 2.000 3.000 1','NZ . LYS A 1 4.000 5.000 6.000 2'].join('\n'),'cif');
  chk('mmCIF first model, altloc A or blank only',cif.length===0,cif);
  let rows3;try{rows3=api.compute(api.parseHeavyAtoms(['ATOM      1  NZ  LYS A   1       0.000   0.000   0.000  1.00 20.00           N  ','ATOM      2  OD1 ASP B   1       3.800   0.000   0.000  1.00 20.00           O  '].join('\n'),'pdb'));}catch(error){rows3={error:error.message};}
  chk('compute reports salt count and one row',rows3.salt===1&&rows3.polar===0&&rows3.rows?.[0]?.type==='salt'&&same(rows3.rows[0].distance,3.8),rows3);
return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure compute anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'interface-bonds-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
