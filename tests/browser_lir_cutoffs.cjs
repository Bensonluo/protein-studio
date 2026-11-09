/* UI contract fixtures only: a synthetic inline PAE matrix, synthetic Cα
   coordinates and hand-derived AFM-LIS numbers test the adjustable-cutoff
   recompute (LIVIA Cutoffs parity); no protein prediction, real scientific
   results or production API mutation. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
const jid='b'.repeat(32),base=`/api/jobs/${jid}`;
let browser,server;
// 7 residues: chain A 1-4 (idx 0-3), chain B 1-3 (idx 4-6). Directed PAE cells
// hand-set so every aggregate below is exact; Cα coordinates place B1 close to
// A1/A2, B3 close to A2/A3/A4, B2 far, with A1-B3 and A3-B1 at 9.10 Å —
// outside the 8 Å contact cutoff, inside 10 Å.
const pae=[
 [0,3,3,3,4,null,9],
 [3,0,3,3,16,20,8],
 [3,3,0,3,20,7,6],
 [3,3,3,0,20,20,11],
 [10,20,20,20,0,3,3],
 [20,20,null,20,3,0,3],
 [9,2,12,5,3,3,0]];
const coords=[[0,0,0],[3.8,0,0],[7.6,0,0],[11.4,0,0],[0,5,0],[20,5,0],[7.6,5,0]];
const residues=[{aa:'C',chain:'A',residueNumber:1},{aa:'D',chain:'A',residueNumber:2},{aa:'E',chain:'A',residueNumber:3},{aa:'F',chain:'A',residueNumber:4},{aa:'G',chain:'B',residueNumber:1},{aa:'H',chain:'B',residueNumber:2},{aa:'I',chain:'B',residueNumber:3}];
// Backend formula (parsers.py interface_contacts) hand-run at the default
// 12 Å / 8 Å cutoffs: direction A→B mean conf 0.375 over 6 cells (4 contact),
// B→A 0.4583̄ over 4 cells (3 contact) -> LIS 0.4167, cLIS 0.4618, iLIS
// 0.4387, LIA 10, cLIA 7, iLIA 8.4, iLISA 3.67; LIR A idx 0-3 / B idx 4-6;
// cLIR B {4,6} (B2 only ever seen through the distant non-contact cell).
const expectedRow={a:'A',b:'B',lis:0.4167,clis:0.4618,ilis:0.4387,lia:10,clia:7,ilia:8.4,ilisa:3.67,lir:[4,3],clir:[4,2],lirRanges:[[[0,3]],[[4,6]]],clirRanges:[[[0,3]],[[4,4],[6,6]]]};
const structPdb=coords.map((c,i)=>{const ch=i<4?'A':'B',rn=i<4?i+1:i-3;
 return `ATOM  ${String(i+1).padStart(5)}  CA  ALA ${ch}${String(rn).padStart(4)}    ${c[0].toFixed(3).padStart(8)}${c[1].toFixed(3).padStart(8)}${c[2].toFixed(3).padStart(8)}  1.00 90.00           C  `;}).join('\n')+'\nEND\n';
const result={pae,maxPae:20,structureUrl:base+'/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues,
 interfaceScores:[expectedRow],interfacePae:[{a:'A',b:'B',mean:8.3}]};
const cutoffJob={id:jid,name:'Cutoff fixture',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDEF'},{id:'B',sequence:'GHI'}],result};
// Job 2: residue B4 has no Cα in the served structure -> honest refusal.
const jid2='c'.repeat(32);
const badResidues=[...residues,{aa:'W',chain:'B',residueNumber:4}];
const badPae=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>i===j?0:(i===7||j===7?20:pae[i][j])));
const badJob={id:jid2,name:'Misaligned',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDEF'},{id:'B',sequence:'GHIW'}],result:{...result,structureUrl:`/api/jobs/${jid2}/structure`,residues:badResidues,pae:badPae}};
// Job 3: token-axis PAE artifact instead of an inline matrix -> controls hidden.
const jid3='d'.repeat(32);
const artifactJob={id:jid3,name:'Artifact',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDEF'},{id:'B',sequence:'GHI'}],result:{structureUrl:`/api/jobs/${jid3}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,interfaceScores:[expectedRow],paeUrl:`/api/jobs/${jid3}/pae`}};
let structFail=false;
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [cutoffJob,badJob,artifactJob];
 if(url.pathname===`/api/jobs/${jid}`)return cutoffJob;
 if(url.pathname===`/api/jobs/${jid2}`)return badJob;
 if(url.pathname===`/api/jobs/${jid3}`)return artifactJob;
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
async function mountLive(page,job){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},job);await page.waitForSelector('#lir-display-params');}
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname.endsWith('/structure')){if(structFail)return route.abort();return route.fulfill({contentType:'text/plain',body:structPdb});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===3);
 await mountLive(page,cutoffJob);
 // 1. Cutoff controls render under the LIR params with LIVIA defaults 12/8.
 assert.equal(await page.locator('#lir-pae-cutoff').count(),1);
 assert.equal(await page.locator('#lir-contact-cutoff').count(),1);
 assert.equal(await page.locator('#lir-pae-cutoff').inputValue(),'12');
 assert.equal(await page.locator('#lir-contact-cutoff').inputValue(),'8');
 assert.equal(await page.locator('#lir-cutoff-apply').count(),1);
 checks.push('Cutoff controls render in the LIR params block with LIVIA defaults (PAE 12 Å, contact Cα 8 Å) and a recompute button');
 // 2. Parity anchor: recompute at 12/8 reproduces the backend formula
 // exactly (every field, incl. rounding and range compression).
 let rows=await page.evaluate(()=>applyLirCutoffs(12,8));
 assert.deepEqual(rows,[expectedRow]);
 checks.push('applyLirCutoffs(12,8) reproduces the backend interface_contacts row field-for-field: directed conf 1−v/12, per-direction means averaged, contact-gated cLIS, iLIS/iLIA/iLISA geometric aggregates, LIR/cLIR runs');
 // 3. Wider contact cutoff (10 Å) admits A1-B3 / A3-B1 into the contact
 // sets: cLIS 0.4125, cLIA 9, iLIS 0.4146, iLIA 9.5, iLISA 3.93; the PAE
 // side (LIS 0.4167, LIA 10) is untouched.
 rows=await page.evaluate(()=>applyLirCutoffs(12,10));
 assert.equal(rows[0].lis,0.4167);assert.equal(rows[0].lia,10);
 assert.equal(rows[0].clis,0.4125);assert.equal(rows[0].clia,9);
 assert.equal(rows[0].ilis,0.4146);assert.equal(rows[0].ilia,9.5);assert.equal(rows[0].ilisa,3.93);
 assert.deepEqual(rows[0].lirRanges,expectedRow.lirRanges);
 checks.push('Contact cutoff 10 Å adds the 9.1 Å pairs to cLIS/cLIA only (LIS side unchanged), re-deriving every affected aggregate');
 // 4. Wider PAE cutoff (13 Å) admits the v=12 cell (strict < boundary at 12)
 // and rescales confidence to 1−v/13: LIA 11, cLIA 8, LIS 0.4192,
 // cLIS 0.4423, iLIS 0.4306, iLIA 9.4, iLISA 4.04.
 rows=await page.evaluate(()=>applyLirCutoffs(13,8));
 assert.equal(rows[0].lis,0.4192);assert.equal(rows[0].clis,0.4423);assert.equal(rows[0].ilis,0.4306);
 assert.equal(rows[0].lia,11);assert.equal(rows[0].clia,8);assert.equal(rows[0].ilia,9.4);assert.equal(rows[0].ilisa,4.04);
 checks.push('PAE cutoff 13 Å includes the v=12 boundary cell and re-scales conf to 1−v/13 (all seven aggregates re-derived)');
 // 5. UI flow at PAE 5 (strict <: the v=5 cell stays out) recomputes the
 // display sets: only A1↔B1 and B3→A2 remain, refinement (fill 10 / min 3)
 // drops chain A's 2-residue span and keeps B 1-3, so the exported script
 // colors B only.
 await page.fill('#lir-pae-cutoff','5');
 await page.click('#lir-cutoff-apply');
 await page.waitForSelector('#lir-cutoff-reset');
 const applied=await page.evaluate(()=>({active:state.lirCutoffActive,rows:state.lirCutoffRows}));
 assert.equal(applied.active,true);
 assert.deepEqual(applied.rows,[{a:'A',b:'B',lis:0.4,clis:0.4,ilis:0.4,lia:2,clia:2,ilia:2,ilisa:0.8,lir:[2,2],clir:[2,2],lirRanges:[[[0,1]],[[4,4],[6,6]]],clirRanges:[[[0,1]],[[4,4],[6,6]]]}]);
 const cxc=await page.evaluate(()=>buildCxcScript());
 assert.match(cxc,/color #1\/B:1-3 #/);
 assert.match(cxc,/color #1\/B:1,3 #/);
 assert.doesNotMatch(cxc,/\/A:\d/);
 checks.push('Apply at PAE 5 Å recomputes display sets through the real pipeline (fetch + Cα parse + recompute + refinement): chain A pruned, script colors B 1-3 light / 1,3 dark only');
 // 6. The interface chips carry the recomputed numbers labeled with the
 // active cutoffs, next to the stored 12/8 values.
 const bodyText=await page.textContent('body');
 assert.ok(bodyText.includes('重算（PAE<5 Å/Cα≤8 Å）：'),'readout label present');
 assert.ok(bodyText.includes('iLIS 0.40'),'recomputed iLIS shown');
 assert.ok(bodyText.includes('iLIS 0.44'),'stored backend iLIS still shown');
 checks.push('Interface chips show the recomputed metrics labeled with the chosen cutoffs alongside the stored 12/8 values');
 // 7. Reset restores the backend sets and removes the readout.
 await page.click('#lir-cutoff-reset');
 await page.waitForSelector('#lir-cutoff-apply');
 const afterReset=await page.evaluate(()=>({active:state.lirCutoffActive,rows:state.lirCutoffRows,cxc:buildCxcScript()}));
 assert.equal(afterReset.active,false);assert.equal(afterReset.rows,null);
 assert.match(afterReset.cxc,/color #1\/A:1-4 #/);
 assert.ok(!(await page.textContent('body')).includes('重算（PAE<'));
 checks.push('Reset restores the backend 12/8 display sets and clears the recomputed readout');
 // 8. Structure fetch failure refuses honestly: error toast, no override.
 structFail=true;
 await page.click('#lir-cutoff-apply');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('结构文件读取失败')));
 const failState=await page.evaluate(()=>({active:state.lirCutoffActive,cxc:buildCxcScript()}));
 assert.equal(failState.active,false);
 assert.match(failState.cxc,/color #1\/A:1-4 #/);
 structFail=false;
 checks.push('Structure fetch failure refuses with an error toast and keeps the backend display sets');
 // 9. Residues without a matching structure Cα refuse (no guessing).
 await mountLive(page,badJob);
 await page.click('#lir-cutoff-apply');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('一一对齐')));
 assert.equal(await page.evaluate(()=>state.lirCutoffActive),false);
 checks.push('A residue without a structure Cα refuses alignment instead of guessing coordinates');
 // 10. Token-axis PAE artifacts (no inline matrix) hide the controls.
 await mountLive(page,artifactJob);
 assert.equal(await page.locator('#lir-pae-cutoff').count(),0);
 assert.equal(await page.locator('#lir-cutoff-apply').count(),0);
 checks.push('Results whose PAE lives in a lazy artifact (no inline matrix) render no cutoff controls');
 await page.screenshot({path:path.join(artifacts,'lir-cutoffs-browser-contract.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 const report={status:'passed',scope:'Browser API contract fixtures with a synthetic PAE matrix and synthetic Cα coordinates; adjustable-cutoff recompute contract only.',count:checks.length,checks,errors};await fsp.writeFile(path.join(artifacts,'lir-cutoffs-browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
