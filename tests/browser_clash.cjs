/* UI contract fixtures only: synthetic heavy-atom coordinates and the
   committed crystal structures fixtures/1CRN.pdb, 1UBQ.pdb test the steric
   clash card; no protein prediction, real scientific results or production
   API mutation. Rules follow ChimeraX Clashes/Contacts: VDW overlap >=
   0.6 A, 0.4 A allowance for donor-acceptor pairs, pairs <= 5 bonds apart
   and same-residue pairs ignored (ChimeraX default is 4; see clash-core.js). */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=(v)=>v.toFixed(3).padStart(8);
// Synthetic residues: only the atoms the rules read, placed by hand.
const residues=[
 ['ALA','A',1,{N:[0,0,0],CA:[1.46,0,0],C:[2.5,1,0],CB:[2.5,-1,0]}],     // CB clashes with the CB of A2 (5 bonds apart)
 ['ALA','A',2,{N:[6,0,0],CA:[7.46,0,0],C:[8.5,1,0],CB:[4.7,-1.5,0]}],
 ['ALA','B',1,{N:[30,0,0],CA:[31.46,0,0],CB:[1.46,0,2.6]}],              // CB clashes with the CA of A1
 ['ASP','D',1,{N:[35,0,0],CA:[36.46,0,0],C:[37.5,0,1],OD1:[40,0,0]}],     // donor-acceptor pair with E1: allowed
 ['GLN','E',1,{N:[45,0,0],CA:[46.46,0,0],C:[47.5,0,1],NE2:[41.3,0,1.9]}],
 ['HOH','F',1,{O:[1.0,0,0]}],                                            // water next to A1 N: not a standard residue
];
// PDB fixed columns; blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
let serial=0;
const pdbOf=list=>list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c)).join('\n')).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_ia\nloop_\n_atom_site.label_atom_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const real=fs.readFileSync(path.join(root,'fixtures','1UBQ.pdb'),'utf8');
const allJobs=[mkJob('cl-a',['A','B','D','E']),mkJob('cl-cif',['A','B']),mkJob('cl-real',['A']),mkJob('cl-empty',['A']),mkJob('cl-dna',['A','B','C']),mkJob('cl-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/cl-models/samples/1',structureFormat:'pdb'}])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
// A protein side chain 1.2 A from the O3' of a nucleotide (one clash); nucleotides 1 and 2 of chain B are joined
// by a backbone (O3'–P 1.6 A, P–C3' 1.5 A) whose atoms 3, 4 and 5 bonds from C4' of residue 1 are placed 0.45-1.8 A from it: real
// clashes by distance, none by the rule; DC C1 is isolated.
const dnaPdb=pdbOf([['LYS','A',1,{N:[0,-2.5,0],NZ:[0,-1.2,0]}],['DG ','B',1,{"O3'":[0,0,0],"C3'":[0,1.5,0],"C4'":[1.5,2.6,0]}],['DG ','B',2,{P:[1.3,2.2,0],OP1:[-0.2,3,0],OP2:[0.9,2.9,0],"O5'":[2.3,1.9,0],"C5'":[3.3,2.3,0]}],['DC ','C',1,{"O3'":[0,0,-1.2]}]]);
const files={'cl-dna/structure':dnaPdb,'cl-a/structure':fullPdb,'cl-cif/structure':cifOf(residues),'cl-real/structure':real,'cl-empty/structure':'END\n','cl-models/structure':fullPdb,'cl-models/samples/1':cifOf(residues)};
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
async function run(page){await page.click('#clash-run');await page.waitForSelector('#clash-matrix',{timeout:20000});}
async function runClean(page){await page.click('#clash-run');await page.waitForSelector('#clash-card p.ib-note:has-text("没有发现重原子空间冲突")',{timeout:20000});}
async function runExpectingError(page){await page.click('#clash-run');await page.waitForSelector('#clash-error',{timeout:20000});return text(page.locator('#clash-error'));}
const rows=page=>page.locator('#clash-matrix tbody tr[data-clash]');
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i),lines:state.clashLines}));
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
 await page.evaluate(text=>{window.__ubqText=text;},real);


 // 1. Every completed structure gets the card (single chain too); idle until requested.
 await mount(page,'cl-a');
 assert.equal(await page.locator('#clash-card').count(),1);
 assert.equal(await page.locator('#clash-matrix').count(),0);
 assert.match(await text(page.locator('#clash-card')),/空间冲突检查/);
 await mount(page,'cl-real');
 assert.equal(await page.locator('#clash-card').count(),1,'single-chain structures are checked too');
 checks.push('card shown for every completed structure, idle until requested');

 // 2. The two hand-placed clashes are reported; the hydrogen-bonded pair and water are not.
 await mount(page,'cl-a');await run(page);
 assert.equal(await rows(page).count(),2);
 const texts=await rows(page).allTextContents();
 assert.match(texts[0],/ALA A1/);assert.match(texts[0],/ALA A2/);assert.match(texts[0],/CB–CB/);assert.match(texts[0],/1\.14/);
 assert.match(texts[1],/ALA A1/);assert.match(texts[1],/ALA B1/);assert.match(texts[1],/CA–CB/);assert.match(texts[1],/0\.80/);
 assert.ok(texts.every(t=>!/ASP D1|GLN E1|HOH/.test(t)),'hydrogen-bonded pair and water are not clashes');
 assert.equal(await text(page.locator('[data-stat="total"] b')),'2');
 assert.equal(await text(page.locator('[data-stat="rate"] b')),'105.3');
 checks.push('overlaps match the hand-placed geometry; hydrogen-bond allowance and residue filter hold');

 // 3. Row click / keyboard highlights residues in the viewer; all / clear buttons.
 const clean=async()=>{await page.waitForFunction(()=>state.clashLines===0,null,{timeout:8000});assert.deepEqual((await highlighted(page)).sticks,[]);};
 await clean();
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.clashLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','B:1']);
 assert.equal(await rows(page).nth(1).getAttribute('aria-current'),'true');
 await page.click('#clash-all');
 await page.waitForFunction(()=>state.clashLines===2,null,{timeout:8000});
 assert.deepEqual([...new Set((await highlighted(page)).sticks)].sort(),['A:1','A:2','B:1']);
 assert.equal(await page.locator('#clash-all').getAttribute('aria-pressed'),'true');
 await page.click('#clash-clear');await clean();
 await rows(page).first().focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.clashLines===1,null,{timeout:8000});
 await rows(page).first().focus();await page.keyboard.press('Space');
 await clean();
 checks.push('row, keyboard and buttons highlight clash residues in the 3D viewer and clear again');

 // 4. Accessibility and layout: scopes, table label, no page overflow.
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#clash-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#clash-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push('accessibility: th scopes, table label, no overflow');
 await page.locator('#clash-card').scrollIntoViewIfNeeded();
 await page.locator('#clash-card').screenshot({path:path.join(artifacts,'clash-card.png')});

 // 5. A real crystal structure (1UBQ) reports no clashes: the rules do not flag normal geometry.
 await mount(page,'cl-real');await runClean(page);
 assert.match(await text(page.locator('#clash-card')),/没有发现重原子空间冲突/);
 assert.equal(await rows(page).count(),0);
 checks.push('committed crystal structure 1UBQ is reported clean');

 // 6. Empty file refuses with a named reason.
 await mount(page,'cl-empty');
 assert.match(await runExpectingError(page),/没有可分析的标准氨基酸重原子/);
 checks.push('empty file refuses with a named reason');

 // 7. mmCIF input and a ranked sample's own structure file.
 await mount(page,'cl-cif');await run(page);
 assert.equal(await rows(page).count(),2);
 assert.match((await rows(page).allTextContents())[0],/1\.14/);
 await mount(page,'cl-models');
 await page.evaluate(()=>{switchViewerModel(1);});
 await page.waitForFunction(()=>state.modelIndex===1,null,{timeout:8000});
 await run(page);
 assert.equal(await rows(page).count(),2);
 assert.ok(fetched['cl-models/samples/1']>=1);
 await mount(page,'cl-a');
 assert.equal(await rows(page).count(),2,'cached result is restored without refetching');
 checks.push('mmCIF parses; ranked samples use their own structure file; result cached per structure');

 // 7b. Nucleotides of a nucleic-acid chain take part in the clash search; the backbone bonds keep normal geometry clean; an isolated nucleotide stays out.
 { await mount(page,'cl-dna');await run(page);
  const found=await rows(page).allTextContents();
  assert.equal(found.length,1,found.join(' | '));assert.match(found[0],/LYS A1/);assert.match(found[0],/DG B1/);assert.match(found[0],/NZ–O3'/);assert.match(found[0],/1\.20/);
  assert.doesNotMatch(found.join(' '),/DC C1|DG B2/);
  assert.equal(await text(page.locator('[data-stat="rate"] b')),'100.0');
  assert.match(await text(page.locator('#clash-card')),/核酸链上的核苷酸也计入/);
  await page.locator('#clash-card').screenshot({path:path.join(artifacts,'clash-nucleic.png')}); }
 checks.push('clash search covers nucleic-acid chains: one protein-nucleotide clash, backbone neighbours and an isolated nucleotide not reported');
 // 7c. A real nucleic-acid structure (1ZAA, 1.6 A) stays clean with the nucleotides included: the backbone bonds keep O3'-P and C3'-P of neighbouring residues out.
 { const zaa=fs.readFileSync(path.join(root,'fixtures/1ZAA.pdb'),'utf8'), parse=require(path.join(root,'web/interface-bonds-core.js')), core=require(path.join(root,'web/clash-core.js'));
  const amino=core.compute(parse.parseHeavyAtoms(zaa,'pdb')), both=core.compute(parse.parseHeavyAtoms(zaa,'pdb',parse.NUCLEIC),{nucleic:true});
  assert.equal(both.total,0);assert.ok(both.atoms>amino.atoms+400,both.atoms+' vs '+amino.atoms);
  checks.push(`1ZAA with nucleotides (${both.atoms} atoms, ${both.atoms-amino.atoms} of them nucleotide) is reported clean`); }
 // 8. Pure API anchors.
 const pure=await page.evaluate(({dnaPdb})=>{
  const api=window.FoldspaceClash,parse=window.FoldspaceInterfaceBonds.parseHeavyAtoms,ok=[],fail=[];
  const near=(x,y,tol)=>Math.abs(x-y)<=tol;
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(name,resn,ch,rn,c)=>({name,resn,chain:ch,resi:rn,xyz:c});
  const pair=(a,b)=>api.compute([a,b]).rows;
  const carbons=d=>pair(at('CB','ALA','A',1,[0,0,0]),at('CB','ALA','B',1,[d,0,0]));
  chk('overlap 0.600 counted',carbons(2.8).length===1&&near(carbons(2.8)[0].overlap,0.6,1e-9),carbons(2.8));
  chk('overlap 0.599 not counted',carbons(2.801).length===0);
  const oxygen=d=>pair(at('OD1','ASP','A',1,[0,0,0]),at('OE1','GLU','B',1,[d,0,0]));
  chk('donor-acceptor pair: 0.4 allowance applied',oxygen(2.3).length===0&&oxygen(2.3-0.41).length===1);
  chk('allowance 0 makes the same pair a clash',api.compute([at('OD1','ASP','A',1,[0,0,0]),at('OE1','GLU','B',1,[2.3,0,0])],{allowance:0}).rows.length===1);
  chk('cutoff 0.4 flags more pairs',carbons(2.8).length===1&&api.compute([at('CB','ALA','A',1,[0,0,0]),at('CB','ALA','B',1,[2.8,0,0])],{cutoff:0.4}).rows.length===1);
  const backbone=(d)=>[at('C','ALA','A',1,[0,0,0]),at('N','ALA','A',2,[1.33,0,0]),at('CA','ALA','A',2,[1.33+d,0,0])];
  chk('three bonds apart: not a clash',api.compute(backbone(2.3)).rows.length===0);
  chk('same atoms in different residues three bonds apart: clash',pair(at('C','ALA','A',1,[0,0,0]),at('CA','ALA','B',1,[2.3,0,0])).length===1);
  const ring=['N','CA','C','CB','CG','CD1','CE1','CZ','CE2','CD2'].map(n=>at(n,'PHE','A',1,[0,0,0]));
  chk('same-residue pairs ignored',api.compute(ring).rows.length===0);
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('empty input refused with exact message',thrown==='结构中没有可分析的标准氨基酸重原子（空文件或非蛋白链）',thrown);
  const disulfide=api.compute([at('SG','CYS','A',1,[0,0,0]),at('SG','CYS','B',1,[2.05,0,0])]).rows.length;
  chk('disulfide-bonded SG pair is not a clash',disulfide===0,disulfide);
  const ubq=api.compute(parse(window.__ubqText||'','pdb'));
  chk('1UBQ has no clash',ubq.total===0&&ubq.atoms===602,{t:ubq.total,a:ubq.atoms});
  const dna=window.FoldspaceInterfaceBonds.parseHeavyAtoms(dnaPdb,'pdb',window.FoldspaceInterfaceBonds.NUCLEIC);
  chk('without the option the nucleotides are left out',api.compute(dna).rows.length===0&&api.compute(dna).atoms===2,api.compute(dna).atoms);
  chk('with the option: 10 atoms, one clash',api.compute(dna,{nucleic:true}).atoms===10&&api.compute(dna,{nucleic:true}).rows.map(r=>r.atoms).join()==="NZ–O3'");
  const four=api.compute(parse(window.__ubqText||'','pdb'),{maxBonds:4}).total;
  chk('four-bond setting flags proline contacts in 1UBQ',four===3,four);
  return {ok,fail};
 },{dnaPdb});
 assert.deepEqual(pure.fail,[],'pure compute anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'clash-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
