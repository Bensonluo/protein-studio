/* UI contract fixtures only: a real structure file and an ideal backbone
   test the solvent-accessibility card; no production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/sasa-core.js');
let server,browser;const checks=[],errors=[];
// Ideal ALA backbones: an alpha helix and an extended strand.
const rad=d=>d*Math.PI/180,sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const s=Math.hypot(...a);return a.map(c=>c/s)};
function place(a,b,c,bond,angle,torsion){
 const bc=unit(sub(c,b)),n=unit(cross(unit(sub(b,a)),bc)),m=cross(n,bc),t=rad(angle),f=rad(torsion);
 const d=bc.map((v,k)=>-bond*Math.cos(t)*v+bond*Math.sin(t)*(Math.cos(f)*m[k]+Math.sin(f)*n[k]));
 return c.map((v,k)=>v+d[k]);
}
function chain(ch,n,phi,psi,startAt=1){
 let N=[0,0,0],CA=[1.458,0,0],C=place([0,1,0],N,CA,1.525,111.2,0),CB=place([0,1,0],N,CA,1.52,110.5,110);const lines=[];let i=0;
 const emit=(resn,rn,atoms)=>Object.entries(atoms).forEach(([name,xyz])=>{i++;lines.push(`ATOM  ${String(i).padStart(5)}  ${name.padEnd(3)} ${resn.padEnd(3)} ${ch}${String(rn).padStart(4)}    ${xyz.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00 90.00           ${name[0]}  `);});
 for(let k=0;k<n;k++){
  const N2=place(N,CA,C,1.329,116.2,psi),CA2=place(CA,C,N2,1.458,121.7,180),O=place(CA2,N2,C,1.231,120.5,0),C2=place(C,N2,CA2,1.525,111.2,phi),CB2=place(C,N2,CA2,1.52,110.5,110);
  emit('ALA',startAt+k,{N,CA,C,O,CB});N=N2;CA=CA2;C=C2;CB=CB2;
 }
 return lines.join('\n')+'\n';
}
const twoChains=[chain('A',12,-57,-47),chain('B',12,-139,135,20)].join('');
const mkJob=id=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=['sa-a','sa-empty','sa-ubq'].map(mkJob),byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'sa-a/structure':twoChains,'sa-empty/structure':'END\n','sa-ubq/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8')};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('sasa-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#sasa-run');await settled(page);}
const highlighted=page=>page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort((a,b)=>+a.split(':')[1]-+b.split(':')[1]));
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===3);

 // 1. Idle card after the secondary-structure card.
 await mount(page,'sa-a');
 assert.equal(await page.locator('#sasa-card').count(),1);
 assert.equal(await page.locator('#sasa-matrix').count(),0);
 assert.match(await text(page.locator('#sasa-card h3')),/溶剂可及性/);
 const order=await page.evaluate(()=>['helix-card','sasa-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>order[0],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the secondary-structure card');

 // 2. Per chain: residues, mean relative accessibility, residues under the threshold.
 await run(page);
 const rows=page.locator('#sasa-matrix tbody tr[data-sasa]');
 const table=()=>rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
 assert.equal(await rows.count(),2);
 const [helixRow,strandRow]=await table();
 assert.deepEqual([helixRow[0],helixRow[1]],[ 'A','12']);
 assert.deepEqual([strandRow[0],strandRow[1]],['B','12']);
 assert.ok(+strandRow[2].replace('%','')>+helixRow[2].replace('%',''),`extended ${strandRow[2]} should exceed helix ${helixRow[2]}`);
 assert.match(await text(page.locator('#sasa-card [data-stat="total"] b')),/^\d[\d,]*$/);
 checks.push(`mean relative accessibility per chain: extended B ${strandRow[2]} above helical A ${helixRow[2]}`);

 // 3. Threshold is a dial; the row count follows it; the row click highlights exactly those residues.
 const setThreshold=async value=>{await page.evaluate(v=>{const s=document.getElementById('sasa-threshold');s.value=String(v);s.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.waitForFunction(v=>document.getElementById('sasa-threshold-value')?.textContent===v+'%',value,{timeout:8000});};
 assert.equal(await page.inputValue('#sasa-threshold'),'25');
 const count=async()=>+(await table())[0][3];
 const low=await count();
 await setThreshold(60);
 assert.ok(await count()>low,`60% gives ${await count()}, 25% gave ${low}`);
 await rows.first().click();
 await page.waitForFunction(()=>document.querySelector('#sasa-matrix tbody tr').getAttribute('aria-current')==='true',null,{timeout:8000});
 const sticks=await highlighted(page);
 assert.equal(sticks.length,await count());
 assert.ok(sticks.every(s=>s.startsWith('A:')));
 assert.equal(await page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).every(a=>a.style.cartoon)),true);
 await page.click('#sasa-clear');
 await page.waitForFunction(()=>!document.querySelector('#sasa-matrix tbody tr[aria-current]'),null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 checks.push('threshold slider moves the buried count; clicking a chain highlights exactly the residues under it, cartoon kept; clear removes');

 // 4. Empty file refuses.
 await mount(page,'sa-empty');await page.click('#sasa-run');await settled(page);
 assert.match(await text(page.locator('#sasa-error')),/没有可分析的/);
 checks.push('empty file refuses');

 // 5. Accessibility and layout.
 await mount(page,'sa-ubq');await run(page);
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#sasa-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#sasa-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth,labelled:Boolean(document.querySelector('label[for="sasa-threshold"]'))}));
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow&&a11y.labelled,JSON.stringify(a11y));
 await rows.first().click();
 await page.waitForFunction(()=>document.querySelector('#sasa-matrix tbody tr').getAttribute('aria-current')==='true',null,{timeout:8000});
 await page.locator('#sasa-card').screenshot({path:path.join(artifacts,'sasa-card.png')});
 checks.push('accessibility: th scopes, table label, labelled slider, no overflow');

 // 6. Pure anchors against biotite.structure.sasa (Fibonacci points, probe 1.4) and the Tien et al. 2013 maxima.
 const pure=await page.evaluate(({ubqText,crnText})=>{
  const api=window.FoldspaceSasa,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const calc=(t)=>api.compute(api.parseAtoms(t,'pdb'));
  const u=calc(ubqText),c=calc(crnText);
  chk('ubiquitin total SASA 4888 A^2 within 2% (biotite, same atoms and radii, 92 points)',Math.abs(u.total-4888)/4888<0.02,u.total);
  chk('crambin total SASA 2984 A^2 within 2% (biotite, same atoms and radii)',Math.abs(c.total-2984)/2984<0.02,c.total);
  chk('ubiquitin mean RSA 0.339 within 0.02 (biotite + Tien)',Math.abs(u.chains[0].mean-0.339)<0.02,u.chains[0].mean);
  chk('ubiquitin residues under 25%: 27 +-1 (biotite + Tien)',Math.abs(u.chains[0].residues.filter(r=>r.rsa<0.25).length-27)<=1,u.chains[0].residues.filter(r=>r.rsa<0.25).length);
  chk('crambin residues under 25%: 14 +-1',Math.abs(c.chains[0].residues.filter(r=>r.rsa<0.25).length-14)<=1);
  chk('water is left out',u.chains.length===1&&u.chains[0].residues.length===76);
  chk('every residue has a finite area',u.chains[0].residues.every(r=>Number.isFinite(r.sasa)&&r.sasa>=0));
  chk('method constants',api.PROBE_RADIUS===1.4&&api.POINTS===92&&api.MAX_ASA.ALA===129&&api.MAX_ASA.TRP===285);
  chk('empty input',api.compute([]).total===0);
  chk('alanine exceeds 100% is possible but never negative',u.chains[0].residues.every(r=>r.rsa>=0));
  return {ok,fail};
 },{ubqText:files['sa-ubq/structure'],crnText:fs.readFileSync(path.join(projectRoot,'fixtures/1CRN.pdb'),'utf8')});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'sasa-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
