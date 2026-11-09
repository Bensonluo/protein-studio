/* UI contract fixtures only: synthetic Cα coordinates with hand-derived
   Fnat / iRMSD / LRMSD / DockQ numbers test the reference-complex comparison
   (Basu & Wallner 2016, Cα-approximate); no protein prediction, real
   scientific results or production API mutation. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
// Reference geometry: receptor A residues 1-3 (non-collinear so the receptor
// superposition is well posed), ligand B residues 1-2. Native Cα≤5 Å contacts
// (A1,B1) (A2,B1) (A3,B1) (A2,B2) — all √17 Å; decoys (A1,B2) (A3,B2) at
// exactly 7 Å stay outside. Every residue is interface (≤10 Å), so iface=5.
const A=[[0,0,0],[4,0,0],[0,4,0]],B=[[2,2,3],[6,2,3]];
const shift=(p,d)=>p.map((v,i)=>v+d[i]);
const rigid=p=>[-p[1]+100,p[0]+200,p[2]+50]; // 90° about z + translate
const mkPdb=rows=>rows.map((r,i)=>{const ch=r[0],rn=r[1],c=r[2];
 return `ATOM  ${String(i+1).padStart(5)}  CA  ALA ${ch}${String(rn).padStart(4)}    ${c[0].toFixed(3).padStart(8)}${c[1].toFixed(3).padStart(8)}${c[2].toFixed(3).padStart(8)}  1.00 90.00           C  `;}).join('\n')+'\nEND\n';
const rowsOf=(a,b,bn)=>[...a.map((c,i)=>['A',i+1,c]),...b.map((c,i)=>['B',bn?bn+i:i+1,c])];
const pdbBase=mkPdb(rowsOf(A,B));
// M2 ligand +10 Å x: every model cross-chain distance ≥ √77 > 5 → Fnat 0,
// receptor identical so LRMSD is exactly the 10 Å shift.
const pdbM2=mkPdb(rowsOf(A,B.map(p=>shift(p,[10,0,0]))));
// M3 whole complex rigidly rotated+translated: identical distances, Kabsch
// must recover the transform → all metrics equal to the identical case.
const pdbM3=mkPdb([...A.map((c,i)=>['A',i+1,rigid(c)]),...B.map((c,i)=>['B',i+1,rigid(c)])]);
// M4 ligand +1 Å x: contacts (A1,B1)(A2,B1)(A3,B1)(A2,B2) at √22/√14/√18/√22
// — exactly the native set → Fnat 1, LRMSD exactly 1.
const pdbM4=mkPdb(rowsOf(A,B.map(p=>shift(p,[1,0,0]))));
// M5 ligand +(2,2,0): only (A2,B1)(A3,B1) survive at exactly 5.000 Å
// (25 ≤ 25, integer-exact) → Fnat 2/4, LRMSD exactly √8.
const pdbM5=mkPdb(rowsOf(A,B.map(p=>shift(p,[2,2,0]))));
const pdbAonly=mkPdb(A.map((c,i)=>['A',i+1,c]));
const pdbR3=mkPdb([...A.map((c,i)=>['A',i+1,c]),['B',10,B[0]],['B',11,B[1]]]);
const pdbR5=mkPdb([...A.map((c,i)=>['A',i+1,c]),['B',1,[0,0,40]],['B',2,[4,0,40]]]);
const residues=[...A.map((_,i)=>({aa:'CDE'[i],chain:'A',residueNumber:i+1})),...B.map((_,i)=>({aa:'GH'[i],chain:'B',residueNumber:i+1}))];
const mkJob=(id,name)=>({id,name,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDE'},{id:'B',sequence:'GH'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues}});
const jobs=[mkJob('dockq-m1','Model identical'),mkJob('dockq-m2','Model +10 Å'),mkJob('dockq-m3','Model rigid'),mkJob('dockq-m4','Model +1 Å'),mkJob('dockq-m5','Model +2+2'),mkJob('dockq-r','Reference native'),mkJob('dockq-r2','Ref no B'),mkJob('dockq-r3','Ref renumbered'),mkJob('dockq-r4','Ref 404'),mkJob('dockq-r5','Ref apart')];
const singleJob={id:'dockq-s',name:'Single chain',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDE'}],result:{structureUrl:'/api/jobs/dockq-s/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:A.map((_,i)=>({aa:'CDE'[i],chain:'A',residueNumber:i+1}))}};
const allJobs=[...jobs,singleJob];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const pdbOf={'dockq-m1':pdbBase,'dockq-m2':pdbM2,'dockq-m3':pdbM3,'dockq-m4':pdbM4,'dockq-m5':pdbM5,'dockq-r':pdbBase,'dockq-r2':pdbAonly,'dockq-r3':pdbR3,'dockq-r4':pdbBase,'dockq-r5':pdbR5,'dockq-s':pdbAonly};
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
async function mountLive(page,job){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},job);await page.waitForSelector('#dockq-run');}
async function runCompare(page,jobId,refId){
 await page.selectOption('#dockq-ref',refId);
 await page.click('#dockq-run');
 await page.waitForFunction(id=>state.dockqResult&&state.dockqResult.jobId===id,jobId);
 return page.evaluate(()=>state.dockqResult);
}
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname.endsWith('/structure')){
   const id=url.pathname.split('/')[3];
   if(id==='dockq-r4')return route.fulfill({status:404,body:''});
   return route.fulfill({contentType:'text/plain',body:pdbOf[id]||''});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===11);
 // 1. Card renders with the reference picker (other completed structure jobs
 // only), receptor/ligand selects defaulting to the longer chain as receptor.
 await mountLive(page,byId['dockq-m1']);
 assert.equal(await page.locator('#dockq-ref option:not([value=""])').count(),10); // every other job incl. single-chain refs
 assert.equal(await page.locator('#dockq-ref [value="dockq-m1"]').count(),0); // self excluded
 assert.equal(await page.locator('#dockq-receptor option').count(),2);
 assert.equal(await page.inputValue('#dockq-receptor'),'A'); // 3 residues > 2
 assert.equal(await page.inputValue('#dockq-ligand'),'B');
 checks.push('DockQ card renders for a completed multi-chain structure: reference picker lists every other completed structure job (self excluded), receptor defaults to the longer chain A, ligand B');
 // 2. Refusal: reference lacking chain B names the missing chain.
 await page.selectOption('#dockq-ref','dockq-r2');await page.click('#dockq-run');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('参考结构缺少链 B')));
 assert.equal(await page.evaluate(()=>state.dockqResult),null);
 checks.push('A reference without the ligand chain refuses naming the missing chain (参考结构缺少链 B), no result is stored');
 // 3. Refusal: same chains, disjoint residue numbering.
 await page.selectOption('#dockq-ref','dockq-r3');await page.click('#dockq-run');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('一一对齐')));
 assert.equal(await page.evaluate(()=>state.dockqResult),null);
 checks.push('A reference whose ligand residues carry disjoint numbering refuses alignment (链 ID+残基号) instead of guessing');
 // 4. Refusal: reference structure fetch 404.
 await page.selectOption('#dockq-ref','dockq-r4');await page.click('#dockq-run');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('结构文件读取失败')));
 checks.push('A reference whose structure request 404s refuses with the fetch-failure toast');
 // 5. Refusal: reference chains beyond contact distance (Fnat undefined).
 await page.selectOption('#dockq-ref','dockq-r5');await page.click('#dockq-run');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('无 Cα≤5 Å 接触')));
 checks.push('A reference with no Cα≤5 Å cross-chain contact refuses (Fnat undefined) rather than scoring a non-interface');
 // 6. Refusal: identical chain picked twice / no reference picked.
 let msg=await page.evaluate(()=>computeDockqComparison('dockq-r','A','A').then(()=>null,e=>e.message));
 assert.equal(msg,'请选择两条不同的链');
 msg=await page.evaluate(()=>computeDockqComparison(null,'A','B').then(()=>null,e=>e.message));
 assert.equal(msg,'请先选择参考任务');
 checks.push('computeDockqComparison refuses identical chain pair and a missing reference id up front');
 // 7. Identical structures: Fnat 1, both RMSDs 0, DockQ 1 → High.
 let r=await runCompare(page,'dockq-m1','dockq-r');
 assert.ok(Math.abs(r.fnat-1)<1e-9,'fnat');assert.ok(r.irmsd<1e-6,'irmsd');assert.ok(r.lrmsd<1e-6,'lrmsd');
 assert.ok(r.dockq>1-1e-9,'dockq');assert.equal(r.capri,'High');
 assert.equal(r.native,4);assert.equal(r.shared,4);assert.equal(r.iface,5);
 checks.push('Identical complexes score Fnat 4/4=1, iRMSD 0, LRMSD 0, DockQ 1 → High, with the hand-derived 4 native contacts and 5 interface residues');
 // 8. Ligand translated +10 Å: Fnat 0, LRMSD exactly 10, iRMSD in [3,5],
 // DockQ formula-consistent from its own reported components → Incorrect.
 await mountLive(page,byId['dockq-m2']);
 r=await runCompare(page,'dockq-m2','dockq-r');
 assert.equal(r.fnat,0);assert.ok(Math.abs(r.lrmsd-10)<1e-6,'lrmsd 10');
 assert.ok(r.irmsd>=3&&r.irmsd<=5,'irmsd bound');
 const expectDockQ=(0+Math.exp(-r.irmsd/1.5)+Math.exp(-r.lrmsd/3.5))/3;
 assert.ok(Math.abs(r.dockq-expectDockQ)<1e-9,'formula');
 assert.equal(r.capri,'Incorrect');assert.equal(r.model,0);
 checks.push('A ligand shifted +10 Å scores Fnat 0, LRMSD exactly 10 Å (receptor superposition recovers identity), iRMSD in [3,5], DockQ=(0+e^(-i/1.5)+e^(-10/3.5))/3 → Incorrect');
 // 9. Whole-complex rigid transform: all metrics unchanged (invariance).
 await mountLive(page,byId['dockq-m3']);
 r=await runCompare(page,'dockq-m3','dockq-r');
 assert.ok(Math.abs(r.fnat-1)<1e-9);assert.ok(r.irmsd<1e-6);assert.ok(r.lrmsd<1e-6);assert.ok(r.dockq>1-1e-9);
 checks.push('A globally rotated+translated complex scores identically (Fnat 1, iRMSD 0, LRMSD 0, DockQ 1) — rotation/translation invariance through the Kabsch fit');
 // 10. Ligand +1 Å: native contact set preserved → Fnat 1, LRMSD exactly 1.
 await mountLive(page,byId['dockq-m4']);
 r=await runCompare(page,'dockq-m4','dockq-r');
 assert.ok(Math.abs(r.fnat-1)<1e-9);assert.ok(Math.abs(r.lrmsd-1)<1e-6,'lrmsd 1');
 assert.ok(r.dockq>=0.75&&r.dockq<=0.92,'dockq band');
 assert.ok(r.capri==='High'||r.capri==='Medium');
 checks.push('A ligand shifted +1 Å keeps all 4 native contacts (Fnat 1), LRMSD exactly 1 Å, DockQ in [0.75,0.92] → High/Medium');
 // 11. Ligand +(2,2): exactly 2 of 4 native contacts survive at the 5 Å
 // boundary (25 ≤ 25 integer-exact) → Fnat 0.5, LRMSD exactly √8.
 await mountLive(page,byId['dockq-m5']);
 r=await runCompare(page,'dockq-m5','dockq-r');
 assert.ok(Math.abs(r.fnat-0.5)<1e-9,'fnat 0.5');assert.equal(r.shared,2);assert.equal(r.native,4);
 assert.ok(Math.abs(r.lrmsd-Math.sqrt(8))<1e-6,'lrmsd √8');
 checks.push('A ligand shifted +(2,2) Å keeps exactly the two boundary contacts (5.000 Å inclusive) → Fnat 2/4=0.5, LRMSD exactly √8');
 // 12. The readout is visible with all four metrics and the CAPRI class.
 const bodyText=await page.textContent('body');
 assert.ok(bodyText.includes('Fnat'),'Fnat shown');assert.ok(bodyText.includes('iRMSD'),'iRMSD shown');
 assert.ok(bodyText.includes('LRMSD'),'LRMSD shown');assert.ok(bodyText.includes('DockQ'),'DockQ shown');
 assert.ok(/Incorrect|Acceptable|Medium|High/.test(bodyText),'CAPRI class shown');
 checks.push('The result readout shows Fnat, iRMSD, LRMSD, DockQ and the CAPRI class in the panel');
 // 13. Single-chain structures render no card.
 await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},singleJob);
 await page.waitForTimeout(300);
 assert.equal(await page.locator('#dockq-card').count(),0);
 assert.equal(await page.locator('#dockq-run').count(),0);
 checks.push('A single-chain structure renders no DockQ comparison card');
 await page.screenshot({path:path.join(artifacts,'dockq-compare-browser-contract.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 const report={status:'passed',scope:'Browser API contract fixtures with synthetic Cα coordinates and hand-derived Fnat/iRMSD/LRMSD/DockQ anchors; reference-complex comparison contract only.',count:checks.length,checks,errors};await fsp.writeFile(path.join(artifacts,'dockq-compare-browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
