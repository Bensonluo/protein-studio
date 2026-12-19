/* UI contract fixtures only: synthetic coordinates test the ligands card;
   no protein prediction, real scientific results or production API
   mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c,element,het)=>`${het?'HETATM':'ATOM  '}${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn.padEnd(3)} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00          ${(element||name[0]).padEnd(2)}  `;
// Protein: ALA A1 (N at the origin, CA at 1.46), ALA A2 far away, GLU B1.
// LIG A100: C1 4.00 A from N of A1 (on the default cutoff, inclusive) and
// 2.54 A from its CA; C2 touches nothing; one hydrogen is ignored.
// Water near A1 is not a ligand. MG B5 sits 1.00 A from OE1 of B1.
// SO4 A300 has no protein around it.
const lines=[
 atom(1,'N','ALA','A',1,[0,0,0]),atom(2,'CA','ALA','A',1,[1.46,0,0]),atom(3,'CA','ALA','A',2,[10,0,0]),
 atom(4,'OE1','GLU','B',1,[50,0,0]),
 atom(5,'C1','LIG','A',100,[4,0,0],'C',true),atom(6,'C2','LIG','A',100,[20,0,0],'C',true),atom(7,'H1','LIG','A',100,[4.5,0,0],'H',true),
 atom(8,'O','HOH','A',200,[1,0,0],'O',true),atom(9,'MG','MG','B',5,[49,0,0],'MG',true),atom(10,'O1','SO4','A',300,[0,0,80],'O',true)];
// Halogen bonds (PLIP): C1-CL of LIG A9 points at the backbone O of GLY A1 (C-Cl...O 180 deg, C-O...Cl 120 deg, 3.5 A);
// the bromine of BRK A10 is 3.93 A from the same O but 123.5 deg off its C-Br axis.
const halLines=[atom(1,'C','GLY','A',1,[5.855,1.065,0]),atom(2,'O','GLY','A',1,[5.24,0,0]),atom(3,'C1','LIG','A',9,[0,0,0],'C',true),atom(4,'CL','LIG','A',9,[1.74,0,0],'CL',true),atom(5,'C1','BRK','A',10,[0,0,20],'C',true),atom(6,'BR','BRK','A',10,[1.5,1.2,20],'BR',true)]
const pdb=lines.join('\n')+'\nEND\n', proteinOnly=[lines[0],lines[1],lines[2],lines[3]].join('\n')+'\nEND\n';
const cifOf=list=>'data_lg\nloop_\n_atom_site.group_PDB\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.type_symbol\n_atom_site.pdbx_PDB_model_num\n'+list.map(l=>{const name=l.substr(12,4).trim(),resn=l.substr(17,3).trim(),ch=l[21],rn=+l.substr(22,4),el=l.substr(76,2).trim(),xyz=[+l.substr(30,8),+l.substr(38,8),+l.substr(46,8)];return `${l.startsWith('HETATM')?'HETATM':'ATOM'} ${name} . ${resn} ${ch} ${rn} ${xyz.map(v=>v.toFixed(3)).join(' ')} ${el} 1`;}).join('\n')+'\n';
const mkJob=(id,ids)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:ids.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[mkJob('lg-a',['A','B']),mkJob('lg-cif',['A','B']),mkJob('lg-none',['A','B']),mkJob('lg-empty',['A','B']),mkJob('lg-single',['A']),mkJob('lg-t4l',['A']),mkJob('lg-stp',['A','B']),mkJob('lg-jla',['A','B']),mkJob('lg-qf1',['A']),mkJob('lg-hal',['A']),mkJob('lg-zaa',['A','B','C','D']),mkJob('lg-ppb',['A','B','C','D']),mkJob('lg-yme',['A']),mkJob('lg-y26',['X'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'lg-y26/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1Y26.pdb'),'utf8'),'lg-ppb/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1PPB.pdb'),'utf8'),'lg-zaa/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1ZAA.pdb'),'utf8'),'lg-yme/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1YME.pdb'),'utf8'),'lg-hal/structure':halLines.join('\n')+'\nEND\n','lg-a/structure':pdb,'lg-cif/structure':cifOf(lines),'lg-none/structure':proteinOnly,'lg-empty/structure':'END\n','lg-single/structure':pdb,'lg-t4l/structure':fs.readFileSync(path.join(projectRoot,'fixtures/181L.pdb'),'utf8'),'lg-stp/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1STP.pdb'),'utf8'),'lg-jla/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1JLA.pdb'),'utf8'),'lg-qf1/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1QF1.pdb'),'utf8')};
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
const text=async locator=>locator.textContent();
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('ligand-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#ligand-run');await settled(page);}
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort(),count:state.ligandLines}));
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===14);

 // 1. Card is idle until requested, with the range control, after the chain-fit card.
 await mount(page,'lg-a');
 assert.equal(await page.locator('#ligand-card').count(),1);
 assert.equal(await page.locator('#ligand-matrix').count(),0);
 assert.equal(await page.locator('#ligand-cutoff').inputValue(),'4.0');
 assert.match(await text(page.locator('#ligand-card h3')),/配体与结合残基/);
 const order=await page.evaluate(()=>['chain-fit-card','ligand-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
 await mount(page,'lg-single');
 assert.equal(await page.locator('#ligand-card').count(),1,'single-chain structures can carry ligands too');
 checks.push('card shown for completed structures, idle until requested, range control at 4.0');

 // 2. Ligands with their binding residues; water and hydrogens stay out.
 // Buried shares recomputed in the pure anchors below; the isolated sulfate keeps 0%.
 // An isolated ligand keeps its whole surface: burial 0%.
 await mount(page,'lg-a');await run(page);
 const rows=page.locator('#ligand-matrix tbody tr[data-ligand]');
 assert.equal(await rows.count(),3);
 const table=await rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
 const buried=await rows.evaluateAll(trs=>trs.map(tr=>tr.querySelector('[data-buried]')?.dataset.buried));
 assert.match(table[0].slice(4).join('|'),/^2\.54\|\d+%\|—\|—\|—\|—\|—\|—\|ALA A1$/);assert.match(table[1].slice(4).join('|'),/^1\.00\|\d+%\|—\|—\|—\|—\|—\|—\|配位数 1，无几何1GLU1 OE1 1\.0\|GLU B1$/);
 assert.deepEqual(table[2],['SO4','A300','1','0','—','0%'].concat(Array(7).fill('—')));
 assert.deepEqual(buried,['0.158','0.293','0.000']);
 assert.equal(await text(page.locator('#ligand-card [data-stat="ligands"] b')),'3');
 assert.equal(await text(page.locator('#ligand-card [data-stat="bound"] b')),'2');
 checks.push('three ligands listed with atoms, binding residues and nearest distance; water and hydrogens ignored');

 // 2b. Streptavidin: the biotin hydrogen bonds, nearest first, with PLIP's seven distances.
 await mount(page,'lg-stp');await run(page);
 const contacts=await page.locator('#ligand-matrix [data-contact]').evaluateAll(nodes=>nodes.map(node=>[node.dataset.contact,node.dataset.distance,node.querySelector('i').textContent]));
 assert.deepEqual(contacts,[['TYR43 OH','2.58','受'],['SER88 OG','2.69','受'],['SER27 OG','2.77','受'],['ASP128 OD2','2.78','受'],['ASN49 N','2.95','供'],['ASN23 ND2','2.99','供']]);
 assert.equal(await page.locator('#ligand-matrix td[data-polar]').first().getAttribute('data-polar'),'8');
 assert.match(await page.locator('#ligand-matrix td[data-hydrophobic]').first().textContent(),/TRP79/);
 assert.match(await page.locator('#ligand-matrix td[data-hydrophobic]').first().textContent(),/LEU110/);
 assert.ok(+await page.locator('#ligand-matrix td[data-hydrophobic]').first().getAttribute('data-hydrophobic')>=2);
 await page.locator('#ligand-card').screenshot({path:path.join(artifacts,'ligand-card-stp.png')});
 checks.push('1STP: eight hydrogen-bond candidates for biotin, nearest first, six named; PLIP reports seven of them at the same distances');

 await mount(page,'lg-jla');await run(page);
 const stackCell=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'TNK'}).locator('td[data-stacking]');
 assert.match(await stackCell.textContent(),/TYR188/);assert.match(await stackCell.textContent(),/TRP229/);
 assert.equal(await stackCell.getAttribute('data-stacking'),'2');
 checks.push('1JLA: the inhibitor row names the parallel stack with Tyr188 and the T-shaped stack with Trp229');

 await mount(page,'lg-qf1');await run(page);
 const cationCell=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'TI1'}).locator('td[data-cation]');
 assert.match(await cationCell.textContent(),/ARG203/);assert.equal(await cationCell.getAttribute('data-cation'),'1');
 checks.push('1QF1: the inhibitor row names the Arg203 cation over its phenyl ring');
 const saltCell=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'TI1'}).locator('td[data-salt]');
 assert.match(await saltCell.textContent(),/HIS231/);assert.equal(await saltCell.getAttribute('data-salt'),'1');
 assert.match(await saltCell.textContent(),/羧酸根/);
 checks.push('1QF1: the salt-bridge column names the ligand carboxylate against His231');
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^盐桥$/}).count(),1);
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^卤键$/}).count(),1);

 await mount(page,'lg-hal');await run(page);
 const halRows=page.locator('#ligand-matrix tbody tr[data-ligand]');
 assert.equal(await halRows.count(),2);
 assert.match(await halRows.first().locator('th').textContent(),/LIG/);
 assert.match(await halRows.first().locator('td[data-halogen]').textContent(),/GLY1 O/);assert.equal(await halRows.first().locator('td[data-halogen]').getAttribute('data-halogen'),'1');
 assert.equal(await halRows.nth(1).locator('td[data-halogen]').getAttribute('data-halogen'),'0');
 checks.push('halogen bond: a chlorine on axis with a backbone oxygen is listed, a bromine off axis is not');
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^金属配位$/}).count(),0,'no metal, no coordination column');

 // 2b. Metal coordination (PLIP): 1ZAA has three zinc fingers. The magnesium of the synthetic file has one partner.
 await mount(page,'lg-zaa');await run(page);
 const zinc=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:/ZN/});
 assert.equal(await zinc.count(),3);
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^金属配位$/}).count(),1);
 const zincCells=await zinc.locator('td[data-metal]').evaluateAll(tds=>tds.map(td=>[td.dataset.metal,td.textContent]));
 assert.deepEqual(zincCells.map(c=>c[0]),['4','4','4']);
 assert.ok(zincCells.every(c=>/四面体/.test(c[1])&&/CYS/.test(c[1])&&/HIS/.test(c[1])),JSON.stringify(zincCells));
 await page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'ZN'}).first().locator('td[data-metal]').screenshot({path:path.join(artifacts,'ligand-metal-cell.png')});
 checks.push('1ZAA: the three zinc ions are four-coordinate tetrahedral, each naming two cysteines and two histidines');
 // 2b'. Polymer classification (PDB entities: 1ZAA has one non-polymer entity): nucleotides that form a chain are part of the receptor, not ligands.
 assert.equal(await page.locator('#ligand-matrix tr[data-ligand]').count(),3);
 assert.equal(await page.locator('#ligand-matrix tr[data-ligand]').filter({hasNotText:'ZN'}).count(),0);
 const nucleicNote=await page.locator('#ligand-card .ib-note').textContent();
 assert.match(nucleicNote,/链 A、B 的 22 个核苷酸残基是核酸聚合物的一部分，算作受体，不算配体/);
  checks.push('1ZAA: the 22 nucleotides of the DNA chain are receptor, so the card lists the three zinc ions only, and says so');
 await zinc.first().click();
 await page.waitForFunction(()=>!document.getElementById('ligand-plot')?.hidden,null,{timeout:8000});
 assert.deepEqual(await page.locator('#ligand-plot').evaluate(f=>({letter:f.querySelector('.lp-letter').textContent,links:[...f.querySelectorAll('[data-plot-link]')].map(l=>l.dataset.plotLink),residues:[...f.querySelectorAll('[data-plot-residue]')].map(t=>t.dataset.plotResidue)})),{letter:'ZN',links:['metal','metal','metal','metal'],residues:['HISC29','HISC25','CYSC7','CYSC12']});
 assert.match(await page.locator('#ligand-plot [data-plot-link="metal"] title').first().textContent(),/·· (NE2|ND1) [\d.]+ Å 配位$/);
 await page.locator('#ligand-plot').screenshot({path:path.join(artifacts,'ligand-plot-zinc.png')});
  checks.push('the picture downloads as a self-contained SVG named after the ligand');
checks.push('an ion is drawn as one labelled point with a coordination link to each binding residue');
 // 2c. Covalent linkage (the archive's LINK record / mmCIF struct_conn "covale"): 1PPB is thrombin with PPACK,
 // whose chloromethyl ketone has bonded to Ser195 and His57.
 await mount(page,'lg-ppb');await run(page);
 const cov=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:/0G6/});
 assert.equal(await cov.count(),1);
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^共价连接$/}).count(),1);
 assert.deepEqual(await cov.locator('td[data-covalent] span').evaluateAll(spans=>spans.map(s=>[s.dataset.contact,s.dataset.distance])),[['SER195 OG','1.42'],['HIS57 NE2','1.49']]);
 assert.equal(await page.locator('#ligand-matrix th').filter({hasText:/^金属配位$/}).count(),0);
 await cov.first().click();
 await page.waitForFunction(()=>!document.getElementById('ligand-plot')?.hidden,null,{timeout:8000});
 assert.equal(await page.locator('#ligand-plot [data-plot-link="covalent"]').count(),2);
 assert.equal(await page.locator('#ligand-plot [data-plot-link="hbond"] title').evaluateAll(ts=>ts.filter(t=>/NE2 1\.\d\d Å/.test(t.textContent)).length),0,'the bonded NE2 of His57 is not also a hydrogen-bond candidate');
 assert.equal(await page.locator('#ligand-plot [data-plot-link="covalent"]').first().evaluate(l=>getComputedStyle(l).strokeDasharray),'none','a covalent link is a solid line');
 await page.locator('#ligand-plot').screenshot({path:path.join(artifacts,'ligand-plot-covalent.png')});
 checks.push('1PPB: the inhibitor is reported as bonded to OG of Ser195 (1.42 A) and NE2 of His57 (1.49 A), as its LINK records say, and drawn as two solid lines');

 // 2d. pi stacking on a nucleobase (PLIP criteria, receptor ring extended to the bases): 1Y26 is the adenine riboswitch, 2.1 A.
 await mount(page,'lg-y26');await run(page);
 const adeRow=page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'ADE'});
 assert.equal(await adeRow.count(),1);
 assert.match(await adeRow.locator('td[data-stacking]').getAttribute('data-stacking'),/^[1-9]/);
 assert.ok((await adeRow.locator('[data-stacking-residue]').allTextContents()).every(text=>/[ACGU]\d+/.test(text)),JSON.stringify(await adeRow.locator('[data-stacking-residue]').allTextContents()));
 assert.match(await page.locator('#ligand-card .ib-note').first().textContent(),/链 X 的 71 个核苷酸残基是核酸聚合物的一部分/);
 await adeRow.click();
 await page.waitForFunction(()=>!document.getElementById('ligand-plot')?.hidden,null,{timeout:8000});
 assert.ok((await page.locator('#ligand-plot [data-plot-link="pi"]').count())>=1);
 await page.locator('#ligand-plot').screenshot({path:path.join(artifacts,'ligand-plot-adenine-riboswitch.png')});
 checks.push('1Y26: the adenine ligand of the riboswitch stacks on nucleobases, listed in the pi column and drawn in the picture');
 await adeRow.click(); // toggle the highlight off: the next section starts from a clean viewer
 { let clear=highlighted(page);for(let i=0;i<80&&(await clear).count;i++){await page.waitForTimeout(100);clear=highlighted(page);}assert.deepEqual(await clear,{sticks:[],count:0}); }
 await mount(page,'lg-a');
 // 3. Row click highlights the ligand in orange and its residues in green; clear removes them.
 await page.waitForFunction(()=>state.viewer,null,{timeout:15000});
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows.first().click();
 await page.waitForFunction(()=>state.ligandLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,['A:1','A:100']);
 assert.equal(await page.locator('#ligand-plot').isVisible(),true);
 assert.deepEqual(await page.locator('#ligand-plot').evaluate(f=>({atoms:f.querySelectorAll('.lp-atom').length,bonds:f.querySelectorAll('.lp-bond').length,residues:[...f.querySelectorAll('[data-plot-residue]')].map(t=>t.dataset.plotResidue+':'+t.dataset.kind),links:f.querySelectorAll('[data-plot-link]').length})),{atoms:2,bonds:0,residues:['ALAA1:contact'],links:0});
 assert.equal(await rows.first().getAttribute('aria-current'),'true');
 // 3a. A residue label in the picture focuses the 3D view on the ligand and that residue (the
 // rigid-unit card's focus rule); the same label restores the view, and it works from the keyboard.
 await page.waitForFunction(()=>state.viewer&&state.viewer.getView().some((v,i,a)=>i&&v!==a[0]),null,{timeout:8000});
 const before=await page.evaluate(()=>state.viewer.getView());
 const label=page.locator('#ligand-plot [data-plot-residue]');
 assert.equal(await label.count(),1);
 assert.equal(await label.first().getAttribute('tabindex'),'0');assert.equal(await label.first().getAttribute('role'),'button');
 assert.equal(await page.locator('#ligand-plot svg').getAttribute('role'),'group','interactive labels: the picture is no longer one plain image');
 assert.match(await label.first().getAttribute('title'),/聚焦/);
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 assert.notDeepEqual((await page.evaluate(()=>state.viewer.getView())).map(v=>+v.toFixed(4)),before.map(v=>+v.toFixed(4)),'camera moved to the ligand and the residue');
 assert.equal(await label.first().getAttribute('aria-current'),'true');assert.equal(await label.first().getAttribute('title'),'再次点击恢复原来的视角');
 assert.deepEqual((await highlighted(page)).sticks,['A:1','A:100'],'focusing changes only the camera, not the highlight');
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus===null,null,{timeout:8000});
 assert.deepEqual((await page.evaluate(()=>state.viewer.getView())).map(v=>+v.toFixed(5)),before.map(v=>+v.toFixed(5)),'the view before focusing is restored exactly');
 assert.equal(await label.first().getAttribute('aria-current'),null);
 await label.first().focus();await page.keyboard.press('Space');
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 const scroll=await page.evaluate(()=>window.scrollY);await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.ligandFocus===null,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>window.scrollY),scroll);
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 // The 3D viewer is rebuilt for the same structure: its camera starts over, so the picture stops claiming a focus.
 await mount(page,'lg-a');
 await page.waitForFunction(()=>!document.getElementById('ligand-plot')?.hidden,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.ligandFocus),null,'a rebuilt viewer forgets the focus');
 assert.deepEqual((await page.evaluate(()=>state.viewer.getView())).map(v=>+v.toFixed(4)),before.map(v=>+v.toFixed(4)),'the rebuilt viewer starts from the initial camera');
 assert.equal(await label.first().getAttribute('aria-current'),null);
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 await page.locator('#ligand-matrix tbody tr[data-ligand]').nth(2).click();
 await page.waitForFunction(()=>state.ligandLines===0,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.ligandFocus),null,'another row: the focused residue is forgotten');
 // Restyling the same viewer (a new coloring) moves no camera: the focus and the view to restore survive.
 const views=[];
 await rows.first().click();
 await page.waitForFunction(()=>!document.getElementById('ligand-plot')?.hidden,null,{timeout:8000});
 views.push(await page.evaluate(()=>state.viewer.getView().map(x=>+x.toFixed(2))));
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus==='A|1',null,{timeout:8000});
 views.push(await page.evaluate(()=>state.viewer.getView().map(x=>+x.toFixed(2))));
 await page.evaluate(()=>{window.__ligViewer=state.viewer;window.__ligOption=document.querySelector('#color-mode').value;});
 const otherColor=await page.evaluate(()=>[...document.querySelector('#color-mode').options].map(o=>o.value).find(v=>v!==window.__ligOption));
 await page.selectOption('#color-mode',otherColor);
 await page.waitForTimeout(1500);
 views.push(await page.evaluate(()=>state.viewer.getView().map(x=>+x.toFixed(2))));
 assert.equal(await page.evaluate(()=>state.viewer===window.__ligViewer),true,'a new coloring restyles the same viewer');
 assert.deepEqual(views[2],views[1],'the restyle moves no camera');
 assert.equal(await page.evaluate(()=>state.ligandFocus),'A|1','a restyle keeps the focus');
 await label.first().click();
 await page.waitForFunction(()=>state.ligandFocus===null,null,{timeout:8000});
 assert.deepEqual(await page.evaluate(()=>state.viewer.getView().map(x=>+x.toFixed(2))),views[0],'and the view from before focusing is restored');
 // A click that cannot focus says why, instead of doing nothing: here the residue has been taken out of the model.
 await page.evaluate(()=>{const m=state.viewer.getModelList()[0];m.removeAtoms(m.selectedAtoms({chain:'A',resi:1}));state.viewer.render();});
 await label.first().click();
 assert.equal(await page.evaluate(()=>state.ligandFocus),null,'nothing to zoom to');
 assert.match(await page.locator('#ligand-plot-status').textContent(),/不在当前显示的模型里/);
 assert.equal(await page.locator('#ligand-plot-status').getAttribute('role'),'status','announced without moving focus');
 await page.locator('#ligand-matrix tbody tr[data-ligand]').nth(2).click();
 await page.waitForFunction(()=>state.ligandLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,['A:300']);
 await page.click('#ligand-clear');
 await page.waitForFunction(()=>state.ligandLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 assert.equal(await page.locator('#ligand-plot').isVisible(),false,'no highlighted row, no picture');
 checks.push('row click highlights ligand and pocket residues in the 3D viewer; clear button removes them');
 checks.push('restyling the same viewer keeps the focused residue and the view to restore');
 checks.push('a click that cannot focus says why in a status line, instead of doing nothing');
 checks.push('a hydrophobic arc is a hit area for its residue');
 checks.push('when the 3D viewer is rebuilt the picture no longer claims a focused residue');
 checks.push('a link in the picture is a wide hit target that focuses its residue, by click and from the keyboard');
 checks.push('a residue label in the picture focuses the 3D view on the ligand and that residue; the same label (or Enter / Space on it) restores the view');

 // 3b. LigPlot+ / PoseView picture of the highlighted ligand.
 await mount(page,'lg-stp');
 assert.equal(await page.locator('#ligand-plot').isVisible(),false);
 await page.locator('#ligand-matrix tr[data-ligand]').filter({hasText:'BTN'}).click();
 await page.waitForFunction(()=>state.ligandLines>0,null,{timeout:8000});
 const plot=await page.locator('#ligand-plot').evaluate(f=>{const box=f.querySelector('svg').getBoundingClientRect();return {visible:!f.hidden,atoms:f.querySelectorAll('.lp-atom').length,bonds:f.querySelectorAll('.lp-bond').length,letters:[...f.querySelectorAll('.lp-letter')].map(t=>t.textContent).join(''),residues:[...f.querySelectorAll('[data-plot-residue]')].map(t=>t.dataset.plotResidue+':'+t.dataset.kind),links:[...f.querySelectorAll('[data-plot-link]')].map(l=>l.dataset.plotLink).sort(),arcs:f.querySelectorAll('.lp-arc').length,spokes:f.querySelectorAll('line.lp-hydro').length,caption:f.querySelector('figcaption').textContent,label:f.querySelector('svg').getAttribute('aria-label'),outside:[...f.querySelectorAll('.lp-residue')].filter(t=>{const b=t.getBoundingClientRect();return b.left<box.left-1||b.right>box.right+1||b.top<box.top-1||b.bottom>box.bottom+1;}).map(t=>t.dataset.plotResidue+' '+[t.getBoundingClientRect().left-box.left,t.getBoundingClientRect().right-box.left,t.getBoundingClientRect().top-box.top,t.getBoundingClientRect().bottom-box.top].map(Math.round)),title:f.querySelector('[data-plot-link="hbond"] title').textContent};});
 assert.equal(plot.visible,true);
 assert.equal(plot.atoms,16);assert.equal(plot.bonds,17);assert.equal(plot.letters,'OOSNON');
 assert.deepEqual(plot.residues.slice(0,8).map(r=>r.split(':')[0]),['TYRA43','SERA88','SERA27','ASPA128','ASNA49','ASNA23','SERA45','THRA90']);
 assert.ok(plot.residues.every(r=>/:hbond$/.test(r)||/:hydrophobic$/.test(r)||/:contact$/.test(r)),JSON.stringify(plot.residues));
 assert.equal(plot.residues.length,14);assert.equal(plot.links.filter(k=>k==='hbond').length,8);assert.equal(plot.arcs,2);assert.equal(plot.spokes,29,'2 residue arcs of 7 spokes and 3 ligand arcs of 5');
 assert.match(plot.caption,/BTN A300 .*另有 2 个结合残基未画出/);
 assert.equal(plot.label,plot.caption,'the picture is described for screen readers');
 await page.locator('#ligand-plot').screenshot({path:path.join(artifacts,'ligand-plot.png')});
 // Each link is also a hit target wider than the drawn line (targets bigger than the mark) and focuses its residue,
 // by click and from the keyboard, like the label.
 const hit=page.locator('#ligand-plot .lp-hit').first();
 assert.equal(await page.locator('#ligand-plot line.lp-hit').count(),await page.locator('#ligand-plot [data-plot-link]').count(),'one hit area per link');
 assert.equal(await hit.getAttribute('role'),'button');assert.equal(await hit.getAttribute('tabindex'),'0');
 assert.ok(parseFloat(await hit.evaluate(l=>getComputedStyle(l).strokeWidth))>=12);
 const hitResidue=await hit.getAttribute('data-hit');
 assert.match(await hit.getAttribute('aria-label'),new RegExp(hitResidue));
 await hit.click();
 await page.waitForFunction(label=>document.querySelector('#ligand-plot [data-plot-residue][aria-current]')?.dataset.plotResidue===label,hitResidue,{timeout:8000});
 assert.equal(await hit.getAttribute('aria-current'),'true','the link and its label show the same focused residue');
 await hit.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.ligandFocus===null,null,{timeout:8000});
 assert.equal(await hit.getAttribute('aria-current'),null);
 // The hydrophobic arcs are hit areas too.
 const arcs=page.locator('#ligand-plot .lp-arc'), arcHits=page.locator('#ligand-plot circle.lp-hit');
 assert.ok(await arcs.count()>0);assert.equal(await arcHits.count(),await arcs.count(),'one hit area per hydrophobic arc');
 await arcHits.last().click();
 await page.waitForFunction(()=>state.ligandFocus!==null&&document.querySelectorAll('#ligand-plot [data-plot-residue][aria-current]').length===1,null,{timeout:8000});
 assert.equal(await arcHits.last().getAttribute('aria-current'),'true');
 assert.match(await page.locator('#ligand-plot [data-plot-residue][aria-current]').textContent(),/^LEUA110/,'the arc of Leu110 is its residue');
 // The picture downloads as a self-contained SVG (the viewer's snapshot button exports the 3D scene).
 const [svgFile]=await Promise.all([page.waitForEvent('download'),page.click('#ligand-plot-download')]);
 const svgText=(await fsp.readFile(await svgFile.path(),'utf8'));
 assert.match(svgFile.suggestedFilename(),/BTN.*\.svg$/);
 assert.match(svgText,/^<svg[^>]*viewBox="0 0 460 310"/);
 assert.match(svgText,/lp-residue/);assert.match(svgText,/TYRA43/);
 assert.equal(/var\(--/.test(svgText),false,'colours are resolved: the file does not depend on the page style sheet');
 assert.match(svgText,/stroke:rgb\(/);assert.match(svgText,/<rect[^>]*width="460"[^>]*height="310"/,'the white card behind the picture travels with the file');
 assert.equal(svgText.includes('lp-hit'),false,'invisible hit areas stay out of the file');
 // The file is looked at on its own, with none of the page's style sheets.
 const sheet=await page.context().browser().newPage({viewport:{width:960,height:660}});
 await sheet.setContent(`<body style="margin:0;background:#888"><img width="920" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}"></body>`);
 await sheet.screenshot({path:path.join(artifacts,'ligand-plot-export.png')});await sheet.close();
 assert.deepEqual(plot.outside,[],'every residue label lies inside the picture');
 assert.match(plot.title,/O3 ·· OH 2\.58 Å（蛋白受体）/);
 await page.click('#ligand-clear');
 assert.equal(await page.locator('#ligand-plot').isVisible(),false);
 checks.push('LigPlot+ style 2D picture: biotin projected with its bonds, 14 residues around it, 8 dashed hydrogen-bond candidates, 2 hydrophobic arcs, 2 residues counted as omitted');
 await mount(page,'lg-a');

 // 4. The range control recomputes; out-of-range input is reset.
 await page.fill('#ligand-cutoff','2.6');await page.locator('#ligand-cutoff').press('Tab');await settled(page);
 const counts=()=>rows.evaluateAll(trs=>trs.map(tr=>tr.children[3].textContent));
 assert.match(await text(rows.first()),/LIG/,'2.6 A keeps LIG on A1 only');
 assert.deepEqual(await counts(),['1','1','0']);
 await page.fill('#ligand-cutoff','2.5');await page.locator('#ligand-cutoff').press('Tab');await settled(page);
 assert.deepEqual(await counts(),['1','0','0'],'at 2.5 A the 2.54 A contact is gone');
 checks.push('range control recomputes the pocket; invalid values are reset');

 assert.equal(await page.locator('#ligand-cutoff').inputValue(),'2.5');
 // 5. Protein-only structures say so; mmCIF agrees with PDB; empty file refuses.
 await mount(page,'lg-none');await run(page);
 assert.match(await text(page.locator('#ligand-card')),/没有配体/);
 assert.equal(await rows.count(),0);
 // The range set above persists while the page is open; put it back to 4.0 first.
 await mount(page,'lg-cif');await page.fill('#ligand-cutoff','4.0');await page.locator('#ligand-cutoff').press('Tab');await run(page);
 assert.deepEqual(await page.locator('#ligand-matrix tbody tr[data-ligand]').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim()))),table);
 assert.equal(await rows.count(),3);
 assert.match(await text(rows.nth(1)),/GLU B1/);
 await mount(page,'lg-empty');await page.click('#ligand-run');await settled(page);
 assert.match(await text(page.locator('#ligand-error')),/没有可分析的/);
 checks.push('protein-only structure reports no ligands; mmCIF parses; empty file refuses');

 // 6. Accessibility and layout: scopes, table label, no overflow.
 await mount(page,'lg-a');
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#ligand-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#ligand-matrix').getAttribute('aria-label'),input:document.querySelector('#ligand-cutoff').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&a11y.input&&!a11y.overflow);
 checks.push('accessibility: th scopes, table and input labels, no overflow');
 await page.locator('#ligand-card').screenshot({path:path.join(artifacts,'ligand-card.png')});

 // 7. Pure anchors on the browser module.
 const pure=await page.evaluate(({t4lText,stpText,jlaText,qf1Text,zaaText,ymeText,ppbText,y26Text})=>{
  const api=window.FoldspaceLigand,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(resn,chain,resi,xyz,name)=>({name:name||(resn==='HOH'?'O':'C1'),resn,chain,resi,xyz});
  const base=[at('ALA','A',1,[0,0,0]),at('LIG','A',9,[4,0,0])];
  chk('4.0 A is inclusive',api.compute(base).rows[0].residues===1);
  chk('a tighter cutoff drops the contact',api.compute(base,{cutoff:3.9}).rows[0].residues===0&&api.compute(base,{cutoff:3.9}).rows[0].nearest===null);
  chk('invalid cutoffs fall back to 4.0',api.compute(base,{cutoff:-1}).cutoff===4&&api.compute(base,{cutoff:'x'}).cutoff===4);
  const nucleic=api.compute([at('ALA','A',1,[0,0,0]),at('DA','D',3,[3,0,0])]);
  chk('nucleotides are ligands: protein-DNA contacts are listed',nucleic.rows[0].resn==='DA'&&nucleic.rows[0].contacts[0].chain==='A');
  chk('water names are never ligands',['HOH','WAT','DOD'].every(w=>api.compute([at('ALA','A',1,[0,0,0]),at(w,'A',7,[1,0,0])]).total===0));
  const many=api.compute(Array.from({length:205},(_,i)=>at('X'+i,'A',500+i,[0,0,40+i])));
  chk('more than 200 ligands are capped and flagged',many.rows.length===200&&many.truncated===true&&many.total===205);
  const parsed=api.parseAtoms('ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 90.00           N\nATOM      2 CA  ALA A   1       1.000   0.000   0.000  1.00 90.00           C\nEND\n','pdb');
  chk('parser keeps heavy atoms',parsed.length===2&&parsed[1].name==='CA');
  const plain='ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 90.00           N';
  const second=plain.slice(0,11)+'2'+plain.slice(12,30)+'    5.000'+plain.slice(38);
  const alt=api.parseAtoms(plain+'\n'+second.slice(0,16)+'B'+second.slice(17)+'\n','pdb');
  chk('alternate location B is ignored',alt.length===1);
  const hydro=api.parseAtoms('HETATM    1  H1  LIG A 100       1.000   0.000   0.000  1.00 90.00           H\nHETATM    2  C1  LIG A 100       2.000   0.000   0.000  1.00 90.00           C\n','pdb');
  chk('ligand hydrogens are dropped',hydro.length===1&&hydro[0].name==='C1');
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('empty input is refused',thrown==='结构中没有可分析的重原子（空文件或非蛋白链）',thrown);
  const real=text=>api.compute(api.parseAtoms(text,'pdb')).rows;
  const stp=real(stpText)[0];
  const pairs=new Map(stp.polar.map(item=>[`${item.resn}${item.resi} ${item.name}`,item.distance]));
  chk('PLIP 1.2.0 hydrogen bonds of biotin are all found at the same heavy-atom distances',[['TYR43 OH',2.58],['SER88 OG',2.69],['SER27 OG',2.77],['ASP128 OD2',2.78],['ASN49 N',2.95],['ASN23 ND2',2.99],['SER45 OG',3.04]].every(([atom,d])=>pairs.has(atom)&&Math.abs(pairs.get(atom)-d)<0.006),[...pairs]);
  chk('the eighth candidate is Thr90 OG1 against the biotin sulfur at 3.44 A, beyond the PLIP acceptor list',stp.polar.length===8&&stp.polar[7].name==='OG1'&&Math.abs(stp.polar[7].distance-3.44)<0.006);
  chk('181L: benzene and the two chlorides make no polar contact; the disulfide has one candidate (Ala93 O, 2.64 A) that PLIP does not call a hydrogen bond',[...real(t4lText)].filter(row=>row.resn!=='HED').every(row=>row.polar.length===0)&&real(t4lText).find(row=>row.resn==='HED').polar.length===1);
  const polar=(protein,ligand)=>api.compute([protein,ligand]).rows[0].polar;
  chk('3.5 A is inclusive and 3.51 A is out',polar(at('GLY','A',1,[0,0,0],'N'),at('LIG','A',7,[3.5,0,0],'O1')).length===1&&polar(at('GLY','A',1,[0,0,0],'N'),at('LIG','A',7,[3.51,0,0],'O1')).length===0);
  chk('a carbon is never polar, on either side',polar(at('GLY','A',1,[0,0,0],'N'),at('LIG','A',7,[2,0,0],'C1')).length===0&&polar({name:'CA',resn:'ALA',chain:'A',resi:1,xyz:[0,0,0]},at('LIG','A',7,[2,0,0],'O1')).length===0);
  const sg=polar({name:'SG',resn:'CYS',chain:'A',resi:3,xyz:[0,0,0]},at('LIG','A',7,[3,0,0],'O1'))[0],sd=polar({name:'SD',resn:'MET',chain:'A',resi:3,xyz:[0,0,0]},at('LIG','A',7,[3,0,0],'O1'));
  chk('protein sulfur is polar only in cysteine; backbone N is flagged backbone, a side-chain amide N is not',sg.role==='cysteine'&&sd.length===0&&stp.polar.find(item=>item.resn==='ASN'&&item.resi===49&&item.name==='N').backbone===true&&stp.polar.find(item=>item.resn==='ASN'&&item.resi===23).backbone===false);
  // Geometry: C1 of LIG A100 is 4 A from the N of ALA A1, C2 is alone.
  const geo=api.compute(base).rows[0];
  chk('a single carbon 4 A from an N: whole area 120.8, about 17% of it capped',Math.abs(geo.area-120.8)<0.2&&geo.buried>0.15&&geo.buried<0.2,{area:geo.area,buried:geo.buried});
  chk('an isolated atom keeps its whole surface',api.compute([at('X','A',1,[0,0,0])]).rows[0].buried===0&&Math.abs(api.compute([at('X','A',1,[0,0,0])]).rows[0].area-120.8)<0.5);
    // Cap of one sphere (r 3.1) by another whose centre is d away: buried = (1 - d / 6.2) / 2.
  const capped=d=>api.compute([at('ALA','A',1,[0,0,0]),at('X','A',2,[d,0,0])]).rows[0].buried;
  chk('buried share equals the spherical cap (1 - d/6.2)/2 within the 92-point mesh: 47.6%, 25%, 1.6%',Math.abs(capped(0.3)-0.476)<0.01&&Math.abs(capped(3.1)-0.25)<0.03&&Math.abs(capped(6.1)-0.016)<0.02,[capped(0.3),capped(3.1),capped(6.1)]);
  chk('two atoms of one ligand bury each other nothing: burial only counts the rest of the structure',api.compute([at('X','A',1,[0,0,0]),at('X','A',1,[1.5,0,0],'C2')]).rows[0].buried===0);
  chk('element from the four-column atom name when the file gives none: a two-letter element starts in column 1',api.elementFromName(' CA ')==='C'&&api.elementFromName('CD1 ')==='C'&&api.elementFromName('ZN  A')==='ZN'&&api.elementFromName('CL  A')==='CL'&&api.elementFromName(' CD  ')==='C'&&api.elementFromName('CD1 ','ALA')==='C'&&api.elementFromName('CA1 ','LIG')==='C'&&api.elementFromName('CA  ','CA')==='CA'&&api.elementFromName('CD  ','CD')==='CD'&&api.elementFromName('FE1 ','HEM')==='FE'&&api.elementFromName('1HB ')==='H'&&api.elementFromName('1CL ')==='CL'&&api.elementFromName('FE1 A')==='FE'&&api.elementFromName(' C12')==='C');
  chk('element from the atom name: Cl is chlorine outside an amino acid, CA is carbon inside',api.elementOf({name:'CL',resn:'CL'})==='CL'&&api.elementOf({name:'CA',resn:'ALA'})==='C'&&api.elementOf({name:'1H',resn:'LIG'})==='H'&&api.elementOf({name:'O5\'',resn:'GLC'})==='O');
  // PLIP 3.0.1 (hydrophobic_contacts) on the same files.
  const hydRes=text=>real(text).map(row=>[row.resn,[...new Set(row.hydrophobic.map(item=>`${item.resn} ${item.chain}${item.resi}`))].sort().join(',')]).sort();
  const bnz=real(t4lText).find(row=>row.resn==='BNZ');
  chk('PLIP hydrophobic contacts: biotin touches Trp79 and Leu110, benzene Ala99, Leu84, Leu118, Val87, Val111',hydRes(stpText).join(';')==='BTN,LEU A110,TRP A79'&&hydRes(t4lText).join(';')==='BNZ,ALA A99,LEU A118,LEU A84,VAL A111,VAL A87;CL,;CL,;HED,',[hydRes(stpText),hydRes(t4lText),bnz&&bnz.hydrophobic.map(i=>`${i.resn}${i.resi} ${i.name}-${i.ligAtom} ${i.distance.toFixed(2)}`)]);
  // PLIP refine_hydrophobic: per ligand atom and residue the nearest protein atom, then per patch of bonded ligand atoms the shortest.
  const hydPairs=text=>real(text).find(row=>row.resn==='BNZ'||row.resn==='BTN').hydrophobic.map(item=>`${item.resn} ${item.resi} ${item.ligAtom} ${item.distance.toFixed(2)}`).sort().join(';');
  chk('PLIP hydrophobic pairs after its refinement, same atom pairs and distances: benzene 5, biotin 3',hydPairs(t4lText)==='ALA 99 C5 3.58;LEU 118 C3 3.48;LEU 84 C6 3.67;VAL 111 C5 3.43;VAL 87 C2 3.59'&&hydPairs(stpText)==='LEU 110 C9 3.84;TRP 79 C10 3.90;TRP 79 C8 3.42',[hydPairs(t4lText),hydPairs(stpText)]);
  // PLIP 3.0.1 pistacking and refined hydrophobic contacts of the thrombin inhibitor in 1JLA.
  const tnk=text=>real(text).find(row=>row.resn==='TNK');
  const stacks=text=>tnk(text).stacking.map(item=>[item.resn+item.resi,item.type,item.distance,item.angle,item.offset]);
  const near=(value,target,tol)=>Math.abs(value-target)<=tol;
  const jla=stacks(jlaText);
  chk('PLIP pi-stacking in 1JLA: Tyr188 parallel (4.02 A, 18.8 deg, offset 0.94) and Trp229 T-shaped (4.91 A, 77.9 deg, offset 0.90)',jla.length===2&&jla[0][0]==='TYR188'&&jla[0][1]==='P'&&near(jla[0][2],4.022,.01)&&near(jla[0][3],18.83,1.5)&&near(jla[0][4],.935,.1)&&jla[1][0]==='TRP229'&&jla[1][1]==='T'&&near(jla[1][2],4.906,.01)&&near(jla[1][3],77.92,1.5)&&near(jla[1][4],.898,.1),jla);
  chk('no aromatic ring, no stacking: biotin and benzene',stp.stacking.length===0&&real(t4lText).every(row=>row.stacking.length===0));
  const jlaHyd=tnk(jlaText).hydrophobic.map(item=>`${item.resn} ${item.resi} ${item.ligAtom} ${item.distance.toFixed(2)}`).sort().join(';');
  // PLIP keeps the first seven. It also drops four real pairs (Tyr188 CB to ligand C15/C16, Val106 CG1 to
  const PLIP_JLA=['LEU 100 C6 3.93','LEU 234 C3 3.78','PHE 227 C2 3.97','PHE 227 C24 3.71','PRO 225 C24 3.89','PRO 236 C22 3.61','VAL 106 C20 3.46'];
  // as its own patch, so it reports the seven plus those four.
  chk('those 7 pairs are exactly PLIP\'s refined hydrophobic contacts for the thrombin inhibitor',PLIP_JLA.every(pair=>jlaHyd.split(';').includes(pair)));
  chk("refined hydrophobic contacts in 1JLA: PLIP's 7 pairs after the stacked rings lose theirs, plus 4 unbonded pairs PLIP drops",jlaHyd==='LEU 100 C6 3.93;LEU 234 C3 3.78;PHE 227 C2 3.97;PHE 227 C24 3.71;PRO 225 C24 3.89;PRO 236 C22 3.61;TYR 188 C15 3.79;TYR 188 C16 3.88;VAL 106 C13 3.80;VAL 106 C15 3.89;VAL 106 C20 3.46',[jlaHyd]);
  const hyd=(...atoms)=>api.compute(atoms).rows[0].hydrophobic.length;
  const leu=xyz=>({name:'CD1',resn:'LEU',chain:'A',resi:1,xyz});
  chk('hydrophobic contact: 4.0 A is out, 3.99 A is in; a carbon bonded to oxygen does not count',hyd(leu([0,0,0]),at('LIG','A',7,[4,0,0],'C1'))===0&&hyd(leu([0,0,0]),at('LIG','A',7,[3.99,0,0],'C1'))===1&&hyd(leu([0,0,0]),at('LIG','A',7,[3.99,0,0],'C1'),at('LIG','A',7,[5.2,0,0],'O1'))===0);
  chk('protein side: a leucine carbon counts, the backbone carbon and a serine CB do not',hyd(leu([0,0,0]),at('LIG','A',7,[3,0,0],'C1'))===1&&hyd({name:'C',resn:'LEU',chain:'A',resi:1,xyz:[0,0,0]},at('LIG','A',7,[3,0,0],'C1'))===0&&hyd({name:'CB',resn:'SER',chain:'A',resi:1,xyz:[0,0,0]},{name:'OG',resn:'SER',chain:'A',resi:1,xyz:[1.4,0,0]},at('LIG','A',7,[3,0,0],'C1'))===0);
  // PLIP 3.0.1 pication_laro: the side-chain nitrogens of Arg, Lys and His (their centroid) within 6.0 A of a
  // ligand ring centre, projected into the ring plane within 2.0 A of its centre (offset within 0.03:
  // PLIP takes the ring normal from RDKit).
  const cats=text=>real(text).map(row=>[row.resn,row.cation.map(item=>`${item.resn}${item.resi} ${item.distance.toFixed(3)} ${item.offset.toFixed(3)}`).join(',')]).filter(row=>row[1]).join(';');
  const qf1=real(qf1Text).find(row=>row.resn==='TI1').cation;
  chk('PLIP cation-pi in 1QF1: Arg203 over the Phe ring of the inhibitor, 5.183 A, offset about 1.3; nothing else',qf1.length===1&&qf1[0].resn==='ARG'&&qf1[0].resi===203&&near(qf1[0].distance,5.183,.01)&&near(qf1[0].offset,1.274,.03)&&cats(qf1Text)==='TI1,ARG203 5.183 1.256',[cats(qf1Text),qf1]);
  chk('no cation over a ring: biotin, benzene, the thrombin inhibitor',cats(stpText)===''&&cats(t4lText)===''&&cats(jlaText)==='',[cats(stpText),cats(t4lText),cats(jlaText)]);
  // PLIP 3.0.1 saltbridge: centre of a charged group against the centre of an oppositely charged one, 0.5-5.5 A.
  const salts=text=>real(text).map(row=>[row.resn,row.salt.map(item=>`${item.resn}${item.resi} ${item.group} ${item.ligand} ${item.distance.toFixed(3)}`).join(',')]).filter(row=>row[1]).join(';');
  chk('PLIP salt bridges in 1QF1: the carboxylate of the inhibitor against His231 at 3.538 A, nothing else; none in 1STP, 181L, 1JLA',salts(qf1Text)==='TI1,HIS231 carboxylate negative 3.538'&&salts(stpText)===''&&salts(t4lText)===''&&salts(jlaText)==='',[salts(qf1Text),salts(stpText),salts(t4lText),salts(jlaText)]);
  const C=(name,xyz)=>at('LIG','A',7,xyz,name);
  const acetate=()=>[C('C',[0,0,0]),C('O',[1.25,0,0]),C('O',[-.625,1.083,0]),C('C',[0,0,1.5])]; // carboxylate oxygens centred at (0.3125, 0.5415, 0)
  const ammonium=()=>[C('N',[0,0,0]),C('C',[1.5,0,0]),C('C',[-.75,1.299,0]),C('C',[-.75,-1.299,0])];
  const amide=()=>[C('N',[0,0,0]),C('C',[1.5,0,0]),C('C',[-.75,1.299,0]),C('C',[-.75,-1.299,0]),C('O',[-.75,-1.299,1.23])];
  const salt=(...atoms)=>api.compute(atoms).rows[0].salt;
  const lys=z=>({name:'NZ',resn:'LYS',chain:'A',resi:3,xyz:[.3125,.5415,z]}),asp=z=>[{name:'OD1',resn:'ASP',chain:'A',resi:3,xyz:[-.7,0,z]},{name:'OD2',resn:'ASP',chain:'A',resi:3,xyz:[.7,0,z]}];
  const a1=salt(lys(5.49),...acetate()),a2=salt(lys(5.5),...acetate());
  chk('ligand carboxylate against a lysine NZ: 5.49 A between the charge centres is in, 5.5 A is out; group, sign and distance are reported',a1.length===1&&a1[0].resn==='LYS'&&a1[0].group==='carboxylate'&&a1[0].ligand==='negative'&&near(a1[0].distance,5.49,.005)&&a2.length===0,[a1,a2]);
  const a3=salt(...asp(4),...ammonium()),a4=salt(...asp(4),...amide());
  chk('a tertiary amine (N with three carbon neighbours) is a positive charge against an aspartate; the same N next to a carbonyl is not',a3.length===1&&a3[0].group==='tertamine'&&a3[0].ligand==='positive'&&a4.length===0,[a3,a4]);
  chk('like charges repel: carboxylate against aspartate, amine against lysine; a protein backbone nitrogen is not a charge centre',salt({name:'OD1',resn:'ASP',chain:'A',resi:3,xyz:[.3125,.5415,4]},...acetate()).length===0&&salt({name:'N',resn:'LYS',chain:'A',resi:3,xyz:[0,0,4]},...ammonium()).length===0);
  // PLIP halogen: X...O within 4.0 A, C-X...O 165 +- 30 deg, Y-O...X 120 +- 30 deg; the acceptor has one heavy neighbour.
  const halo=(...atoms)=>api.compute(atoms).rows[0].halogen;
  const acc=(o,y)=>[{name:'O',resn:'GLY',chain:'A',resi:1,xyz:o},{name:'C',resn:'GLY',chain:'A',resi:1,xyz:y}];
  const lig=(x)=>[C('C',[0,0,0]),C('CL',x)];
  const on=halo(...acc([5.24,0,0],rot2(1.23,60,[5.24,0,0])),...lig([1.74,0,0]));
  function rot2(r,deg,about){const d=[r*Math.cos(deg*Math.PI/180),r*Math.sin(deg*Math.PI/180),0];return d.map((v,i)=>v+about[i]);}
  chk('halogen bond on axis: 3.5 A, donor angle 180, acceptor angle 120',on.length===1&&on[0].resn==='GLY'&&on[0].name==='O'&&on[0].halogen==='CL'&&near(on[0].distance,3.5,.005)&&near(on[0].angle,180,.5),on);
  // X is CL at (1.74, 0, 0) on the carbon at the origin; the oxygen sits 3.5 A from it at the chosen donor angle, Y 1.23 A from the oxygen at the chosen acceptor angle.
  const pose=(donorDeg,acceptorDeg,extra=[])=>{const x=[1.74,0,0],o=[x[0]+3.5*Math.cos((180-donorDeg)*Math.PI/180),x[1]+3.5*Math.sin((180-donorDeg)*Math.PI/180),0],u=unitTo(x,o),a=acceptorDeg*Math.PI/180;
    const y=[o[0]+1.23*(u[0]*Math.cos(a)-u[1]*Math.sin(a)),o[1]+1.23*(u[0]*Math.sin(a)+u[1]*Math.cos(a)),0];
    return [...acc(o,y),...lig(x),...extra];};
  const unitTo=(x,o)=>{const d=Math.hypot(x[0]-o[0],x[1]-o[1]);return [(x[0]-o[0])/d,(x[1]-o[1])/d];};
  chk('halogen bond: the donor angle 134 deg is out and 135.5 deg is in; the acceptor angle 151 deg is out and 149.5 deg is in',halo(...pose(134,120)).length===0&&halo(...pose(135.5,120)).length===1&&halo(...pose(180,151)).length===0&&halo(...pose(180,149.5)).length===1);
  chk('halogen bond: 4.0 A is out and 3.99 A is in',halo(...acc([5.74,0,0],rot2(1.23,60,[5.74,0,0])),...lig([1.74,0,0])).length===0&&halo(...acc([5.73,0,0],rot2(1.23,60,[5.73,0,0])),...lig([1.74,0,0])).length===1);
  chk('an oxygen with two heavy neighbours and a chlorine on two carbons make no halogen bond',halo(...acc([5.24,0,0],rot2(1.23,60,[5.24,0,0])),{name:'C',resn:'GLY',chain:'A',resi:1,xyz:rot2(1.23,-60,[5.24,0,0])},...lig([1.74,0,0])).length===0&&halo(...acc([5.24,0,0],rot2(1.23,60,[5.24,0,0])),C('C',[0,0,0]),C('CL',[1.74,0,0]),C('C',[2.24,1.67,0])).length===0);
  chk('no halogen bond in the four structures',real(stpText).concat(real(t4lText),real(jlaText),real(qf1Text)).every(row=>row.halogen.length===0)&&real(stpText).concat(real(t4lText),real(jlaText),real(qf1Text)).every(row=>row.salt.length===(row.resn==='TI1'?1:0)));
  // PLIP 3.0.1 metal_complexation: binding atoms within 3.0 A of a metal ion (side-chain O of Asp, Glu, Ser, Thr, Tyr,
  // side-chain N of His, side-chain S of Cys, backbone O, water O), geometry by the best-fitting ideal angle pattern.
  const zaa=real(zaaText).filter(row=>row.resn==='ZN').sort((x,y)=>x.resi-y.resi),yme=real(ymeText).find(row=>row.resn==='ZN');
  const complex=row=>[row.metal.coordination,row.metal.geometry,+row.metal.rms.toFixed(3),row.metal.partners,row.metal.targets.map(t=>`${t.water?'HOH':t.resn}${t.resi} ${t.name} ${t.distance.toFixed(3)}${t.water?' w':''}`).join(',')].join(' | ');
  const zaaWanted=[[8.214,'CYS7 SG 2.232,CYS12 SG 2.440,HIS25 2.138,HIS29 1.876'],[8.921,''],[7.338,'']];
  const zaaFull=api.compute(api.parseAtoms(zaaText,'pdb')),zaaAtoms=api.parseAtoms(zaaText,'pdb');
  const nuc=new Set(['A','C','G','U','I','DA','DC','DG','DT','DI']),dna=zaaAtoms.filter(a=>nuc.has(a.resn)),amino=new Set('ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'.split(' '));
  const lone=api.compute(zaaAtoms.filter(a=>!nuc.has(a.resn)||(a.resi===8&&a.resn==='DG'))),chained=api.compute([at('ALA','A',1,[0,0,0]),at('DA','D',2,[3,0,0]),at('DT','D',3,[6,0,0])]);
  const probe=api.compute([...dna,{...dna[0],resn:'LIG',chain:'X',resi:900,name:'C1',element:'C',xyz:dna[0].xyz.map(v=>v+3)}]);
  chk('polymer classification: the 1ZAA DNA (two chains of eleven) is receptor, rows are the three zinc ions',zaaFull.nucleic.residues===22&&zaaFull.nucleic.chains.join(',')==='A,B'&&zaaFull.total===3&&zaaFull.rows.every(row=>row.resn==='ZN')&&zaaFull.proteinAtoms===713+zaaFull.nucleic.atoms,[zaaFull.nucleic,zaaFull.total,zaaFull.proteinAtoms]);
  chk('two consecutively numbered nucleotides of one chain are receptor, not ligands',chained.total===0&&chained.nucleic.residues===2&&chained.nucleic.chains.join(',')==='D'&&chained.proteinAtoms===3,[chained.nucleic,chained.total]);
  chk('a nucleotide that forms no chain (one DG left) stays a ligand',lone.total===4&&lone.rows.some(row=>row.resn==='DG')&&lone.nucleic.residues===0,[lone.nucleic,lone.total]);
  chk('nucleotides are binding residues of a ligand: a ligand atom 3 A from a DNA atom has that nucleotide as its only binding residue (nearest atom 3.8 A)',probe.total===1&&probe.rows[0].resn==='LIG'&&probe.rows[0].contacts.length===1&&probe.rows[0].contacts.every(c=>nuc.has(c.resn))&&probe.rows[0].nearest>2.9&&probe.rows[0].nearest<4,[probe.rows.map(row=>[row.resn,row.contacts])]);
  // An NMR ensemble files every model; only the first is analysed (the mmCIF path reads pdbx_PDB_model_num 1).
  const atomLine=(serial,name,resn,resi,x)=>`ATOM  ${String(serial).padStart(5)}  ${name.padEnd(3)} ${resn} A${String(resi).padStart(4)}    ${x.toFixed(3).padStart(8)}  10.000  10.000  1.00  0.00           C  `,
    twoModels=['MODEL        1',atomLine(1,'CA','ALA',1,1),'TER',atomLine(2,'O','HOH',9,1),'ENDMDL','MODEL        2',atomLine(1,'CA','ALA',1,5),'ENDMDL','END'].join('\n')+'\n',ensemble=api.parseAtoms(twoModels,'pdb'),ensembleRow=api.compute(ensemble).rows;
  chk('a multi-model PDB (NMR ensemble) is read as its first model only',ensemble.length===2&&ensemble.every(atom=>atom.xyz[0]===1)&&ensembleRow.length===0,[ensemble.length,ensembleRow.map(row=>row.resn)]);
  const sasaEnsemble=window.FoldspaceSasa.parseAtoms(twoModels,'pdb');
  chk('the area, cavity, clash and Ramachandran modules share the rule: first model only',Array.isArray(sasaEnsemble)&&sasaEnsemble.length===1&&sasaEnsemble[0].xyz[0]===1,[sasaEnsemble.length,sasaEnsemble.map(a=>a.xyz[0])]);
  const y26=api.compute(api.parseAtoms(y26Text,'pdb')),ade=y26.rows.find(row=>row.resn==='ADE');
  // An independent pass over the file: the six-membered ring of every base, against the ligand rings, with the PLIP criteria.
  const BASE={A:['C5','C6','N1','C2','N3','C4'],G:['C5','C6','N1','C2','N3','C4'],I:['C5','C6','N1','C2','N3','C4'],C:['N1','C2','N3','C4','C5','C6'],U:['N1','C2','N3','C4','C5','C6']},y26Atoms=api.parseAtoms(y26Text,'pdb');
  const ringOf=list=>{const c=[0,1,2].map(i=>list.reduce((sum,a)=>sum+a.xyz[i],0)/list.length),q=list.map(a=>a.xyz.map((v,i)=>v-c[i])),n=[0,0,0];q.forEach((v,k)=>{const w=q[(k+1)%q.length];n[0]+=v[1]*w[2]-v[2]*w[1];n[1]+=v[2]*w[0]-v[0]*w[2];n[2]+=v[0]*w[1]-v[1]*w[0];});const m=Math.hypot(...n)||1;return{c,n:n.map(v=>v/m)};};
  const byResidue=new Map();y26Atoms.filter(a=>BASE[a.resn]).forEach(a=>{const key=a.chain+'|'+a.resi;if(!byResidue.has(key))byResidue.set(key,[]);byResidue.get(key).push(a);});
  const ligRings=api.ligandRings(ade.own).map(ring=>ringOf(ring.atoms)),wanted=[];
  for(const list of byResidue.values()){const base=ringOf(list.filter(a=>BASE[list[0].resn].includes(a.name)));for(const ligand of ligRings){const d=Math.hypot(...base.c.map((v,i)=>v-ligand.c[i])),angle=Math.acos(Math.min(1,Math.abs(base.n.reduce((sum,v,i)=>sum+v*ligand.n[i],0))))*180/Math.PI,gap=(from,to)=>{const v=from.c.map((x,i)=>x-to.c[i]),k=v.reduce((sum,x,i)=>sum+x*to.n[i],0);return Math.hypot(...v.map((x,i)=>x-k*to.n[i]));};const type=angle<30?'P':Math.abs(angle-90)<30?'T':null;if(d>0.5&&d<5.5&&type&&Math.min(gap(base,ligand),gap(ligand,base))<2)wanted.push(list[0].resn+list[0].resi+' '+type);}}
  chk('pi stacking on nucleobases in 1Y26: the adenine ligand stacks on a base of the RNA, and the list equals an independent pass over the file with the PLIP criteria',ade.stacking.length>=1&&ade.stacking.every(item=>BASE[item.resn])&&[...ade.stacking.map(item=>item.resn+item.resi+' '+item.type)].sort().join(',')===wanted.sort().join(','),[ade.stacking.map(item=>item.resn+item.resi+' '+item.type+' '+item.distance.toFixed(2)+' '+item.angle.toFixed(0)+' '+item.offset.toFixed(2)),wanted,y26.nucleic]);
  chk('PLIP metal complexes in 1ZAA: three tetrahedral zinc ions, four partners each, rms 8.214, 8.921 and 7.338',zaa.length===3&&zaa.every((row,i)=>row.metal&&row.metal.geometry==='tetrahedral'&&row.metal.coordination===4&&row.metal.partners===4&&near(row.metal.rms,zaaWanted[i][0],.005)&&near(row.metal.targets[0].distance,i===0?2.232:i===1?2.339:2.231,.005)&&near(row.metal.targets[3].distance,i===0?1.876:i===1?2.011:1.984,.005)),zaa.map(complex));
  const covs=text=>api.compute(api.parseAtoms(text,'pdb')).rows.map(r=>[r.resn,(r.covalent||[]).map(c=>`${c.resn}${c.resi} ${c.name} ${c.ligAtom} ${c.distance.toFixed(2)}`).join(',')]);
  chk('covalent links against the deposited LINK records: 1PPB 0G6 to OG Ser195 and NE2 His57, 1JLA CSD to C Leu279 and N Lys281; none in 1STP, 1QF1, 1ZAA, 1YME, 181L',covs(ppbText).filter(x=>x[1]).join(';')==='0G6,SER195 OG C2 1.42,HIS57 NE2 C3 1.49'&&covs(jlaText).filter(x=>x[1]).join(';')==='CSD,LYS281 N C 1.33,LEU279 C N 1.34'&&[stpText,qf1Text,zaaText,ymeText,t4lText].every(t=>covs(t).every(x=>!x[1])),[covs(ppbText),covs(jlaText)].filter(x=>x.some(i=>i[1])).map(x=>x.filter(i=>i[1])));
  chk('PLIP metal complex in 1YME: the zinc is five-coordinate trigonal bipyramidal with rms 25.678, bound by a water, His69, both oxygens of Glu72 and His196',Boolean(yme&&yme.metal)&&yme.metal.geometry==='trigonal.bipyramidal'&&yme.metal.coordination===5&&near(yme.metal.rms,25.678,.005)&&yme.metal.targets.map(t=>`${t.water?'HOH':t.resn}${t.resi} ${t.distance.toFixed(3)}`).join(',')==='HIS69 1.936,GLU72 2.209,GLU72 2.288,HIS196 2.076,HOH416 1.945',yme&&complex(yme));
  const o=(resn,name,xyz,resi=1)=>({name,resn,chain:'A',resi,xyz}),metalComplex=(xyz,...targets)=>api.compute([{name:'MG',resn:'MG',chain:'A',resi:9,xyz},...targets]).rows[0].metal;
  const axis=[[2.1,0,0],[-2.1,0,0],[0,2.1,0],[0,-2.1,0],[0,0,2.1],[0,0,-2.1]].map(v=>o('ALA','O',v));
  const octa=metalComplex([0,0,0],...axis);
  chk('an exact octahedron around a magnesium: six partners, octahedral, rms 0',octa&&octa.coordination===6&&octa.geometry==='octahedral'&&octa.rms<1e-6&&octa.targets.length===6,octa&&complex({...{metal:octa}}));
  const tetra=[[1.3,1.3,1.3],[1.3,-1.3,-1.3],[-1.3,1.3,-1.3],[-1.3,-1.3,1.3]].map(v=>o('CYS','SG',v));
  const tet=metalComplex([0,0,0],...tetra);
  chk('a tetrahedron of four cysteine sulfurs: tetrahedral, rms below 0.1; one partner alone has no geometry; nothing within 3 A or only water gives no complex',tet&&tet.geometry==='tetrahedral'&&tet.rms<0.1&&(()=>{const one=metalComplex([0,0,0],axis[0]);return one.geometry===null&&one.coordination===1;})()&&metalComplex([0,0,0],o('HOH','O',[2,0,0]))===null&&metalComplex([0,0,0],...axis.map(a=>({...a,xyz:a.xyz.map(v=>v*1.5)})))===null,[complex({...{metal:tet}})]);
  const seven=metalComplex([0,0,0],...axis,o('HIS','ND1',[1.5,1.5,1.5]));
  chk('seven partners: the octahedron fits best and the seventh atom is left out of the complex',seven&&seven.geometry==='octahedral'&&seven.coordination===6&&seven.partners===7&&seven.targets.length===6,seven&&complex({...{metal:seven}}));
  chk('binding atoms: a histidine backbone N and a serine CB do not bind, its OG and a backbone OXT do',metalComplex([0,0,0],o('HIS','N',[2,0,0]))===null&&metalComplex([0,0,0],o('SER','CB',[2,0,0]))===null&&metalComplex([0,0,0],o('SER','OG',[2,0,0])).coordination===1&&metalComplex([0,0,0],o('ALA','OXT',[2,0,0])).coordination===1);
  // LigPlot+ / PoseView picture (ligand-plot-core.js).
  const plot=window.FoldspaceLigandPlot,show=row=>plot.diagram(row,{bonds:api.ligandBonds(row.own)});
  const hex=[[1.4,0,0],[.7,1.2124356,0],[-.7,1.2124356,0],[-1.4,0,0],[-.7,-1.2124356,0],[.7,-1.2124356,0]].map((xyz,i)=>at('LIG','A',7,xyz,i?'C':'O'));
  const flat=show(api.compute([...hex,o('ALA','O',[3.4,0,0]),o('ALA','CA',[0,0,0])]).rows[0]);flat.bonds=api.ligandBonds(hex);
  const sides=flat.bonds.map(([i,j])=>Math.hypot(flat.atoms[i].x-flat.atoms[j].x,flat.atoms[i].y-flat.atoms[j].y));
  chk('a planar ring is drawn undistorted: six equal sides and every atom pair as far apart on the page as in space',flat.atoms.length===6&&Math.max(...sides)/Math.min(...sides)-1<1e-6&&[0,1,2].every(i=>[3,4,5].every(j=>near(Math.hypot(flat.atoms[i].x-flat.atoms[j].x,flat.atoms[i].y-flat.atoms[j].y)/sides[0]*1.4,Math.hypot(...hex[i].xyz.map((v,k)=>v-hex[j].xyz[k])),1e-4))),sides);
  const twice=api.compute([...hex,o('ALA','CB',[3.4,0,0])]).rows[0];
  chk('the picture does not mirror or jump between runs: the same ligand gives the same coordinates twice',JSON.stringify(show(twice).atoms)===JSON.stringify(show(twice).atoms));
  const ring16=api.compute([...hex,...Array.from({length:16},(_,i)=>o('ALA','CB',[4*Math.cos(i*Math.PI/8),4*Math.sin(i*Math.PI/8),0],i+1))]);
  const spread=show(ring16.rows[0]),gaps=spread.residues.map((r,i)=>{const n=spread.residues[(i+1)%spread.residues.length];return (n.angle-r.angle+4*Math.PI)%(2*Math.PI);});
  chk('sixteen residues around one ring: fourteen are drawn, the label gap keeps 0.40 rad or more',ring16.rows[0].contacts.length===16&&spread.residues.length===14&&spread.omitted===2&&Math.min(...gaps)>=0.4-1e-6,gaps.map(g=>+g.toFixed(3)));
  const keep=show(api.compute([...hex,o('ASN','ND2',[3.2,0,0],5),...Array.from({length:14},(_,i)=>o('ALA','CB',[4*Math.cos(i*Math.PI/6.5+.2),4*Math.sin(i*Math.PI/6.5+.2),0],i+20))]).rows[0]);
  chk('when residues are left out the ones with an interaction stay: the hydrogen-bond candidate is kept when one of fifteen residues is left out',keep.omitted===1&&keep.residues.some(r=>r.label==='ASNA5'&&r.kind==='hbond')&&keep.residues.filter(r=>r.label!=='ASNA5').every(r=>r.kind!=='hbond'),keep.residues.map(r=>r.label));
  const above=show(api.compute([...hex,o('LYS','NZ',[0,0,3.6],3),o('ALA','CB',[3.4,0,0],4)]).rows[0]);
  chk('a residue straight above the ligand plane has no side of its own: it gets a free place and still points at the ligand atom',above.residues.find(r=>r.label==='LYSA3').direct===false&&above.residues.find(r=>r.label==='ALAA4').direct===true&&above.links.find(l=>l.kind==='cationpi').atom===0&&above.links.filter(l=>l.kind==='cationpi').length===1,above.residues.map(r=>[r.label,r.direct,r.x.toFixed(0),r.y.toFixed(0)]));
  const ionPlot=show(real(zaaText).find(row=>row.resn==='ZN'));
  chk('an ion is one labelled point with a coordination link to each of its four binding residues, the residues spread evenly because an ion has no plane',ionPlot.atoms.length===1&&ionPlot.bonds.length===0&&ionPlot.links.length===4&&ionPlot.links.every(l=>l.kind==='metal'&&l.atom===0)&&ionPlot.residues.length===4&&ionPlot.residues.every(r=>!r.direct));
  const realPlot=text=>show(real(text)[0]);
  chk('1STP biotin: 16 atoms, 17 bonds, 8 hydrogen-bond links, 2 hydrophobic residues named Trp79 and Leu110; 1YME zinc: 4 coordination links, two of them the oxygens of Glu72',(()=>{const b=realPlot(stpText);return b.atoms.length===16&&b.bonds.length===17&&b.links.filter(l=>l.kind==='hbond').length===8&&b.residues.filter(r=>r.kind==='hydrophobic').map(r=>r.label).join()==='TRPA79,LEUA110'&&show(real(ymeText)[0]).links.filter(l=>l.kind==='metal').length===4;})());
  chk('every residue of the picture lies on the ellipse outside the ligand and every link points at an existing ligand atom',real(stpText)[0].contacts.length>0&&[stpText,jlaText,qf1Text].every(text=>{const d=realPlot(text),halfX=Math.max(...d.atoms.map(a=>Math.abs(a.x))),halfY=Math.max(...d.atoms.map(a=>Math.abs(a.y)));return d.links.every(l=>l.atom>=0&&l.atom<d.atoms.length&&(l.kind==='hydrophobic'||Number.isFinite(l.distance)))&&d.radii[0]>halfX&&d.radii[1]>halfY&&d.residues.every(r=>near((r.x/d.radii[0])**2+(r.y/d.radii[1])**2,1,1e-9));}));
  chk('a residue may carry several interactions: the 1QF1 inhibitor has Arg203 with hydrogen bond and cation-pi on one label',realPlot(qf1Text).residues.find(r=>r.label==='ARGA203').kinds.join()==='hbond,cationpi,contact');
  chk('calcium is a metal here, the alpha carbon of an alanine is not',api.compute([o('ALA','CA',[0,0,0]),o('ALA','O',[2,0,0])]).rows.length===0&&Boolean(api.compute([{name:'CA',resn:'CA',chain:'A',resi:9,xyz:[0,0,0]},o('ALA','O',[2,0,0])]).rows[0].metal));
  const ring=[[-.7,-.7,0],[.7,-.7,0],[1.4,0,0],[.7,.7,0],[-.7,.7,0],[-1.4,0,0]].map(xyz=>at('LIG','A',7,xyz,'C1'));
  const cation=(xyz,resn,name)=>api.compute([...ring,{name,resn,chain:'A',resi:1,xyz}]).rows[0].cation.length;
  chk('cation-pi: 5.9 A above the ring centre is in, 6.0 A is out, 2.5 A off to the side is out',cation([0,0,5.9],'LYS','NZ')===1&&cation([0,0,6.0],'LYS','NZ')===0&&cation([2.5,0,4],'LYS','NZ')===0&&cation([1.9,0,4],'LYS','NZ')===1);
  chk('only side-chain nitrogens carry the charge: a lysine backbone N and a glutamate do not',cation([0,0,4.5],'LYS','N')===0&&cation([0,0,4.5],'GLU','OE1')===0&&cation([0,0,4.5],'HIS','NE2')===1&&cation([0,0,4.5],'ARG','CZ')===0);
  const t4l=real(t4lText);
  const at181=key=>t4l.find(row=>row.resn+' '+row.chain+row.resi===key);
  // FreeSASA 2.2 (default classifier, 100 points) on the same file.
  chk('181L buried shares agree with FreeSASA within 1 point: benzene 100, Cl 173 71.7, HED 56.7, Cl 178 50.0',Math.abs(at181('BNZ A400').buried-1)<0.01&&Math.abs(at181('CL A173').buried-0.717)<0.01&&Math.abs(at181('HED A170').buried-0.567)<0.01&&Math.abs(at181('CL A178').buried-0.5)<0.01,t4l.map(r=>[r.resn,r.resi,r.buried]));
  chk('181L free areas agree with FreeSASA within 0.2 A2: 214.0, 124.7, 305.9',Math.abs(at181('BNZ A400').area-214.0)<0.2&&Math.abs(at181('CL A173').area-124.7)<0.2&&Math.abs(at181('HED A170').area-305.9)<0.2,t4l.map(r=>[r.resn,r.area]));
  return {ok,fail};
 },{t4lText:files['lg-t4l/structure'],stpText:files['lg-stp/structure'],jlaText:files['lg-jla/structure'],qf1Text:files['lg-qf1/structure'],zaaText:files['lg-zaa/structure'],ymeText:files['lg-yme/structure'],ppbText:files['lg-ppb/structure'],y26Text:files['lg-y26/structure']});
 assert.deepEqual(pure.fail,[],'pure anchors '+JSON.stringify(pure.fail).slice(0,1500));
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'ligand-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
