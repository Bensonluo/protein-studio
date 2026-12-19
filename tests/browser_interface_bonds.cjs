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
// Aromatic contacts between two chains (PLIP criteria, as Arpeggio applies them to protein-protein interfaces): a Phe ring on A at z=0, a Tyr ring on B parallel 4.0 A above it and 1.5 A aside; a Trp five-membered ring on A inside the Tyr ring plane (same chain as the Phe); a His ring on A edge-on below; a Lys NZ on B 4.5 A below the Phe ring; an Arg far away. The backbones sit far apart, so that no backbone N or O comes between the rings.
const benzene=(cx,cy,cz)=>[[1.2,-0.7],[1.2,0.7],[0,1.4],[-1.2,0.7],[-1.2,-0.7],[0,-1.4]].map(([x,y])=>[cx+x,cy+y,cz]);
const ringOf=(names,c)=>Object.fromEntries(names.map((name,i)=>[name,c[i]]));
const arom=[
 ['PHE','A',1,{N:[-5,0,-30],CA:[-4,1,-30],C:[-3,0,-30],O:[-3,-1,-30],...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(0,0,0))}],
 ['HIS','A',2,{N:[-17,0,-30],CA:[-16,1,-30],C:[-15,0,-30],O:[-15,-1,-30],CG:[0.25,0,5.4],ND1:[-1.08,0,4.43],CE1:[-0.57,0,2.87],NE2:[1.07,0,2.87],CD2:[1.58,0,4.43]}], // ring in the xz plane: edge-on to the Tyr ring, its centre 1.25 A aside of the Tyr centre
 ['TRP','A',5,{N:[-29,0,-30],CA:[-28,1,-30],C:[-27,0,-30],O:[-27,-1,-30],CG:[-0.7,1.2,3.8],CD1:[-1.3,0,3.8],NE1:[-0.7,-1.2,3.8],CE2:[0.7,-1.2,3.8],CD2:[0.7,1.2,3.8]}],
 ['ARG','A',6,{N:[60,0,60],CA:[61,1,60],C:[62,0,60],O:[62,-1,60],NH1:[63,0,60]}],
 ['TYR','B',1,{N:[-41,0,-30],CA:[-40,1,-30],C:[-39,0,-30],O:[-39,-1,-30],OH:[3.9,-0.7,5.1],...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(1.5,0,4))}],
 ['LYS','B',3,{N:[-53,0,-30],CA:[-52,1,-30],C:[-51,0,-30],O:[-51,-1,-30],NZ:[-0.5,0,-4.5]}],
];
const aromPdb=pdbOf(arom);
// A disulfide between two chains (PDBsum counts disulphide bonds among the interactions of an interface): Cys SG on A and on B 2.03 A apart, the CB-SG-SG'-CB' torsion at 90 deg; a third Cys on B 3.2 A from the first, and two Cys of one chain 2.0 A apart, which are not interface bonds.
const ssList=[['CYS','A',1,{N:[-5,0,-30],CA:[-4,1,-30],C:[-3,0,-30],O:[-3,-1,-30],CB:[-0.8,1.5,0],SG:[0,0,0]}],['CYS','B',1,{N:[40,0,-30],CA:[41,1,-30],C:[42,0,-30],O:[42,-1,-30],CB:[2.83,0,1.5],SG:[2.03,0,0]}],['CYS','B',2,{N:[50,0,-30],CA:[51,1,-30],C:[52,0,-30],O:[52,-1,-30],SG:[0,3.2,0]}],['CYS','B',3,{N:[60,0,-30],CA:[61,1,-30],C:[62,0,-30],O:[62,-1,-30],SG:[10,0,0]}],['CYS','B',4,{N:[70,0,-30],CA:[71,1,-30],C:[72,0,-30],O:[72,-1,-30],SG:[12,0,0]}]],ssPdb=pdbOf(ssList);
const nbList=[['ALA','A',1,{N:[-5,0,-2],CA:[-2.5,0,-2],C:[-2.5,2,-2],O:[-3.6,2.8,-2],CB:[0,0,0]}],['ALA','B',1,{N:[8.8,0,-2],CA:[6.3,0,-2],C:[6.3,2,-2],O:[7.4,2.8,-2],CB:[3.8,0,0]}],['ALA','A',2,{N:[-5,0,20],CA:[-2.5,0,20],C:[-2.5,3,20],O:[-3.6,3.8,20],CB:[0,0,20]}],['ALA','B',2,{N:[8.8,0,20],CA:[6.3,0,20],C:[6.3,3,20],O:[7.4,3.8,20],CB:[4,0,20]}]],nbPdb=pdbOf(nbList);
const aromCases={side:pdbOf([['PHE','A',1,{...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(0,0,0))}],['TYR','B',1,{...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(2.1,0,4))}]]).replace(/END/,''),far:pdbOf([['PHE','A',1,{...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(0,0,0))}],['LYS','B',3,{NZ:[0,0,6.1]}]]),same:pdbOf([['PHE','A',1,{...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(0,0,0))}],['TYR','A',2,{...ringOf(['CZ','CE2','CD2','CG','CD1','CE1'],benzene(0,0,4))}]])};
const cifOf=list=>'data_ib\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} . ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
// Second copy of every residue as altloc B at 1 A closer: altloc A / blank must win.
const shift=([resn,ch,rn,atoms])=>[resn,ch,rn,Object.fromEntries(Object.entries(atoms).map(([k,c])=>[k,c.map(v=>v+1)]))];
const altlocPdb=pdbOf([...residues,...residues.map(shift)],()=> 'B')+pdbOf(residues);
const caOnly=residues.map(([resn,ch,rn])=>atom(++serial,'CA',resn,ch,rn,[rn,0,0])).join('\n')+'\n';
const bond=(type,a,b,atoms,d)=>({type,a,b,atoms,d});
const EXPECT=[bond('salt','LYS A1','ASP B1','NZ–OD1',3.8),bond('salt','GLU A2','ARG B1','OE1–NH1',3.0),bond('polar','SER A3','HIS B1','OG–ND1',3.4)];
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAAAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const allJobs=[mkJob('ib-a',['A','B']),mkJob('ib-cif',['A','B']),mkJob('ib-alt',['A','B']),mkJob('ib-ca',['A','B']),mkJob('ib-single',['A']),mkJob('ib-dna',['A','B','C']),mkJob('ib-zaa',['A','B','C']),mkJob('ib-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/ib-models/samples/1',structureFormat:'pdb'}]),mkJob('ib-aroma',['A','B']),mkJob('ib-ss',['A','B']),mkJob('ib-nb',['A','B'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
// Residue names are padded to three columns as PDB writes them. Protein-nucleic acid contacts: chain B is a nucleic-acid chain (DG 5, DC 6, DA 7), chain C an isolated nucleotide.
let dnaSerial=900;
const dnaPdb=[[['LYS','A',1,{N:[0,3,0],CA:[0,4,0],C:[0,5,0],O:[0,6,0],NZ:[0,0,0]}],['ARG','A',2,{N:[12,3,0],CA:[12,4,0],C:[12,5,0],O:[12,6,0],NH1:[12,0,0]}],['SER','A',8,{N:[60,3,0],CA:[60,4,0],C:[60,5,0],O:[60,6,0],OG:[60,0,0]}],['ASN','A',3,{N:[24,-1.3,0],CA:[24,-2.3,1,0],C:[24,-3.3,0,0],O:[24,-3.3,-1.2,0],ND2:[24,0,0]}]],
 [['DG ','B',5,{P:[3.8,-1.5,0],O1P:[3.8,0,0],O2P:[3.8,-3,0],O6:[40,0,0],N2:[40,3,0]}],['DG ','B',4,{P:[63.4,-1.5,0],O1P:[63.4,0,0]}],['DC ','B',6,{P:[40,-1.5,0],O1P:[40,0,0],O2:[40,-3,0],N4:[40,3,0]}],['DA ','B',7,{P:[12,-1.5,4.5],O2P:[12,3.9,0],O1P:[12,0,4.5],N7:[24,3.4,0]}]],
 [['DC ','C',1,{P:[0,-1.5,2],O1P:[0,0,2],O2:[0,2,0],N4:[0,3.2,0]}]]].map(group=>group.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++dnaSerial,name,resn,ch,rn,c)).join('\n')).join('\n')).join('\n')+'\nEND\n';
const files={'ib-dna/structure':dnaPdb,'ib-a/structure':fullPdb,'ib-aroma/structure':aromPdb,'ib-ss/structure':ssPdb,'ib-nb/structure':nbPdb,'ib-cif/structure':cifOf(residues),'ib-alt/structure':altlocPdb,'ib-ca/structure':caOnly,'ib-models/structure':fullPdb,'ib-models/samples/1':cifOf(residues),'ib-zaa/structure':fs.readFileSync(path.join(root,'fixtures/1ZAA.pdb'),'utf8')};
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
const grab=async(page,selector)=>{const [file]=await Promise.all([page.waitForEvent('download'),page.click(selector)]);const stream=await file.createReadStream();let body='';for await (const chunk of stream) body+=chunk;return {name:file.suggestedFilename(),body};};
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===11);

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

 // 2n. Protein-nucleic acid contacts share the table: Lys/Arg to a phosphate oxygen (salt bridge, 4.0 A) and donors/acceptors to a base atom (3.5 A).
 await mount(page,'ib-dna');await run(page);
 assert.deepEqual(await rows(page).evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent).join(' '))),['磷酸盐桥 LYS A1 ↔ DG B5 NZ–O1P 3.80 —','磷酸盐桥 ARG A2 ↔ DA B7 NH1–O2P 3.90 —','磷酸氢键 SER A8 ↔ DG B4 OG–O1P 3.40 —','碱基接触 ASN A3 ↔ DA B7 ND2–N7 3.40 —']);
 assert.equal(await text(page.locator('[data-stat="phosphate"] b')),'2');assert.equal(await text(page.locator('[data-stat="base"] b')),'1');assert.equal(await text(page.locator('[data-stat="phosphate-h"] b')),'1');
 assert.match(await text(page.locator('#interface-bonds-card')),/磷酸盐桥/);
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:2','B:7']);
 await rows(page).nth(2).click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:8','B:4']);
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-nucleic.png')});
 checks.push('protein-nucleic acid contacts: phosphate salt bridges and base contacts share the table, stats and 3D highlight; an isolated nucleotide is ignored');
 // 2o. The card's own run lists the hydrogen bonds of base pairs too (1ZAA: 19 protein-DNA contacts, then the 36 hydrogen bonds of the ten base pairs of the DNA: each amino group of a G gives two, the reverse of a bond is not listed again); the heading names them.
 assert.doesNotMatch(await page.locator('#interface-bonds-card .subtle').textContent(),/碱基配对/);
 await mount(page,'ib-zaa');await run(page);
 assert.equal(await rows(page).count(),55);
 assert.equal(await rows(page).evaluateAll(trs=>trs.filter(tr=>tr.children[0].textContent==='配对氢键').length),36);
 assert.equal(await text(page.locator('[data-stat="base-pair"] b')),'36');
 assert.match(await page.locator('#interface-bonds-card .subtle').textContent(),/碱基配对/);
 assert.equal(await page.locator('#interface-bonds-matrix').getAttribute('aria-label'),'链间盐桥、极性接触、π 堆积、阳离子–π、二硫键与碱基配对氢键');
 assert.deepEqual(await rows(page).nth(19).evaluate(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())),['配对氢键','DG A2 ↔ DC B11','O6–N4','2.87','—']);
 await rows(page).nth(19).click();await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:2','B:11']);
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-base-pairs.png')});
 await page.click('#interface-bonds-clear');
 checks.push("the card's own run on 1ZAA lists the 28 hydrogen bonds of the ten base pairs after the 19 protein-DNA contacts, with their stat, highlight and a heading that names them");
 await page.click('#interface-bonds-clear');
 await mount(page,'ib-a');await page.waitForFunction(()=>state.viewer,null,{timeout:15000});await page.waitForSelector('#interface-bonds-matrix',{timeout:8000}); // cached: the next section continues on the amino-acid structure
 // 2q. The listed interactions download as a machine-readable JSON report and a text report, the two report formats PLIP offers.
 {  await mount(page,'ib-aroma');await run(page);
 assert.equal(await page.locator('#interface-bonds-json').count(),1);assert.equal(await page.locator('#interface-bonds-text').count(),1);
 const json=await grab(page,'#interface-bonds-json');
 assert.equal(json.name,'ib-aroma-interactions.json');
 const report=JSON.parse(json.body);
 assert.equal(report.structure,'ib-aroma');assert.deepEqual(report.types,['pi_stack','pi_cation_interaction']);
 assert.deepEqual(report.interactions.map(i=>[i.type,i.stack,i.first.restype,i.first.reschain,i.first.resnr,i.second.restype,i.second.reschain,i.second.resnr,+i.dist.toFixed(2)]),[['pi_stack','P','PHE','A',1,'TYR','B',1,4.27],['pi_stack','P','TRP','A',5,'TYR','B',1,1.77],['pi_stack','T','HIS','A',2,'TYR','B',1,1.25],['pi_cation_interaction',null,'LYS','B',3,'PHE','A',1,4.53]]);
 assert.deepEqual(report.interactions[0].first.coo.map(v=>+v.toFixed(2)),[0,0,0]);assert.equal(report.interactions[0].first.atom,'ring');assert.equal(report.interactions[3].first.atom,'NZ');assert.equal(report.interactions[0].angle,0);assert.equal(+report.interactions[0].offset.toFixed(2),1.5);assert.equal(report.interactions[3].geometry,null);
 const text=await grab(page,'#interface-bonds-text');
 assert.equal(text.name,'ib-aroma-interactions.txt');
 assert.match(text.body,/^Foldspace interface interactions\r?\nstructure: ib-aroma\r?\n/);assert.match(text.body,/pi_stack: 3/);assert.match(text.body,/pi_cation_interaction: 1/);
 assert.match(text.body,/PHE A1 +TYR B1 +ring-ring +4\.27 +P +angle 0° +offset 1\.50/);assert.match(text.body,/LYS B3 +PHE A1 +NZ-ring +4\.53 +offset 0\.50/);
 await mount(page,'ib-dna');if(await page.locator('#interface-bonds-run').count()) await run(page);
 const dna=JSON.parse((await grab(page,'#interface-bonds-json')).body);
 assert.deepEqual(dna.types,['phosphate_salt_bridge','phosphate_h_bond','base_contact']);
 await mount(page,'ib-zaa');if(await page.locator('#interface-bonds-run').count()) await run(page);
 const zaa=JSON.parse((await grab(page,'#interface-bonds-json')).body);
 assert.deepEqual(zaa.types,['phosphate_salt_bridge','phosphate_h_bond','base_contact','base_pair_hbond']);
 await mount(page,'ib-a');
 const amino=JSON.parse((await grab(page,'#interface-bonds-json')).body);
 assert.deepEqual(amino.types,['salt_bridge','polar_contact']);assert.ok(amino.interactions.filter(i=>i.type==='polar_contact').every(i=>i.geometry===null)); // no hydrogens placed in this fixture: geometry unknown
 const graded=()=>{const side=resn=>({resn,chain:'A',resi:12,name:'ND1',xyz:[1,2,3]});return window.InterfaceBonds.reportOf('x',{truncated:0,rows:[{type:'polar',first:side('HIS'),second:side('ASP'),distance:2.956,geometry:{grade:'good',angle:161.234,hDistance:1.9678}}]});};
 const gradedJson=await page.evaluate(graded);assert.deepEqual(gradedJson.interactions[0],{type:'polar_contact',first:{restype:'HIS',resnr:12,reschain:'A',atom:'ND1',coo:[1,2,3]},second:{restype:'ASP',resnr:12,reschain:'A',atom:'ND1',coo:[1,2,3]},dist:2.96,geometry:{grade:'good',angle:161.2,h_distance:1.97}});
 const gradedText=await page.evaluate(r=>window.InterfaceBonds.textReport(r),gradedJson);assert.match(gradedText,/polar_contact +HIS A12 +ASP A12 +ND1-ND1 +2\.96 +angle 161\.2° +H···A 1\.97 +good/);
 assert.match(await page.evaluate(()=>window.InterfaceBonds.textReport(window.InterfaceBonds.reportOf('x',{rows:[],truncated:4,nucleic:{rows:[],truncated:2}}))),/listed: 0 \(not listed: 6\)/);assert.ok(amino.interactions.some(i=>i.type==='salt_bridge'&&i.geometry===null));assert.ok(zaa.interactions.some(i=>i.type==='base_pair_hbond'&&i.geometry===null));
 checks.push('the listed interactions download as JSON and text reports with PLIP-style fields'); }
 // 2r. Interactions summarised per chain pair, as PDBsum's interface diagram counts the interaction types and the residues involved on either side; one click highlights that interface.
 { await mount(page,'ib-aroma');
 const pairs=page.locator('#interface-bonds-pairs');
 assert.equal(await pairs.getAttribute('aria-label'),'按链对的界面相互作用');
 assert.deepEqual((await pairs.locator('thead th').allTextContents()).map(t=>t.trim()),['链对','π 堆积','阳离子–π','合计','各链残基数']);
 assert.deepEqual(await pairs.locator('tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' '))),['A ↔ B 3 1 4 A 3 · B 2']);
 await pairs.locator('tbody button').first().click();await page.waitForFunction(()=>state.interfaceBondLines===4,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','A:2','A:5','B:1','B:3']);
 assert.equal(await pairs.locator('tbody button').first().getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#interface-bonds-matrix tbody tr[aria-current="true"]').count(),4);
 assert.equal(await page.locator('#interface-bonds-all').getAttribute('aria-pressed'),'false');
 await pairs.locator('tbody button').first().click();await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 await mount(page,'ib-dna');
 assert.ok((await pairs.locator('tbody tr').evaluateAll(trs=>trs.map(tr=>tr.textContent.replace(/\s+/g,' ').trim()))).every(t=>/磷酸盐桥/.test(t)===false));
 assert.deepEqual(await page.locator('#interface-bonds-pairs thead th').allTextContents().then(t=>t.map(x=>x.trim()).filter(x=>/磷酸|碱基/.test(x))),['磷酸盐桥','磷酸氢键','碱基接触']);
 checks.push('interactions per chain pair: counts by type and residues on each side, one click highlights that interface'); }
 // 2s. The same interactions grouped per residue pair, the residue-level view of PDBsum's interface detail and Arpeggio's residue fingerprints: one line per pair with its count, types and shortest distance; one click highlights that pair's contacts.
 { await mount(page,'ib-a');
 const box=page.locator('#interface-bonds-residues-box');
 assert.equal(await box.getAttribute('open'),null); // folded: the atom-level table stays the primary view
 assert.equal((await box.locator('summary').textContent()).replace(/\s+/g,' ').trim(),'按残基对（3 对）');
 await box.locator('summary').click();
 const residuePairs=page.locator('#interface-bonds-residues');
 assert.equal(await residuePairs.getAttribute('aria-label'),'按残基对的界面相互作用');
 assert.deepEqual((await residuePairs.locator('thead th').allTextContents()).map(t=>t.trim()),['残基对','接触数','类型','最短距离 (Å)']);
 assert.deepEqual(await residuePairs.locator('tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' '))),['GLU A2 ↔ ARG B1 5 盐桥非键接触 ×4 原子对 2.00','SER A3 ↔ HIS B1 3 极性接触非键接触 ×2 原子对 2.40','LYS A1 ↔ ASP B1 1 盐桥 3.80'],'atom pairs of a non-bonded contact join the count of their residue pair, most contacts first');
 await residuePairs.locator('tbody button').nth(2).click();await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','B:1']);
 assert.equal(await residuePairs.locator('tbody button').nth(2).getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#interface-bonds-matrix tbody tr[aria-current="true"]').count(),1);
 // a chain-pair highlight replaces the residue-pair one
 await page.locator('#interface-bonds-pairs tbody button').first().click();await page.waitForFunction(()=>state.interfaceBondLines===3,null,{timeout:8000});
 assert.equal(await page.locator('#interface-bonds-pairs tbody button').first().getAttribute('aria-pressed'),'true');
 assert.equal(await residuePairs.locator('tbody button').nth(2).getAttribute('aria-pressed'),'false');
 await page.locator('#interface-bonds-pairs tbody button').first().click();await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-residue-pairs.png')});
 // the residue-pair table downloads as tab-separated values and joins the JSON report, after Arpeggio's residue-level fingerprints
 const tsv=await grab(page,'#interface-bonds-tsv'),lines=tsv.body.trim().split('\n');
 assert.equal(tsv.name,'ib-a-residue-pairs.tsv');
 assert.deepEqual(lines[0].split('\t'),['chain1','resnr1','resname1','chain2','resnr2','resname2','total','min_distance','salt_bridge','polar_contact','pi_stack','pi_cation_interaction','disulfide_bond','phosphate_salt_bridge','phosphate_h_bond','base_contact','base_pair_hbond','non_bonded_contact']);
 assert.deepEqual(lines.slice(1).map(l=>l.split('\t').slice(0,8).join(' ')),['A 2 GLU B 1 ARG 5 2.00','A 3 SER B 1 HIS 3 2.40','A 1 LYS B 1 ASP 1 3.80']);
 assert.equal(lines[1].split('\t').slice(8).join(' '),'1 0 0 0 0 0 0 0 0 4');
 const pairsJson=JSON.parse((await grab(page,'#interface-bonds-json')).body).residue_pairs;
 assert.deepEqual(pairsJson.map(p=>[p.first.reschain,p.first.resnr,p.second.reschain,p.second.resnr,p.total,p.counts.non_bonded_contact]),[['A',2,'B',1,5,4],['A',3,'B',1,3,2],['A',1,'B',1,1,undefined]]);
 // the text report closes with the residue pairs, the residue-level detail of a PDBsum interface page
 const pairsText=await grab(page,'#interface-bonds-text');
 assert.match(pairsText.body,/\r?\n\r?\nresidue pairs: 3 \(most contacts first, at most 50 listed\)\r?\nresidue pair +contacts +types +min dist \(A\)\r?\nGLU A2 - ARG B1 +5 +salt_bridge 1, non_bonded_contact 4 +2\.00\r?\nSER A3 - HIS B1 +3 +polar_contact 1, non_bonded_contact 2 +2\.40\r?\nLYS A1 - ASP B1 +1 +salt_bridge 1 +3\.80$/);
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-residue-pairs.png')});
 checks.push('interactions per residue pair in a folded table: count, types and shortest distance, one click highlights that pair'); }
 // 2t. A disulfide between two chains is a row of the interface table, with its distance and the CB-SG-SG'-CB' torsion; disulfides inside one chain and pairs beyond 2.5 A are not.
 { await mount(page,'ib-ss');await run(page);
 assert.deepEqual(await rows(page).evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' '))),['二硫键 CYS A1 ↔ CYS B1 SG–SG 2.03 —']);
 assert.equal(await text(page.locator('[data-stat="ssbond"] b')),'1');
 assert.match(await rows(page).nth(0).locator('.ib-geo').getAttribute('title'),/二硫键：SG–SG 2\.03 Å，χ3 = -?90°/);
 await rows(page).nth(0).click();await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','B:1']);
 assert.equal(await page.evaluate(()=>state.interfaceBondDashCount),0,'a disulfide is one solid line');
 await page.click('#interface-bonds-clear');await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 const ssJson=JSON.parse((await (async()=>{const [file]=await Promise.all([page.waitForEvent('download'),page.click('#interface-bonds-json')]);const stream=await file.createReadStream();let body='';for await (const chunk of stream) body+=chunk;return body;})()));
 assert.deepEqual(ssJson.interactions.map(i=>[i.type,i.chi3,i.dist,i.first.atom,i.second.atom]),[['disulfide_bond',-90,2.03,'SG','SG']]);
 checks.push('a disulfide between two chains: one row, its stat, distance and torsion, highlight and report entry'); }
 // 2c. Non-bonded contacts, after HBPLUS and LIGPLOT as PDBsum lists them: atom pairs within 3.9 A where at least one atom is a carbon or a sulphur; counted per residue pair under the atom-level table.
 { await mount(page,'ib-nb');await page.click('#interface-bonds-run');await page.waitForSelector('#interface-bonds-residues',{timeout:20000});
 assert.equal(await page.locator('#interface-bonds-matrix').count(),0,'a non-bonded contact alone is not an atom-level row');
 const resPairs=page.locator('#interface-bonds-residues tbody tr');
 assert.deepEqual(await resPairs.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' '))),['ALA A1 ↔ ALA B1 1 非键接触 ×1 原子对 3.80']);
 assert.match(await page.locator('#interface-bonds-residues-box summary').innerText(),/1 对/);
 assert.match(await page.locator('#interface-bonds-card .ib-note').last().innerText(),/非键接触只在残基对表里汇总/);
 assert.match(await page.locator('#interface-bonds-card .ib-note').nth(1).innerText(),/只汇总非键接触/);
 assert.equal(await page.locator('.ib-contact').evaluate(el=>getComputedStyle(el).color),'rgb(38, 50, 56)');
 await page.locator('#interface-bonds-residues tbody button').first().click();
 assert.equal((await page.locator('#interface-bonds-residues tbody button').first().getAttribute('aria-pressed')),'true');
 assert.equal(await page.evaluate(()=>state.interfaceBondLines),0,'no line is drawn for a contact');
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','B:1'],'the two residues are shown as sticks');
 assert.deepEqual(await page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>a.atom).sort()),['CB','CB'],'only the atoms that make the contact');
 checks.push('non-bonded contacts per residue pair: one pair within 3.9 A, a 4.0 A pair left out, no atom-level row'); }
 // 2p. Aromatic contacts between chains share the table: pi stacking (parallel, T-shaped) and cation-pi, after PLIP and Arpeggio; one click highlights both rings.
 { await mount(page,'ib-aroma'); // computed by the previous section
 assert.deepEqual(await rows(page).evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' '))),['π 堆积 PHE A1 ↔ TYR B1 环–环 4.27 平行','π 堆积 TRP A5 ↔ TYR B1 环–环 1.77 平行','π 堆积 HIS A2 ↔ TYR B1 环–环 1.25 T 形','阳离子–π LYS B3 ↔ PHE A1 NZ–环 4.53 —']);
 assert.equal(await text(page.locator('[data-stat="pi-stack"] b')),'3');assert.equal(await text(page.locator('[data-stat="cation-pi"] b')),'1');
 assert.equal(await rows(page).evaluateAll(trs=>trs.filter(tr=>/ARG|LYS B3 ↔ TYR|PHE A1 ↔ TRP/.test(tr.textContent)).length),0,'the far Arg and the same-chain pairs stay out');
 assert.match(await page.locator('#interface-bonds-matrix').getAttribute('aria-label'),/π 堆积/);
 assert.match(await rows(page).nth(0).locator('.ib-geo').getAttribute('title'),/π 堆积（平行）：环心距.*4\.3 Å，法线夹角 0°，错位 1\.5 Å/);
 await rows(page).nth(0).click();await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','B:1']);
 await page.locator('#interface-bonds-clear').click();await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'interface-bonds-aromatic.png')});
 checks.push('aromatic contacts between chains: two parallel and one T-shaped pi stacks and one cation-pi contact, with their stats and highlight'); }
 // 3. Row click / keyboard highlights the bond in the viewer; all / clear buttons.
 assert.deepEqual(await highlighted(page),{sticks:[],lines:0});
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 let hl=await highlighted(page);
 assert.deepEqual(hl.sticks.sort(),['A:5','B:1']);assert.equal(await rows(page).nth(1).getAttribute('aria-current'),'true');
 await page.click('#interface-bonds-all');
 await page.waitForFunction(()=>state.interfaceBondLines===4,null,{timeout:8000});
 hl=await highlighted(page);
 assert.deepEqual([...new Set(hl.sticks)].sort(),['A:1','A:2','A:5','B:1','B:3']);
 assert.equal(await page.locator('#interface-bonds-all').getAttribute('aria-pressed'),'true');
 await page.click('#interface-bonds-clear');
 await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 await rows(page).nth(2).focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 hl=await highlighted(page);assert.deepEqual(hl.sticks.sort(),['A:2','B:1']);
 await page.click('#interface-bonds-clear');await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 checks.push('row, keyboard and buttons highlight bonds in the 3D viewer and clear again');

 // 3f. One interaction type at a time: the stat tile's button filters the atom-level table, as Arpeggio and the Protein Contacts Atlas switch types on and off; a second click shows every row again.
 { await mount(page,'ib-a');if(await page.locator('#interface-bonds-run').count())await run(page);else await page.waitForSelector('#interface-bonds-matrix',{timeout:8000});
 const shown=()=>page.locator('#interface-bonds-matrix tbody tr[data-bond]:visible');
 const toggle=page.locator('[data-filter="polar"]');
 assert.deepEqual(await page.locator('.ib-filter').evaluateAll(buttons=>buttons.map(b=>b.dataset.filter)),['salt','polar'],'a button on each stat tile the structure has');
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 await toggle.click();
 assert.equal(await shown().count(),1);assert.match(await shown().first().innerText(),/SER A3 ↔ HIS B1/);
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.match(await page.locator('#interface-bonds-filter-note').innerText(),/只显示：极性接触，1 行/);
 await page.locator('[data-filter="salt"]').click();
 assert.deepEqual(await shown().evaluateAll(async trs=>trs.map(tr=>[...tr.children].map(td=>td.innerText.trim()).join(' '))),['盐桥 LYS A1 ↔ ASP B1 NZ–OD1 3.80 —','盐桥 GLU A2 ↔ ARG B1 OE1–NH1 3.00 —']);
 assert.equal(await page.locator('#interface-bonds-filter-note').innerText(),'只显示：盐桥，2 行');
 // "show all" follows the filter: what the table lists is what the viewer highlights
 assert.equal(await text(page.locator('#interface-bonds-all')),'显示全部（2 行）');
 await page.click('#interface-bonds-all');await page.waitForFunction(()=>state.interfaceBondLines===2,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','A:2','B:1']);
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 await page.locator('[data-filter="salt"]').click();
 assert.equal(await shown().count(),3);
 assert.equal(await text(page.locator('#interface-bonds-all')),'显示全部');
 await page.waitForFunction(()=>state.interfaceBondLines===3,null,{timeout:8000}); // still showing all, now every row
 await page.click('#interface-bonds-clear');await page.waitForFunction(()=>state.interfaceBondLines===0,null,{timeout:8000});
 // a non-covalent contact is a dashed line in 3D, a disulfide a solid one: the type is not told by colour alone
 await shown().first().click();await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.interfaceBondDashCount),5,'a 3.80 A contact is five dashes');
 assert.match(await page.locator('#interface-bonds-card .ib-note').last().innerText(),/虚线/);
 checks.push('one interaction type at a time: the stat tile buttons filter the atom-level table and toggle back'); }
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

  // 9n. Non-bonded contacts in isolation: the carbon-or-sulphur rule, same-chain pairs left out, capped.
 { const out=await page.evaluate(nbList=>{
   const api=window.FoldspaceInterfaceBonds,atoms=nbList.flatMap(([resn,ch,rn,list])=>Object.entries(list).map(([name,xyz])=>({name,resn,chain:ch,resi:rn,xyz}))),line=(name,resn,ch,rn,c)=>({name,resn,chain:ch,resi:rn,xyz:c});
   const rule=api.nonBondedPairs([line('ND2','ASN','A',3,[0,0,0]),line('ND2','ASN','B',3,[3.5,0,0]),line('SG','CYS','A',4,[0,0,10]),line('NZ','LYS','B',4,[3.7,0,10]),line('CB','ALA','A',5,[0,0,20]),line('CB','ALA','A',6,[3.5,0,20]),line('CB','ALA','A',7,[0,0,30]),line('CB','ALA','B',7,[50,0,30])]);
   return {pairs:api.nonBondedPairs(atoms).map(p=>[p.first.resn+' '+p.first.chain+p.first.resi,p.second.resn+' '+p.second.chain+p.second.resi,p.total,+p.distance.toFixed(2)]),rule:rule.map(p=>p.first.resn+p.second.resn),capped:(()=>{const many=Array.from({length:1200},(_,i)=>[line('CB','ALA','A',100+i,[i*6,0,0]),line('CB','ALA','B',100+i,[i*6+3.8,0,0])]).flat();return [api.nonBondedPairs(many).length, api.CONTACT_PAIRS];})()};
  },nbList);
 assert.deepEqual(out.pairs,[['ALA A1','ALA B1',1,3.8]]);
 assert.deepEqual(out.rule,['CYSLYS'],'only pairs with a carbon or a sulphur count: N-N alone is not a contact, never inside one chain');
 assert.deepEqual(out.capped,[1000,1000],'the residue-pair list of non-bonded contacts is capped');
 const seg=await page.evaluate(()=>{const api=window.FoldspaceInterfaceBonds,a=[0,0,0],b=[3.8,0,0];return [api.dashes(a,b).length,api.dashes(a,b).map(([s,e])=>[+s[0].toFixed(2),+e[0].toFixed(2)]),api.dashes([0,0,0],[0,6,0]).length,api.dashes([0,0,0],[0,0.2,0]).length,api.DASH,api.GAP];});
 assert.deepEqual(seg,[5,[[0,0.45],[0.7,1.15],[1.4,1.85],[2.1,2.55],[2.8,3.25]],8,0,0.45,0.25]);
 checks.push('pure: non-bonded pairs follow the carbon-or-sulphur rule and stay cross-chain and capped'); }
 // 9. Pure API anchors.
 const pure=await page.evaluate(({dnaPdb,fullPdb,aromPdb,cases,ssPdb})=>{
  const api=window.FoldspaceInterfaceBonds,ok=[],fail=[];
  const same=(x,y)=>Math.abs(x-y)<=1e-6;
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const line=(name,resn,ch,rn,c)=>({name,resn,chain:ch,resi:rn,xyz:c});
  const lig=window.FoldspaceLigand,aromAtoms=api.parseHeavyAtoms(aromPdb,'pdb');
  const aromatic=lig.proteinAromatic(aromAtoms);
  chk('proteinAromatic: three pi stacks and one cation-pi contact across the two chains',aromatic.stacking===3&&aromatic.cationPi===1&&aromatic.rows.map(r=>r.type+' '+r.first.resn+' '+r.first.chain+' '+r.second.resn).join('|')==='pi-stack PHE A TYR|pi-stack TRP A TYR|pi-stack HIS A TYR|cation-pi LYS B PHE',aromatic);
  chk('proteinAromatic rows carry points to draw: the ring and charge centres',aromatic.rows.every(r=>r.first.xyz?.length===3&&r.second.xyz?.length===3&&Number.isFinite(r.first.xyz[2])));
  chk('proteinAromatic ignores input without rings or charges',lig.proteinAromatic([]).rows.length===0&&lig.proteinAromatic(api.parseHeavyAtoms(fullPdb,'pdb')).rows.length===0&&lig.proteinAromatic(null).rows.length===0);
  chk('a stack whose rings are 2.1 A apart sideways is not a stack',lig.proteinAromatic(api.parseHeavyAtoms(cases.side,'pdb')).rows.length===0);
  chk('a charge 6.1 A above a ring is not a cation-pi contact',lig.proteinAromatic(api.parseHeavyAtoms(cases.far,'pdb')).rows.length===0);
  chk('rings of one chain do not stack in the list',lig.proteinAromatic(api.parseHeavyAtoms(cases.same,'pdb')).rows.length===0);
  const at=line,empty=[];
  const ssAtoms=api.parseHeavyAtoms(ssPdb,'pdb');
  const ssRows=api.disulfides(ssAtoms);
  chk('disulfides: only between two chains and at most 2.5 A, with the CB-SG-SG-CB torsion',ssRows.length===1&&ssRows[0].first.resi===1&&ssRows[0].second.chain==='B'&&ssRows[0].second.resi===1&&same(ssRows[0].distance,2.03)&&Math.abs(Math.abs(ssRows[0].chi3)-90)<0.01,ssRows);
  chk('a cysteine without CB still gives the bond, without a torsion',(()=>{const one=ssAtoms.filter(a=>!(a.chain==='B'&&a.resi===1&&a.name==='CB'));const found=api.disulfides(one);return found.length===1&&found[0].chi3===null;})());
  chk('disulfides of no atoms is empty',api.disulfides([]).length===0&&api.disulfides(null).length===0);
  const grouped=api.byResiduePair({rows:[{type:'salt',first:line('NZ','LYS','A',1,[0,0,0]),second:line('OD1','ASP','B',1,[3,0,0]),distance:3.8},{type:'polar',first:line('NH1','ARG','A',2,[0,0,0]),second:line('OE1','GLU','B',2,[2,0,0]),distance:3},{type:'salt',first:line('OE1','GLU','B',2,[2,0,0]),second:line('NH1','ARG','A',2,[0,0,0]),distance:3.2},{type:'polar',first:line('OG','SER','A',3,[0,0,0]),second:line('ND1','HIS','B',1,[0,0,0]),distance:3.4}],aromatic:{rows:[]}});
  chk('byResiduePair: contacts of one residue pair merged whatever their order, most contacts first, then by chain and number',JSON.stringify(grouped)===JSON.stringify([{key:'ARG A2 ↔ GLU B2',first:{resn:'ARG',chain:'A',resi:2},second:{resn:'GLU',chain:'B',resi:2},total:2,counts:{polar:1,salt:1},minDistance:3},{key:'LYS A1 ↔ ASP B1',first:{resn:'LYS',chain:'A',resi:1},second:{resn:'ASP',chain:'B',resi:1},total:1,counts:{salt:1},minDistance:3.8},{key:'SER A3 ↔ HIS B1',first:{resn:'SER',chain:'A',resi:3},second:{resn:'HIS',chain:'B',resi:1},total:1,counts:{polar:1},minDistance:3.4}]),grouped);
  chk('byResiduePair of nothing is empty',api.byResiduePair({}).length===0&&api.byResiduePair(null).length===0);
  const paired=api.byChainPair({rows:[1,2].map(n=>({type:'salt',first:line('NZ','LYS','A',1,[0,0,0]),second:line('OD1','ASP','C',n,[3,0,0])})),pairs:[{type:'base-pair',first:line('N1','A','B',5,[0,0,0]),second:line('N6','U','B',9,[0,0,0])},{type:'base-pair',first:line('N1','G','B',6,[0,0,0]),second:line('N2','C','B',8,[0,0,0])}]});
  chk('byChainPair: one entry per pair of chains, the types present only, most interactions first',JSON.stringify(paired.types)==='["salt","base-pair"]'&&JSON.stringify(paired.pairs)===JSON.stringify([{key:'A|C',chains:['A','C'],total:2,counts:{salt:2},residues:{A:1,C:2}},{key:'B',chains:['B'],total:2,counts:{'base-pair':2},residues:{B:4}}]),paired);
  chk('byChainPair of nothing is empty',api.byChainPair({}).pairs.length===0&&api.byChainPair(null).types.length===0);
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
 // The isolated DC of chain C and the DG B6 O6 (16 A from ND2 of Asn A3) stay out of the table.
 const dna=api.parseHeavyAtoms(dnaPdb,'pdb',api.NUCLEIC),plain=api.parseHeavyAtoms(dnaPdb,'pdb'),nuc=api.computeNucleic(dna);
 chk('nucleic parse is opt-in: without the extra names no nucleotide atom is read',plain.every(a=>!['DG','DC','DA'].includes(a.resn))&&dna.some(a=>a.resn==='DG'));
 chk('computeNucleic: 2 phosphate salt bridges + 1 phosphate hydrogen bond + 1 base contact, chain-forming nucleotides only',nuc.phosphate===2&&nuc.base===1&&nuc.phosphateH===1&&nuc.nucleotides===4&&nuc.chains.join(',')==='B'&&nuc.rows.map(r=>r.type+' '+r.atoms+' '+r.distance.toFixed(2)).join(';')==='phosphate NZ–O1P 3.80;phosphate NH1–O2P 3.90;phosphate-h OG–O1P 3.40;base ND2–N7 3.40',[nuc]);
 chk('a protein-only structure has no nucleic contacts',api.computeNucleic(api.parseHeavyAtoms(fullPdb,'pdb',api.NUCLEIC)).rows.length===0);
 return {ok,fail};
 },{dnaPdb,fullPdb,aromPdb,cases:aromCases,ssPdb});
 assert.deepEqual(pure.fail,[],'pure compute anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 // A real protein-protein interface (IL-2 with its receptor, PDB 1JLA): the Trp121-Trp121' cross-interface stack and an Arg over a Trp ring.
 // The torsion agrees with the disulfide card: crambin's disulfides, chains relabelled so that two of them cross chains.
{ const core=require('../web/interface-bonds-core.js'),card=require('../web/ssbond-core.js'),text=fs.readFileSync(path.join(root,'fixtures','1CRN.pdb'),'utf8'),cys=core.parseHeavyAtoms(text,'pdb').map(atom=>({...atom,chain:[4,26,17].includes(+atom.resi)?'A':'B'}));
    assert.deepEqual(core.disulfides(cys).map(row=>[row.first.resi,row.second.resi,row.distance,+row.chi3.toFixed(2)]),[[4,32,card.compute(card.parseHeavyAtoms(text)).bonds[1].distance,-105.61],[26,16,card.compute(card.parseHeavyAtoms(text)).bonds[2].distance,86.41]]);
    checks.push('the disulfide torsion of the interface table matches the disulfide card on crambin'); }
 { const core=require('../web/interface-bonds-core.js'),found=require('../web/ligand-core.js').proteinAromatic(core.parseHeavyAtoms(fs.readFileSync(path.join(root,'fixtures','1JLA.pdb'),'utf8'),'pdb')).rows.map(r=>`${r.type} ${r.stack||''} ${r.first.resn}${r.first.chain}:${r.first.resi}-${r.second.resn}${r.second.chain}:${r.second.resi}`.replace(/\s+/g,' '));
   assert.deepEqual(found,['pi-stack T TRPA:410-TRPB:401','cation-pi ARGB:143-TRPA:88']);
   const atoms=core.parseHeavyAtoms(fs.readFileSync(path.join(root,'fixtures','1JLA.pdb'),'utf8'),'pdb'),bondRows=core.compute(atoms);
   assert.deepEqual(core.byChainPair({...bondRows,aromatic:{rows:require('../web/ligand-core.js').proteinAromatic(atoms).rows}}).pairs.map(pair=>[pair.key,pair.total,pair.residues.A,pair.residues.B]),[['A|B',25,22,21]]);
   assert.equal(core.byResiduePair({...bondRows,aromatic:{rows:require('../web/ligand-core.js').proteinAromatic(atoms).rows}}).length,25); // no two contacts share a residue pair in this interface
   checks.push('a real protein-protein interface (1JLA) lists its cross-chain Trp-Trp stack and Arg-Trp cation-pi contact, summarised as one chain pair of 25 interactions over 22 and 21 residues'); }
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'interface-bonds-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
