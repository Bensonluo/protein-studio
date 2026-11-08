/* UI contract fixtures only: synthetic LIR/cLIR ranges test the exported
   ChimeraX/PyMOL script text; no protein prediction, real scientific results
   or production API mutation. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
const jid='b'.repeat(32),base=`/api/jobs/${jid}`;
let browser,server;
// 9 residues: chain A 1-5 (residue 5 non-LIR), chain B 1-3, chain C 1 (no LIR
// - dropped by the partial trim). 0-based lirRanges [[0,0],[2,3]] on A ->
// residues {1,3,4}; gap-10 display bridging folds in residue 2 -> /A:1-4.
// clir [[2,2]] -> residue 3. Chain B LIR spans 3 residues so it survives the
// default min-segment 3.
const dimer={pae:Array.from({length:9},(_,i)=>Array.from({length:9},(_,j)=>i===j?0:((i<5&&j<5)||(i>=5&&i<8&&j>=5&&j<8)?(i<5?2:8):20))),maxPae:20,
 structureUrl:base+'/structure',structureFormat:'pdb',provenance:{mode:'reference'},
 residues:[{aa:'C',chain:'A',residueNumber:1},{aa:'D',chain:'A',residueNumber:2},{aa:'E',chain:'A',residueNumber:3},{aa:'F',chain:'A',residueNumber:4},{aa:'K',chain:'A',residueNumber:5},{aa:'G',chain:'B',residueNumber:1},{aa:'H',chain:'B',residueNumber:2},{aa:'I',chain:'B',residueNumber:3},{aa:'W',chain:'C',residueNumber:1}],
 interfaceScores:[{a:'A',b:'B',lis:0.8,clis:0.5,ilis:0.63,lir:[3,3],clir:[1,1],
  lirRanges:[[[0,0],[2,3]],[[5,7]]],clirRanges:[[[2,2]],[[6,6]]]}]};
// The API serves this same completed job everywhere, so initialize()'s
// job-pick path and the 2.5s workspace poll converge on identical state
// instead of clobbering a mounted fixture with a queued stub.
const dimerJob={id:jid,name:'Dimertest pair',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CDEFK'},{id:'B',sequence:'GHI'},{id:'C',sequence:'W'}],result:dimer};
// Synthetic structure matching the residue fixture (A 1-5, B 1-3, C 1) so the
// partial trim assertions are exact; not a real structure.
const structPdb=Array.from({length:9},(_,i)=>{const ch=i<5?'A':(i<8?'B':'C'),rn=i<5?i+1:(i<8?i-4:1);
 return `ATOM  ${String(i+1).padStart(5)}  CA  ALA ${ch}${String(rn).padStart(4)}     ${(i*3.8).toFixed(3)}   0.000   0.000  1.00 90.00           C  `;}).join('\n')+'\nEND\n';
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [dimerJob];if(url.pathname===`/api/jobs/${jid}`)return dimerJob;
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
async function mount(page,value){const full={...dimerJob,...value,id:value.id||dimerJob.id,status:'completed',updatedAt:1};await page.evaluate(job=>{state.selectedId=job.id;state.modelIndex=0;state.job=job;state.view='studio';renderMain();},full);}
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100},acceptDownloads:true});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname.endsWith('/structure'))return route.fulfill({contentType:'text/plain',body:structPdb});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await mount(page,{});
 // Expected colors derive from the same helpers the 3D LIR mode uses.
 const shades=await page.evaluate(()=>({aLight:shadeHex(CHAIN_COLORS[0],0.4),aDark:shadeHex(CHAIN_COLORS[0],-0.3),bLight:shadeHex(CHAIN_COLORS[1],0.4),bDark:shadeHex(CHAIN_COLORS[1],-0.3)}));
 assert.equal(shades.aLight,'#c5e9dd');assert.equal(shades.aDark,'#6f998b');assert.equal(shades.bLight,'#d4e0b6');assert.equal(shades.bDark,'#808e5d');
 const cxc=await page.evaluate(()=>buildCxcScript());
 assert.ok(typeof cxc==='string','buildCxcScript returns a script');
 assert.match(cxc,/open Dimertest-pair\.pdb/);
 assert.match(cxc,/set bgColor white/);
 assert.match(cxc,/graphics silhouettes true/);
 assert.match(cxc,/lighting soft/);
 assert.match(cxc,/hide pseudobonds/);
 assert.match(cxc,/color #1 #B0B0B0/);
 assert.match(cxc,new RegExp(`color #1/A:1-4 ${shades.aLight}`.replace(/[#\[\]]/g,'\\$&')));
 assert.match(cxc,new RegExp(`color #1/B:1-3 ${shades.bLight}`.replace(/[#\[\]]/g,'\\$&')));
 assert.match(cxc,/hide atoms/);
 assert.match(cxc,/show cartoons/);
 assert.match(cxc,new RegExp(`color #1/A:3 ${shades.aDark}`.replace(/[#\[\]]/g,'\\$&')));
 assert.match(cxc,new RegExp(`color #1/B:2 ${shades.bDark}`.replace(/[#\[\]]/g,'\\$&')));
 assert.match(cxc,/view/);
 assert.match(cxc,/1-based structure numbering/);
 checks.push('buildCxcScript emits the LIVIA grayNonLir .cxc sequence (open file, white bg, silhouettes/soft light, gray #B0B0B0 base, chain-color LIR light specs, hide atoms/show cartoons, cLIR dark specs on top, view) with 1-based numbering notes');
 const pml=await page.evaluate(()=>buildPmlScript());
 assert.ok(typeof pml==='string','buildPmlScript returns a script');
 assert.match(pml,/reinitialize/);
 assert.match(pml,/load Dimertest-pair\.pdb/);
 assert.match(pml,/set_color lir_A, \[0\.773, 0\.914, 0\.867\]/);
 assert.match(pml,/set_color clir_A, \[0\.435, 0\.600, 0\.545\]/);
 assert.match(pml,/set_color lir_B, \[0\.831, 0\.878, 0\.714\]/);
 assert.match(pml,/set_color clir_B, \[0\.502, 0\.557, 0\.365\]/);
 assert.match(pml,/bg_color white/);
 assert.match(pml,/set cartoon_fancy_helices, 1/);
 assert.match(pml,/set antialias, 2/);
 assert.match(pml,/set ray_trace_mode, 1/);
 assert.match(pml,/hide everything, all/);
 assert.match(pml,/show cartoons, all/);
 assert.match(pml,/set_color nonlir_gray, \[0\.690, 0\.690, 0\.690\]/);
 assert.match(pml,/color nonlir_gray, all/);
 assert.match(pml,/color lir_A, chain A and resi 1-4/);
 assert.match(pml,/color lir_B, chain B and resi 1-3/);
 assert.match(pml,/color clir_A, chain A and resi 3/);
 assert.match(pml,/color clir_B, chain B and resi 2/);
 assert.match(pml,/orient/);
 assert.match(pml,/1-based structure numbering/);
 checks.push('buildPmlScript emits the LIVIA .pml sequence (reinitialize/load, set_color floats at /255, fancy helices/antialias/ray trace, gray all, LIR light then cLIR dark chain-resi selections, orient) with 1-based numbering notes');
 // Gap-fill display params flow into the exported specs: with minSeg=4 the
 // 2-residue chain-B LIR drops out while chain A (len 4) survives.
 const refined=await page.evaluate(()=>{state.lirMinSeg=4;try{return buildCxcScript();}finally{state.lirMinSeg=3;}});
 assert.match(refined,/color #1\/A:1-4/);assert.doesNotMatch(refined,/\/B:/);
 checks.push('LIR display refinement (fill gaps / min segment) applies to exported scripts - short segments drop with their cLIR, same as the 3D view');
 // Toolbar buttons exist and download the exact generated script text.
 assert.equal(await page.locator('#lir-cxc').count(),1);
 assert.equal(await page.locator('#lir-pml').count(),1);
 const cxcDownload=page.waitForEvent('download');await page.locator('#lir-cxc').click();
 const cxcFile=await cxcDownload;assert.equal(cxcFile.suggestedFilename(),'Dimertest-pair.cxc');
 assert.equal((await fsp.readFile(await cxcFile.path(),'utf8')),await page.evaluate(()=>buildCxcScript()));
 const pmlDownload=page.waitForEvent('download');await page.locator('#lir-pml').click();
 const pmlFile=await pmlDownload;assert.equal(pmlFile.suggestedFilename(),'Dimertest-pair.pml');
 assert.equal((await fsp.readFile(await pmlFile.path(),'utf8')),await page.evaluate(()=>buildPmlScript()));
 await cxcFile.delete().catch(()=>{});await pmlFile.delete().catch(()=>{});
 checks.push('Toolbar .cxc/.pml buttons download the exact generated script under the structure-matching filename');
 // LIVIA partial variant: keepMap trim (PDB fixed columns + mmCIF atom_site
 // loop), -lir filename, per-chain spec-show instead of show-all.
 const trims=await page.evaluate(()=>{
   const atomA2='ATOM      2  CA  ALA A   2       1.000   0.000   0.000  1.00 90.00           C  ';
   const atomB1='ATOM      3  CA  ALA B   1       2.000   0.000   0.000  1.00 90.00           C  ';
   const pdb=['REMARK fixture','ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  ',
     atomA2,atomB1,'TER   '+atomA2.slice(6),'TER   '+atomB1.slice(6),'END'].join('\n');
   const cif=['data_test','loop_','_atom_site.group_PDB','_atom_site.auth_asym_id','_atom_site.auth_seq_id',
     'ATOM A 1','ATOM A 2','ATOM B 1','#'].join('\n');
   const keep={A:new Set([1])};
   return {pdb:trimPdbText(pdb,keep).split('\n'),terA:'TER   '+atomA2.slice(6),cif:trimCifText(cif,keep).split('\n')};
 });
 assert.deepEqual(trims.pdb,['REMARK fixture','ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  ',trims.terA,'END']);
 assert.deepEqual(trims.cif,['data_test','loop_','_atom_site.group_PDB','_atom_site.auth_asym_id','_atom_site.auth_seq_id','ATOM A 1','#']);
 checks.push('trimPdbText/trimCifText keep only keepMap residues (chain col 22 / auth_asym_id+auth_seq_id), keep TER of kept chains, drop absent chains, preserve non-coordinate lines');
 const keepMap=await page.evaluate(()=>{const k=buildLirKeepMap();return k?{A:[...k.A].sort((a,b)=>a-b),B:[...k.B].sort((a,b)=>a-b),C:k.C||null}:null;});
 assert.deepEqual(keepMap,{A:[1,2,3,4],B:[1,2,3],C:null});
 checks.push('buildLirKeepMap carries the refined LIR sets per chain (bridged A 1-4, B 1-3; LIR-less chain C absent)');
 const pcxc=await page.evaluate(()=>buildCxcScript({partial:true}));
 assert.match(pcxc,/open Dimertest-pair-lir\.pdb/);
 assert.doesNotMatch(pcxc,/^show cartoons$/m);
 assert.match(pcxc,/show #1\/A:1-4 cartoons/);
 assert.match(pcxc,/show #1\/B:1-3 cartoons/);
 const ppml=await page.evaluate(()=>buildPmlScript({partial:true}));
 assert.match(ppml,/load Dimertest-pair-lir\.pdb/);
 assert.match(ppml,/show cartoons, chain A and resi 1-4/);
 assert.match(ppml,/show cartoons, chain B and resi 1-3/);
 checks.push('Partial scripts point at the -lir trimmed filename and spec-show only LIR ranges per chain (LIVIA partial variant)');
 await page.selectOption('#lir-export-mode','partial');
 await page.waitForSelector('#lir-struct');
 const structDownload=page.waitForEvent('download');await page.locator('#lir-struct').click();
 const structFile=await structDownload;assert.equal(structFile.suggestedFilename(),'Dimertest-pair-lir.pdb');
 const structText=await fsp.readFile(await structFile.path(),'utf8');
 const atomLines=structText.split('\n').filter(l=>l.startsWith('ATOM'));
 assert.equal(atomLines.length,7);
 assert.ok(atomLines.every(l=>l[21]!=='C'&&!(l[21]==='A'&&Number(l.substr(22,4))===5)));
 assert.match(structText,/END/);
 const partialCxcDownload=page.waitForEvent('download');await page.locator('#lir-cxc').click();
 const partialCxcFile=await partialCxcDownload;assert.equal(partialCxcFile.suggestedFilename(),'Dimertest-pair-lir.cxc');
 assert.match(await fsp.readFile(await partialCxcFile.path(),'utf8'),/open Dimertest-pair-lir\.pdb/);
 await structFile.delete().catch(()=>{});await partialCxcFile.delete().catch(()=>{});
 await page.selectOption('#lir-export-mode','full');
 await page.waitForSelector('#lir-struct',{state:'detached'});
 checks.push('Export-mode select switches full/partial: partial reveals the trimmed-structure download (7 ATOM lines - A1-4+B1-3, A5 and chain C dropped, END kept) and scripts download under -lir names; full hides the trim button again');
 // No LIR data -> no scripts, no buttons (honest degradation, no guessed ranges).
 await mount(page,{chains:[{id:'A',sequence:'CD'}],result:{pae:[[1,2],[3,4]],structureUrl:base+'/structure',provenance:{mode:'reference'},residues:[{aa:'C',chain:'A',residueNumber:1},{aa:'D',chain:'A',residueNumber:2}]}});
 assert.equal(await page.evaluate(()=>buildCxcScript()),null);
 assert.equal(await page.evaluate(()=>buildPmlScript()),null);
 assert.equal(await page.locator('#lir-cxc').count(),0);
 assert.equal(await page.locator('#lir-pml').count(),0);
 checks.push('Results without backend LIR ranges export no script and render no buttons - ranges are never guessed');
 await page.screenshot({path:path.join(artifacts,'viz-scripts-browser-contract.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 const report={status:'passed',scope:'Browser API contract fixtures with synthetic LIR/cLIR ranges; script text contract only, no real ChimeraX/PyMOL execution.',count:checks.length,checks,errors};await fsp.writeFile(path.join(artifacts,'viz-scripts-browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
