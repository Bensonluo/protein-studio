/* UI contract fixtures only: synthetic heavy-atom coordinates test the
   interface buried-area card; no protein prediction, real scientific
   results or production API mutation. Definition follows ChimeraX
   `measure buriedarea`: 1/2 (SASA1 + SASA2 - SASA12), probe 1.4 A,
   interface residues = at least 1.0 A^2 buried. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=(v)=>v.toFixed(3).padStart(8);
const residues=[
 ['ALA','A',1,{N:[0,0,0],CA:[1.46,0,0]}],                 // N of A1 is the polar part of the A-B interface
 ['ALA','B',1,{N:[6.0,0,0],CA:[7.46,0,0],O:[3.0,0,0]}],   // O of B1: polar part of the interface and one polar contact to the N of A1
 ['GLY','C',1,{CA:[60,0,0]}],                             // too far from A and B: no interface
 ['HOH','D',1,{O:[0.5,0.5,0.5]}],                         // not a standard amino acid: ignored
];
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
let serial=0;
const pdbOf=list=>list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c)).join('\n')).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_ia\nloop_\n_atom_site.label_atom_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
const caOnly=residues.filter(r=>r[2]!==1||r[1]==='C').map(([resn,ch,rn,atoms])=>atom(++serial,'CA',resn,ch,rn,atoms.CA||[0,0,0])).join('\n')+'\n';
const farOnly=['GLY','C',1,{CA:[60,0,0]}];
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const allJobs=[mkJob('ia-a',['A','B','C']),mkJob('ia-cif',['A','B','C']),mkJob('ia-ca',['A','B']),mkJob('ia-far',['A','B']),mkJob('ia-empty',['A','B']),mkJob('ia-single',['A']),mkJob('ia-dna',['A','B','C']),mkJob('ia-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/ia-models/samples/1',structureFormat:'pdb'}])];
// A protein chain on a nucleic-acid chain (DG 1, DG 2); the isolated nucleotide of chain C is a ligand.
const dnaPdb=pdbOf([['LYS','A',1,{N:[0,2,0],CA:[1.46,0,0],NZ:[3.8,0,0]}],['DG ','B',1,{P:[5.3,0,0],O1P:[4.8,0.5,0]}],['DG ','B',2,{P:[8,0,0],O1P:[7.5,0.5,0]}],['DC ','C',1,{P:[50,0,0],O1P:[49.5,0.5,0]}]]);
const files={'ia-dna/structure':dnaPdb,'ia-a/structure':fullPdb,'ia-cif/structure':cifOf(residues),'ia-ca/structure':pdbOf([['GLY','A',1,{CA:[0,0,0]}],['GLY','B',1,{CA:[1.54,0,0]}]]),'ia-far/structure':pdbOf([farOnly,['ALA','A',1,{N:[0,0,0],CA:[1.46,0,0]}]]),'ia-empty/structure':'END\n','ia-models/structure':fullPdb,'ia-models/samples/1':cifOf(residues)};
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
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
async function run(page){await page.click('#interface-area-run');await page.waitForSelector('#interface-area-matrix',{timeout:20000});}
async function runExpectingError(page){await page.click('#interface-area-run');await page.waitForSelector('#interface-area-error',{timeout:20000});return text(page.locator('#interface-area-error'));}
const rows=page=>page.locator('#interface-area-matrix tbody tr[data-pair]');
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i),count:state.interfaceAreaResidues}));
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===8);


 // 1. Card needs a completed multi-chain structure and starts idle; sits after the bonds card.
 await mount(page,'ia-a');
 assert.equal(await page.locator('#interface-area-card').count(),1);
 assert.equal(await page.locator('#interface-area-matrix').count(),0);
 assert.match(await text(page.locator('#interface-area-card')),/界面埋藏面积/);
 assert.ok(await page.evaluate(()=>document.querySelector('#interface-bonds-card').compareDocumentPosition(document.querySelector('#interface-area-card'))&Node.DOCUMENT_POSITION_FOLLOWING),'area card follows the bonds card');
 await mount(page,'ia-single');
 assert.equal(await page.locator('#interface-area-card').count(),0);
 checks.push('card shown only for multi-chain structures, idle until requested, placed after the bonds card');

 // 2. Only the touching pair is reported; area in range, polar share shown, far chain and water absent.
 await mount(page,'ia-a');await run(page);
 assert.equal(await rows(page).count(),1);
 const row=await rows(page).first().textContent();
 assert.match(row,/A/);assert.match(row,/B/);assert.doesNotMatch(row,/C/);assert.doesNotMatch(row,/D/);
 assert.match(row,/\d+ Å²/);assert.match(row,/\d+%/);
 const area=Number((row.match(/(\d+) Å²/)||[])[1]);
 assert.ok(area>25&&area<45,`A-B area ${area}`);
 assert.match(row,/ALA A1/);assert.match(row,/ALA B1/);
 assert.equal(await text(page.locator('[data-stat="pairs"] b')),'1');
 assert.match(await text(page.locator('[data-stat="largest"] b')),/\d+ Å²/);
 const polar=Number((row.match(/(\d+)%/)||[])[1]);
 assert.ok(polar>0&&polar<100,`polar share ${polar}`);
 checks.push(`touching chain pair reported (${area} A^2, ${polar}% polar); far chain and water absent`);

 // 3. Row click / keyboard highlights the interface residues; buttons and second click clear.
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows(page).first().click();
 await page.waitForFunction(()=>state.interfaceAreaResidues===2,null,{timeout:8000});
 let hl=await highlighted(page);
 assert.deepEqual(hl.sticks.sort(),['A:1','B:1']);
 assert.equal(await rows(page).first().getAttribute('aria-current'),'true');
 await rows(page).first().focus();await page.keyboard.press('Space');
 await page.waitForFunction(()=>state.interfaceAreaResidues===0,null,{timeout:8000});
 assert.equal(await rows(page).first().getAttribute('aria-current'),null);
 await rows(page).first().click();
 await page.waitForFunction(()=>state.interfaceAreaResidues===2,null,{timeout:8000});
 await page.click('#interface-area-clear');
 await page.waitForFunction(()=>state.interfaceAreaResidues===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 checks.push('row, keyboard and clear button highlight interface residues in the 3D viewer and clear again');

 // 4. Accessibility and layout: scopes, chain-label contrast, no page overflow.
 const a11y=await page.evaluate(()=>{
  const lum=c=>{const [r,g,b]=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2;});return 0.2126*r+0.7152*g+0.0722*b;};
  const labels=[...document.querySelectorAll('#interface-area-matrix .ia-chain')].map(el=>{const cs=getComputedStyle(el),a=lum(cs.color),bg=cs.backgroundColor,b=lum(/rgba\(0, 0, 0, 0\)|transparent/.test(bg)?'rgb(255,255,255)':bg);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);});
  const bars=[...document.querySelectorAll('#interface-area-matrix .ia-fill')].map(el=>el.style.width);
  return {labels,bars,scoped:[...document.querySelectorAll('#interface-area-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#interface-area-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth};
 });
 assert.ok(Math.min(...a11y.labels)>=4.5,`chain label contrast ${a11y.labels}`);
 assert.deepEqual(a11y.bars,['100%'],'largest interface fills the bar');
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push(`accessibility: chain label contrast >= ${Math.min(...a11y.labels).toFixed(2)}:1, th scopes, table label, no overflow`);
 await page.locator('#interface-area-card').scrollIntoViewIfNeeded();
 await page.locator('#interface-area-card').screenshot({path:path.join(artifacts,'interface-area-card.png')});

 // 5. Both interface cards coexist: bonds highlight survives an area highlight.
 await page.click('#interface-bonds-run');await page.waitForSelector('#interface-bonds-matrix tbody tr[data-bond]',{timeout:20000});
 await page.click('#interface-area-clear');
 await page.locator('#interface-bonds-matrix tbody tr[data-bond]').first().click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 await rows(page).first().click();
 await page.waitForFunction(()=>state.interfaceAreaResidues===2,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.interfaceBondLines),1);
 assert.equal((await highlighted(page)).sticks.length>=1,true);
 await page.click('#interface-bonds-clear');
 await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.interfaceAreaResidues),2,'clearing bonds keeps the area highlight');
 checks.push('bonds and area highlights coexist');

 // 6. Honest outcomes: no contact, empty file, Cα-only input.
 await mount(page,'ia-far');await page.click('#interface-area-run');
 await page.waitForSelector('#interface-area-card .ib-note:has-text("没有链对")',{timeout:20000});
 assert.match(await text(page.locator('#interface-area-card')),/没有链对的界面面积达到 1 Å²/);
 assert.equal(await rows(page).count(),0);
 await mount(page,'ia-empty');
 assert.match(await runExpectingError(page),/没有可分析的标准氨基酸重原子/);
 await mount(page,'ia-ca');await run(page);
 assert.equal(await rows(page).count(),1);
 const caRow=await rows(page).first().textContent();
 assert.match(caRow,/GLY A1/);assert.match(caRow,/GLY B1/);
 const caArea=Number((caRow.match(/(\d+) Å²/)||[])[1]);
 assert.ok(caArea>=45&&caArea<=46,`Cα-only touching pair ${caArea}`);
 checks.push('no-contact message, empty-file refusal, Cα-only structures are measured');

 // 7. mmCIF input gives the same area; ranked sample uses its own file.
 await mount(page,'ia-cif');await run(page);
 const cifArea=Number(((await rows(page).first().textContent()).match(/(\d+) Å²/)||[])[1]);
 assert.ok(Math.abs(cifArea-area)<=1,`cif ${cifArea} vs pdb ${area}`);
 await mount(page,'ia-models');
 await page.evaluate(()=>{switchViewerModel(1);});
 await page.waitForFunction(()=>state.modelIndex===1,null,{timeout:8000});
 await run(page);
 assert.equal(await rows(page).count(),1);
 assert.ok(fetched['ia-models/samples/1']>=1);
 checks.push('mmCIF matches PDB within 1 A^2; ranked samples use their own structure file');

 // 8. Result is cached per structure.
 await mount(page,'ia-a');
 assert.equal(await rows(page).count(),1);
 await mount(page,'ia-cif');
 assert.equal(await rows(page).count(),1);
 checks.push('per-structure cache: returning to a job restores both tables without recomputing');

 // 8b. The card's own run measures nucleic-acid chains too, the same result the overview seeds; an isolated nucleotide stays out.
 { await mount(page,'ia-dna');await run(page);
  const found=await rows(page).evaluateAll(trs=>trs.map(tr=>[tr.children[0].textContent,tr.textContent]));
  assert.equal(found.length,1);assert.equal(found[0][0],'A↔B');assert.match(found[0][1],/DG B1/);assert.doesNotMatch(found[0][1],/DC C1|C↔/);
  assert.match(await page.locator('#interface-area-card').textContent(),/核酸链上的核苷酸也计入/);
  await page.locator('#interface-area-card').screenshot({path:path.join(artifacts,'interface-area-nucleic.png')}); }
 checks.push('the area card measures a protein-nucleic acid pair on its own and leaves an isolated nucleotide out');
 // 9. Pure API anchors.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceInterfaceArea,ok=[],fail=[];
  const near=(x,y,tol)=>Math.abs(x-y)<=tol;
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(name,resn,ch,rn,c)=>({name,resn,chain:ch,resi:rn,xyz:c});
  const iso={C:4*Math.PI*3.1*3.1,N:4*Math.PI*(1.55+1.4)**2,O:4*Math.PI*(1.52+1.4)**2,S:4*Math.PI*(1.8+1.4)**2};
  ['C','N','O','S'].forEach(e=>chk('isolated '+e+' = 4π(r+probe)²',near(api.sasaPerAtom([at(e,e==='S'?'MET':'GLY','A',1,[0,0,0])])[0],iso[e],1e-9),api.sasaPerAtom([at(e==='S'?'SD':'CA',e==='S'?'MET':'GLY','A',1,[0,0,0])])[0]));
  chk('probe 0 gives the van der Waals area',near(api.sasaPerAtom([at('CA','GLY','A',1,[0,0,0])],{probe:0})[0],4*Math.PI*1.7*1.7,1e-9));
  const touching=[at('CA','GLY','A',1,[0,0,0]),at('CA','GLY','B',1,[1.54,0,0])],pair=api.compute(touching).pairs[0];
  chk('touching pair: 0 < area < isolated atom',pair&&pair.area>40&&pair.area<iso.C,pair&&pair.area);
  chk('area is symmetric in input order',near(api.compute([...touching].reverse()).pairs[0].area,pair.area,0.5));
  chk('240 points within 1% of 960 points',near(api.compute(touching,{points:960}).pairs[0].area,pair.area,pair.area*0.01));
  const far=api.compute([at('CA','GLY','A',1,[0,0,0]),at('CA','GLY','B',1,[40,0,0])]).pairs;
  chk('separated chains form no interface',far.length===0,far);
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('empty input refused with exact message',thrown==='结构中没有可分析的标准氨基酸重原子（空文件或非蛋白链）',thrown);
  const polarPair=api.compute([at('N','ALA','A',1,[0,0,0]),at('N','ALA','B',1,[3,0,0])]).pairs[0];
  chk('N/N interface is 100% polar',near(polarPair.polar,1,1e-9),polarPair.polar);
  chk('C/C interface has 0% polar',near(pair.polar,0,1e-9),pair.polar);
  const residues=pair.residues;
  chk('residues sorted by buried area and >= 1 A^2',residues.length===2&&residues.every(r=>r.buried>=1)&&residues[0].buried>=residues[1].buried,residues);
  const many=[at('CA','GLY','A',1,[0,0,0])];for(let i=1;i<21;i++)many.push(at('CA','GLY',String.fromCharCode(65+i),1,[i*1.54,0,0]));
  const capped=api.compute(many);
  chk('at most 20 chains analysed',capped.truncated===true&&capped.chains.length===20&&capped.pairs.length>=19&&capped.pairs.length<190,{t:capped.truncated,c:capped.chains.length,p:capped.pairs.length});
  const ligand=api.compute([at('O','HOH','A',1,[0,0,0]),at('CA','GLY','B',1,[1.54,0,0])]);
  chk('non amino-acid atoms are ignored',ligand.pairs.length===0,ligand.pairs);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure compute anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'interface-area-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
