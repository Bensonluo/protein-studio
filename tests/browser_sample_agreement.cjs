/* UI contract fixtures only: synthetic Cα coordinates with hand-derived RMSD /
   TM-score / RMSF anchors test the sample-agreement card; no protein
   prediction, real scientific results or production API mutation.
   Anchors: sample X_k keeps chain A (4 residues) and moves chain B (3 residues)
   by 4k Å along x. LS RMSD(X_a,X_b) = |a-b|*sqrt(1344/343) (the TMscore
   program prints 1.979 for k=1), TM-score = (4 + 3/(1+(4|a-b|/0.5)^2))/7
   (TMscore program prints 0.57802 for k=1: the search overlays chain A
   exactly), per-residue RMSF = 12/7*|k-k̄| on A and 16/7*|k-k̄| on B. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const X=k=>[[0,0,0],[4,0,0],[0,4,0],[0,0,4],[4+4*k,1,4],[7+4*k,1,-0.5],[1+4*k,1,-0.5]];
const rigid=p=>[-p[1]+100,p[0]+200,p[2]+50]; // proper rotation + translation
const CH=['A','A','A','A','B','B','B'],NUM=[1,2,3,4,1,2,3];
const V1=Math.sqrt(1344/343),U=12/7,W=16/7; // LS chain RMSD per unit k on A / B
const KERNEL=d=>1/(1+(d/0.5)**2),TM=k=>(4+3*KERNEL(4*k))/7;
const atom=(i,ch,rn,c)=>`ATOM  ${String(i+1).padStart(5)}  CA  ALA ${ch}${String(rn).padStart(4)}    ${c[0].toFixed(3).padStart(8)}${c[1].toFixed(3).padStart(8)}${c[2].toFixed(3).padStart(8)}  1.00 90.00           C  `;
const mkPdb=(pts,skip=[])=>pts.map((c,i)=>[i,c]).filter(([i])=>!skip.includes(i)).map(([i,c])=>atom(i,CH[i],NUM[i],c)).join('\n')+'\nEND\n';
const mkCif=pts=>'data_sa\nloop_\n_atom_site.label_atom_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n'+pts.map((c,i)=>`CA ${CH[i]} ${NUM[i]} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`).join('\n')+'\n';
const KS=[0,0.25,0.5,0.75,1.5,2.5,4.5]; // graded shifts of the main fixture job
const avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const sd=xs=>Math.sqrt(avg(xs.map(x=>(x-avg(xs))**2)));
const mkJob=(id,models,extra={})=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'},{id:'B',sequence:'BBB'}],result:{structureUrl:`/api/jobs/${id}/samples/0`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],rankedModels:models,...extra}});
const model=(i,extra={})=>({rank:i+1,structureUrl:`/api/jobs/${idOf()}/samples/${i}`,structureFormat:'pdb',...extra});
let current='';const idOf=()=>current;
const job=(id,count,extra)=>{current=id;return mkJob(id,Array.from({length:count},(_,i)=>model(i)),extra);};
const allJobs=[job('sa-a',7),job('sa-b',3),job('sa-c',2),job('sa-dup',2),job('sa-cif',2),job('sa-cap',23),job('sa-fallback',2,{rankedModels:[{rank:1},{rank:2,structureUrl:'/api/jobs/sa-fallback/samples/1',structureFormat:'pdb'}]})];
const singleJob={id:'sa-single',name:'sa-single',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:'/api/jobs/sa-single/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}};
allJobs.push(singleJob);
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const dup=mkPdb(X(1)).replace(atom(1,'A',2,[4,0,0]),atom(1,'A',2,[4,0,0])+'\n'+atom(8,'A',2,[9,9,9]));
const files={
 'sa-a/0':mkPdb(X(0)),'sa-a/1':mkPdb(X(0.25)),'sa-a/2':mkPdb(X(0.5)),'sa-a/3':mkPdb(X(0.75)),'sa-a/4':mkPdb(X(1.5)),'sa-a/5':mkPdb(X(2.5)),'sa-a/6':mkPdb(X(4.5)),
 'sa-b/0':mkPdb(X(2)),'sa-b/1':mkPdb(X(0)),'sa-b/2':mkPdb(X(0).map(rigid)),
 'sa-c/0':mkPdb(X(0)),'sa-c/1':mkPdb(X(1),[6]),
 'sa-dup/0':mkPdb(X(0)),'sa-dup/1':dup,
 'sa-cif/0':mkPdb(X(0)),'sa-cif/1':mkCif(X(1)),
 'sa-fallback/0':mkPdb(X(0)),'sa-fallback/1':mkPdb(X(1)),
};
for(let i=0;i<23;i++)files[`sa-cap/${i}`]=mkPdb(X(0));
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
async function run(page){await page.click('#sample-agreement-run');await page.waitForSelector('#sample-agreement-matrix',{timeout:20000});}
async function runExpectingError(page){await page.click('#sample-agreement-run');await page.waitForSelector('#sample-agreement-error',{timeout:20000});return text(page.locator('#sample-agreement-error'));}
async function cell(page,i,j){return text(page.locator(`#sample-agreement-matrix td[data-i="${i}"][data-j="${j}"]`));}
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','').replace('/samples/','/');
  if(files[key]!==undefined){fetched[key]=(fetched[key]||0)+1;return route.fulfill({contentType:'text/plain',body:files[key]});}
  if(url.pathname==='/api/jobs/sa-single/structure')return route.fulfill({contentType:'text/plain',body:mkPdb(X(0))});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===8);

 // 1. Card appears only for jobs with >= 2 ranked samples and starts idle.
 await mount(page,'sa-a');
 assert.equal(await page.locator('#sample-agreement-card').count(),1);
 assert.equal(await page.locator('#sample-agreement-matrix').count(),0);
 assert.match(await text(page.locator('#sample-agreement-card')),/RMSD \/ TM-score/);
 await mount(page,'sa-single');
 assert.equal(await page.locator('#sample-agreement-card').count(),0);
 checks.push('card shown only with >=2 ranked samples, idle until requested');

 // 2. Pairwise matrix, stats and chain means equal the closed-form anchors.
 await mount(page,'sa-a');await run(page);
 const pairs=[];for(let i=0;i<7;i++)for(let j=i+1;j<7;j++)pairs.push({i,j,rmsd:Math.abs(KS[i]-KS[j])*V1,tm:TM(Math.abs(KS[i]-KS[j]))});
 const exp={mean:avg(pairs.map(p=>p.rmsd)),max:Math.max(...pairs.map(p=>p.rmsd)),meanTm:avg(pairs.map(p=>p.tm)),minTm:Math.min(...pairs.map(p=>p.tm))};
 const stat=async key=>text(page.locator(`[data-stat="${key}"] b`));
 assert.equal(await stat('mean-rmsd'),exp.mean.toFixed(2));assert.equal(await stat('max-rmsd'),exp.max.toFixed(2));
 assert.equal(await stat('mean-tm'),exp.meanTm.toFixed(3));assert.equal(await stat('min-tm'),exp.minTm.toFixed(3));
 for(const p of pairs){assert.equal(await cell(page,p.i,p.j),p.rmsd.toFixed(2));assert.equal(await cell(page,p.j,p.i),p.rmsd.toFixed(2));}
 assert.equal(await page.locator('#sample-agreement-matrix td.sa-diag').count(),7);
 assert.equal(await page.locator('#sample-agreement-matrix td[data-i="0"][data-j="6"]').getAttribute('class').then(c=>c.includes('sa-t8')),true);
 const spread=avg(pairs.map(p=>Math.abs(KS[p.i]-KS[p.j]))); // mean pairwise chain shift, in units of k
 assert.equal(await text(page.locator('[data-chain="A"] [data-field="rmsd"]')),(spread*U).toFixed(2));
 assert.equal(await text(page.locator('[data-chain="B"] [data-field="rmsd"]')),(spread*W).toFixed(2));
 assert.equal(await text(page.locator('[data-chain="A"] [data-field="rmsf"]')),(U*sd(KS)).toFixed(2));
 assert.equal(await text(page.locator('[data-chain="B"] [data-field="rmsf"]')),(W*sd(KS)).toFixed(2));
 checks.push('matrix cells, stats and per-chain means match closed-form anchors');

 // 3. Roles follow the row-mean RMSD (min = medoid, strict max = outlier).
 assert.match(await text(page.locator('tr[data-sample="3"]')),/系综中心/);
 assert.match(await text(page.locator('tr[data-sample="6"]')),/偏离样本/);
 assert.doesNotMatch(await text(page.locator('tr[data-sample="0"]')),/系综中心|偏离样本/);
 assert.match(await page.locator('[data-pick="3"]').getAttribute('title'),/系综中心/);
 assert.match(await page.locator('[data-pick="6"]').getAttribute('title'),/偏离样本/);
 checks.push('medoid and outlier roles derived from row-mean RMSD');

 // 4. TM-score view shades by disagreement and keeps the same matrix geometry.
 await page.click('[data-view="tm"]');
 assert.equal(await page.locator('[data-view="tm"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-view="rmsd"]').getAttribute('aria-pressed'),'false');
 assert.equal(await cell(page,0,1),TM(0.25).toFixed(3));assert.equal(await cell(page,0,6),TM(4.5).toFixed(3));
 assert.equal(await cell(page,0,0),'—');
 assert.equal(await page.locator('#sample-agreement-matrix td[data-i="0"][data-j="6"]').getAttribute('class').then(c=>c.includes('sa-t8')),true,'low TM shades dark');
 await page.click('[data-view="rmsd"]');
 assert.equal(await cell(page,0,6),(4.5*V1).toFixed(2));
 assert.equal(await page.locator('.sample-agreement-table').getAttribute('open'),null,'toggling the view leaves the table twin closed state untouched');
 checks.push('RMSD / TM-score toggle swaps cell values and shading');

 // 5. Row header switches the viewer sample; result survives re-render.
 await page.click('[data-pick="2"]');
 assert.equal(await page.evaluate(()=>state.modelIndex),2);
 assert.equal(await page.locator('[data-pick="2"]').getAttribute('aria-current'),'true');
 assert.equal(await page.locator('#sample-agreement-matrix [aria-current]').count(),1);
 assert.equal(await cell(page,0,1),(0.25*V1).toFixed(2));
 checks.push('matrix row header switches the viewer model, cached result re-renders');

 // 6. RMSF chart: hover and keyboard expose per-residue values.
 await page.locator('#sample-agreement-rmsf').scrollIntoViewIfNeeded();
 const rmsf=await page.evaluate(()=>{const svg=document.querySelector('#sample-agreement-rmsf'),r=svg.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,x0:+svg.dataset.x0,x1:+svg.dataset.x1,n:+svg.dataset.n,vw:svg.viewBox.baseVal.width};});
 assert.equal(rmsf.n,7);
 const at=i=>rmsf.x0+(rmsf.x1-rmsf.x0)*i/(rmsf.n-1),y=rmsf.top+rmsf.height*0.5;
 const readout=async()=>text(page.locator('#sample-agreement-readout'));
 await page.mouse.move(rmsf.left+at(0)/rmsf.vw*rmsf.width,y);
 assert.match(await readout(),new RegExp(`${(U*sd(KS)).toFixed(2)} Å.*A1`));
 await page.mouse.move(rmsf.left+at(4)/rmsf.vw*rmsf.width,y);
 assert.match(await readout(),new RegExp(`${(W*sd(KS)).toFixed(2)} Å.*B1`));
 await page.mouse.move(rmsf.left+at(6)/rmsf.vw*rmsf.width,y);
 assert.match(await readout(),/B3/);
 await page.mouse.move(5,5);
 assert.doesNotMatch(await readout(),/B3/);
 await page.focus('#sample-agreement-rmsf');await page.keyboard.press('ArrowRight');
 assert.match(await readout(),/A2/);
 await page.keyboard.press('ArrowLeft');assert.match(await readout(),/A1/);
 await page.keyboard.press('End');assert.match(await readout(),/B3/);
 await page.keyboard.press('Home');assert.match(await readout(),/A1/);
 assert.equal(await page.locator('#sample-agreement-rmsf .sa-series').count(),2,'one line per chain');
 assert.equal(await page.locator('#sample-agreement-legend .sa-legend-item').count(),2,'legend names every chain');
 checks.push('RMSF crosshair readout works by pointer and keyboard');

 // 7. Table twin lists every pair and residue.
 await page.click('.sample-agreement-table summary');
 assert.equal(await page.locator('.sample-agreement-table tbody tr').count(),21+7);
 checks.push('table twin carries all pairs and residues');

 // 8. Overlay: every other sample is superposed on the displayed sample (Cα beads).
 assert.equal(await page.locator('#sample-agreement-overlay').getAttribute('aria-pressed'),'false');
 const overlay=refIndex=>page.evaluate(([refIndex,KS,V1,U])=>{const [ref,...others]=state.viewer.getModelList();const pts=model=>model.selectedAtoms({}).map(a=>[a.x,a.y,a.z]);
  const rms=(a,b,from,to)=>Math.sqrt(a.slice(from,to).reduce((sum,p,i)=>{const q=b[from+i];return sum+p.reduce((t,v,k)=>t+(v-q[k])**2,0);},0)/(to-from));
  const base=pts(ref);
  return {count:others.length,all:others.map(m=>rms(pts(m),base,0,7)),chainA:others.map(m=>rms(pts(m),base,0,4)),
   expectAll:KS.filter((_,i)=>i!==refIndex).map(k=>Math.abs(k-KS[refIndex])*V1),expectA:KS.filter((_,i)=>i!==refIndex).map(k=>Math.abs(k-KS[refIndex])*U),
   beads:others.every(m=>m.selectedAtoms({}).length===7&&m.selectedAtoms({}).every(a=>a.style?.sphere?.radius>0))};},[refIndex,KS,V1,U]);
 await page.click('#sample-agreement-overlay');
 await page.waitForFunction(()=>state.viewer?.getModelList?.().length===7&&state.sampleOverlay?.jobId==='sa-a',null,{timeout:15000});
 assert.equal(await page.locator('#sample-agreement-overlay').getAttribute('aria-pressed'),'true');
 let ov=await overlay(2); // sample 3 is displayed since step 5
 assert.equal(ov.count,6);
 assert.ok(ov.all.every((v,i)=>Math.abs(v-ov.expectAll[i])<0.02),`overlay RMSD to the displayed sample ${ov.all} vs ${ov.expectAll}`);
 assert.ok(ov.chainA.every((v,i)=>Math.abs(v-ov.expectA[i])<0.02),`chain A drift ${ov.chainA}`);
 assert.ok(ov.beads,'overlay samples are drawn as Cα beads');
 await page.locator('#molecule-viewer').scrollIntoViewIfNeeded();
 await page.screenshot({path:path.join(artifacts,'sample-agreement-overlay.png'),fullPage:false});
 await page.click('[data-pick="0"]'); // a new displayed sample becomes the overlay reference
 await page.waitForFunction(()=>state.viewer?.getModelList?.().length===7&&state.sampleOverlay?.ref===0,null,{timeout:15000});
 ov=await overlay(0);
 assert.ok(ov.all.every((v,i)=>Math.abs(v-ov.expectAll[i])<0.02),`sample 1-7 on sample 1: ${ov.all}`);
 assert.equal(await page.locator('#sample-agreement-overlay').getAttribute('aria-pressed'),'true','overlay survives switching the displayed sample');
 await page.locator('[data-style="cartoon"]').first().click(); // restyling keeps the beads
 await page.waitForFunction(()=>state.viewer.getModelList().slice(1).every(m=>m.selectedAtoms({}).every(a=>a.style?.sphere)),null,{timeout:8000});
 await page.click('#sample-agreement-overlay');
 await page.waitForFunction(()=>state.viewer?.getModelList?.().length===1&&!state.sampleOverlay,null,{timeout:15000});
 checks.push('overlay: other samples superposed on the displayed sample, restyle-safe, toggles off');

 // 8. Accessibility contract: scopes, labels, 4.5:1 cell text, ordered legend.
 const a11y=await page.evaluate(()=>{
  const lum=c=>{const [r,g,b]=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;});return 0.2126*r+0.7152*g+0.0722*b;};
  const table=document.querySelector('#sample-agreement-matrix tbody');
  const tr=document.createElement('tr');tr.innerHTML=Array.from({length:10},(_,k)=>`<td class="sample-agreement-cell sa-t${k}">1.23</td>`).join('');table.append(tr);
  const contrast=[...tr.children].map(td=>{const cs=getComputedStyle(td),a=lum(cs.color),b=lum(cs.backgroundColor);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);});
  tr.remove();
  const ramp=[...document.querySelectorAll('.sa-ramp i')].map(i=>lum(getComputedStyle(i).backgroundColor));
  const chart=document.querySelector('#sample-agreement-rmsf');
  return {contrast,ramp,scoped:[...document.querySelectorAll('#sample-agreement-matrix th')].every(th=>th.getAttribute('scope')),label:chart.getAttribute('aria-label'),titled:[...document.querySelectorAll('#sample-agreement-matrix td[data-i]')].every(td=>/RMSD/.test(td.getAttribute('title')||'')&&/TM/.test(td.getAttribute('title')||'')),labels:[...document.querySelectorAll('#sample-agreement-rmsf .sa-tick')].map(t=>t.textContent),overflow:document.documentElement.scrollWidth>window.innerWidth};
 });
 assert.equal(a11y.contrast.length,10);assert.ok(Math.min(...a11y.contrast)>=4.5,`cell text contrast ${Math.min(...a11y.contrast).toFixed(2)}`);
 assert.ok(a11y.ramp.every((v,i)=>!i||v<a11y.ramp[i-1]),'legend luminance strictly decreasing');
 assert.ok(a11y.scoped);assert.ok(a11y.label&&a11y.label.includes('RMSF'));assert.ok(a11y.titled);
 assert.deepEqual(a11y.labels,['0','2','4']);assert.equal(a11y.overflow,false,'card must not force horizontal page scroll');
 checks.push(`accessibility: 10-step ramp text contrast >= ${Math.min(...a11y.contrast).toFixed(2)}:1, th scopes, chart label, cell titles`);

 await page.screenshot({path:path.join(artifacts,'sample-agreement-browser-contract.png'),fullPage:true});
 await page.locator('#sample-agreement-card').screenshot({path:path.join(artifacts,'sample-agreement-card.png')});

 // 9. Rank-1 outlier job: roles are data-driven, RMSF anchors of set [X2,X0,rigid].
 await mount(page,'sa-b');await run(page);
 assert.match(await text(page.locator('tr[data-sample="0"]')),/偏离样本/);
 assert.match(await text(page.locator('tr[data-sample="1"]')),/系综中心/);
 assert.doesNotMatch(await text(page.locator('tr[data-sample="2"]')),/系综中心|偏离样本/,'tie resolves to the lowest index');
 assert.equal(await cell(page,1,2),'0.00');
 assert.equal(await text(page.locator('[data-chain="A"] [data-field="rmsf"]')),(U*Math.sqrt(8)/3).toFixed(2));
 assert.equal(await text(page.locator('[data-chain="B"] [data-field="rmsf"]')),(W*Math.sqrt(8)/3).toFixed(2));
 assert.equal(await text(page.locator('[data-chain="A"] [data-field="rmsd"]')),(4*U/3).toFixed(2));
 checks.push('rank-1 sample flagged as outlier, set-B RMSF and chain RMSD anchors hold');

 // 10. Results are cached per job; switching jobs never refetches.
 const before={...fetched};
 await mount(page,'sa-a');
 assert.equal(await page.locator('#sample-agreement-matrix').count(),1);
 await mount(page,'sa-b');
 // The 3D viewer itself reloads the displayed sample (…/0) on each mount (2 here); the card must not refetch anything else.
 for(const [key,count] of Object.entries(fetched)){const shown=/\/0$/.test(key)||/\/structure$/.test(key);assert.ok(count-(before[key]||0)<=(shown?2:0),`${key} refetched ${count-(before[key]||0)} times`);}
 assert.deepEqual(Object.keys(fetched).filter(k=>!(k in before)),[]);
 await mount(page,'sa-single');await mount(page,'sa-a');
 assert.equal(await page.locator('#sample-agreement-matrix').count(),1);
 assert.equal(await page.evaluate(()=>state.modelIndex),0,'viewer model index is per job');
 checks.push('per-job result cache: returning to a job restores its matrix without refetch');

 // 11. Honest refusals: residue sets must correspond one-to-one, Cα unique.
 await mount(page,'sa-c');
 assert.match(await runExpectingError(page),/一一对应/);
 assert.equal(await page.locator('#sample-agreement-matrix').count(),0);
 await mount(page,'sa-dup');
 assert.match(await runExpectingError(page),/Cα 不唯一/);
 checks.push('mismatched residue sets and duplicate Cα refuse with named reasons');

 // 12. mmCIF sample and a rank-1 model without its own artifact URL.
 await mount(page,'sa-cif');await run(page);
 assert.equal(await cell(page,0,1),V1.toFixed(2));
 await mount(page,'sa-fallback');await run(page);
 assert.equal(await cell(page,0,1),V1.toFixed(2));
 checks.push('mmCIF samples parse; rank-1 falls back to the job structure');

 // 13. Sample cap: first 20 samples only, stated in the card.
 await mount(page,'sa-cap');await run(page);
 assert.equal(await page.locator('#sample-agreement-matrix tbody tr').count(),20);
 assert.match(await text(page.locator('#sample-agreement-card')),/前 20 个/);
 assert.equal(await cell(page,0,19),'0.00');
 assert.equal(fetched['sa-cap/20'],undefined,'samples beyond the cap are never fetched');
 checks.push('more than 20 samples are capped at the first 20 with an explicit note');

 // 14. Pure compute anchors: LS pairs, TM search, roles, d0 rule, invariance, refusals.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceSampleAgreement,ok=[],fail=[];
  const near=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const X=k=>[[0,0,0],[4,0,0],[0,4,0],[0,0,4],[4+4*k,1,4],[7+4*k,1,-0.5],[1+4*k,1,-0.5]];
  const rigid=p=>[-p[1]+100,p[0]+200,p[2]+50];
  const pack=(...pts)=>pts.map((coords,k)=>({name:'s'+k,rank:k+1,coords,chains:['A','A','A','A','B','B','B']}));
  const K=d=>1/(1+(4*d/0.5)**2),TMf=d=>(4+3*K(d))/7,V1=Math.sqrt(1344/343),U=12/7,W=16/7,t1=TMf(1),t2=TMf(2);
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const A=api.compute(pack(X(0),X(0).map(rigid),X(1),X(2)));
  chk('A.medoid',A.medoid===0,A.medoid);chk('A.outlier',A.outlier===3);
  chk('A.roles',JSON.stringify(A.samples.map(s=>s.role))===JSON.stringify(['medoid','','','outlier']));
  const rowR=[V1,V1,V1,5*V1/3],rowT=[(1+t1+t2)/3,(1+t1+t2)/3,t1,(2*t2+t1)/3];
  chk('A.rowRmsd',A.samples.every((s,i)=>near(s.meanRmsd,rowR[i])),A.samples.map(s=>s.meanRmsd),rowR);
  chk('A.rowTm',A.samples.every((s,i)=>near(s.meanTm,rowT[i])),A.samples.map(s=>s.meanTm),rowT);
  chk('A.meanRmsd',near(A.meanRmsd,7*V1/6),A.meanRmsd);chk('A.meanTm',near(A.meanTm,(1+3*t1+2*t2)/6));
  chk('A.minTm',near(A.minTm,t2));chk('A.maxRmsd',near(A.maxRmsd,2*V1));
  chk('A.chainMeanRmsd',near(A.chainMeanRmsd.A,2)&&near(A.chainMeanRmsd.B,8/3),A.chainMeanRmsd);
  chk('A.chainMeanRmsf',near(A.chainMeanRmsf.A,U*Math.sqrt(11)/4)&&near(A.chainMeanRmsf.B,W*Math.sqrt(11)/4),A.chainMeanRmsf);
  const p02=A.pairs.find(p=>p.i===0&&p.j===2);
  chk('A.pair(0,2).chainRmsd',near(p02.chainRmsd.A,U)&&near(p02.chainRmsd.B,W),p02);
  chk('A.pair(0,1).tm',near(A.pairs.find(p=>p.i===0&&p.j===1).tm,1));
  chk('A.rmsf',A.rmsf.every((v,i)=>near(v,(i<4?U:W)*Math.sqrt(11)/4)),Array.from(A.rmsf));
  chk('A.d0',A.d0===0.5&&A.length===7&&A.count===4,A.d0,A.length,A.count);
  const B=api.compute(pack(X(2),X(0),X(0).map(rigid)));
  chk('B.medoid',B.medoid===1,B.medoid);chk('B.outlier',B.outlier===0);
  chk('B.chainMeanRmsf',near(B.chainMeanRmsf.A,U*Math.sqrt(8)/3)&&near(B.chainMeanRmsf.B,W*Math.sqrt(8)/3),B.chainMeanRmsf);
  chk('B.identicalPair',near(B.pairs.find(p=>p.i===1&&p.j===2).rmsd,0)&&near(B.pairs.find(p=>p.i===1&&p.j===2).tm,1));
  const two=api.compute(pack(X(0),X(1)));
  chk('K2.roles',two.medoid===null&&two.outlier===null&&two.samples.every(s=>s.role===''));
  chk('K2.chainMeanRmsf',near(two.chainMeanRmsf.A,U/2)&&near(two.chainMeanRmsf.B,W/2),two.chainMeanRmsf);
  chk('K2.stats',near(two.meanRmsd,V1)&&near(two.meanTm,t1)&&near(two.minTm,t1)&&near(two.maxRmsd,V1));
  const inv=api.compute(pack(X(0),X(1).map(rigid),X(2.5).map(rigid)));
  chk('invariance',near(inv.meanRmsd,mean([V1,2.5*V1,1.5*V1]))&&near(inv.meanTm,mean([t1,TMf(2.5),TMf(1.5)]))&&near(inv.maxRmsd,2.5*V1),inv.meanRmsd,inv.meanTm);
  chk('d0 rule',[10,21,22,100].every(n=>near(api.tmD0(n),n<=21?0.5:1.24*Math.cbrt(n-15)-1.8)),[10,21,22,100].map(n=>api.tmD0(n)));
  const msg=f=>{try{f();return null;}catch(e){return e.message;}};
  const small=[[0,0,0],[4,0,0]],dupKeys={keys:['A|1','A|1','A|2','A|3']};
  const refuse={
   empty:msg(()=>api.compute([])),
   one:msg(()=>api.compute(pack(X(0)))),
   nan:msg(()=>api.compute(pack(X(0),X(1).map(p=>p.slice()).map((p,i)=>i===2?[NaN,0,0]:p)))),
   count:msg(()=>api.compute([{coords:small},{coords:X(0)}])),
   keys:msg(()=>api.compute([{coords:X(0),keys:['A|1','A|2','A|3','A|4','B|1','B|2','B|9']},{coords:X(1),keys:['A|1','A|2','A|3','A|4','B|1','B|2','B|3']}])),
   short:msg(()=>api.compute([{coords:small},{coords:small}])),
   dup:msg(()=>api.compute([{coords:X(0),...dupKeys},{coords:X(1),...dupKeys}])),
   cap:msg(()=>api.compute(Array.from({length:21},()=>({coords:X(0)})))),
  };
  chk('refuse.empty',refuse.empty==='采样一致性至少需要 2 个采样',refuse.empty);
  chk('refuse.one',refuse.one==='采样一致性至少需要 2 个采样',refuse.one);
  chk('refuse.nan',refuse.nan==='结构 Cα 坐标无效',refuse.nan);
  chk('refuse.count',refuse.count==='采样间残基无法一一对应',refuse.count);
  chk('refuse.keys',refuse.keys==='采样间残基无法一一对应',refuse.keys);
  chk('refuse.short',refuse.short==='结构 Cα 少于 3 个，无法叠合',refuse.short);
  chk('refuse.dup',refuse.dup==='采样间残基无法一一对应',refuse.dup);
  chk('refuse.cap',refuse.cap==='采样一致性一次最多分析 20 个采样',refuse.cap);
  const baseKeys=['A|1','A|2','A|3','A|4','B|1','B|2','B|3'],order=[6,0,1,2,3,4,5]; // sample 2 lists the same residues in another order
  const reordered=api.compute([{coords:X(0),keys:baseKeys},{coords:X(1),keys:baseKeys},{coords:order.map(i=>X(0)[i]),keys:order.map(i=>baseKeys[i])}]);
  chk('reordered keys align by residue',near(reordered.maxRmsd,V1)&&near(reordered.minTm,t1),reordered.maxRmsd);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure compute anchors');
 checks.push(`pure compute: ${pure.ok.length} closed-form anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,fetched:Object.keys(fetched).length,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'sample-agreement-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
