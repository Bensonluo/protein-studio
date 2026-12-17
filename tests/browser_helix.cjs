/* UI contract fixtures only: ideal backbones built with Engh & Huber
   geometry and the real ubiquitin file test the secondary-structure card; no protein prediction, real scientific
   results or production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/helix-core.js');
let server,browser;const checks=[],errors=[];
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
const rad=d=>d*Math.PI/180,sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const s=Math.hypot(...a);return a.map(c=>c/s)};
function place(a,b,c,bond,angle,torsion){
 const bc=unit(sub(c,b)),n=unit(cross(unit(sub(b,a)),bc)),m=cross(n,bc),t=rad(angle),f=rad(torsion);
 const d=bc.map((v,k)=>-bond*Math.cos(t)*v+bond*Math.sin(t)*(Math.cos(f)*m[k]+Math.sin(f)*n[k]));
 return c.map((v,k)=>v+d[k]);
}
// Ideal ALA backbone for constant IUPAC phi / psi; the carbonyl O lies in the peptide plane.
function chain(ch,n,phi,psi,startAt=1){
 let N=[0,0,0],CA=[1.458,0,0],C=place([0,1,0],N,CA,1.525,111.2,0);const lines=[];let i=0;
 const emit=(resn,rn,atoms)=>Object.entries(atoms).forEach(([name,xyz])=>{i++;lines.push(`ATOM  ${pad(i,5)} ${(name.length<4?' ':'')+name.padEnd(3)} ${resn.padEnd(3)} ${ch}${pad(rn,4)}    ${xyz.map(fix).join('')}  1.00 90.00           ${name[0]}  `);});
 for(let k=0;k<n;k++){
  const N2=place(N,CA,C,1.329,116.2,psi),CA2=place(CA,C,N2,1.458,121.7,180),O=place(CA2,N2,C,1.231,120.5,0),C2=place(C,N2,CA2,1.525,111.2,phi);
  emit('ALA',startAt+k,{N,CA,C,O});N=N2;CA=CA2;C=C2;
 }
 return lines.join('\n')+'\n';
}
const twoChains=[chain('A',12,-57,-47),chain('B',6,-139,135)].join('');
const mixed=[chain('A',20,-57,-47,10),chain('B',16,-49,-26,3)].join('');
const mkJob=(id,ids)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:ids.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[mkJob('hx-a',['A','B']),mkJob('hx-mixed',['A','B']),mkJob('hx-none',['A']),mkJob('hx-empty',['A']),mkJob('hx-ubq',['A'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'hx-a/structure':twoChains,'hx-mixed/structure':mixed,'hx-none/structure':chain('A',9,-139,135),'hx-empty/structure':'END\n','hx-ubq/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8')};
const ubq=fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8');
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('helix-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#helix-run');await settled(page);}
const kept=page=>page.evaluate(()=>['3','5'].map(resi=>{const a=state.viewer.getModelList()[0].selectedAtoms({chain:'A',resi})[0];return Boolean(a.style.cartoon&&a.style.stick);}).join(','));
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort((a,b)=>+a.split(':')[1]-+b.split(':')[1]),count:state.helixLines}));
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===5);

 // 1. Idle card with the request button, after the ligands card.
 await mount(page,'hx-a');
 assert.equal(await page.locator('#helix-card').count(),1);
 assert.equal(await page.locator('#helix-matrix').count(),0);
 assert.match(await text(page.locator('#helix-card h3')),/二级结构/);
 const order=await page.evaluate(()=>['ligand-card','helix-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>order[0],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the ligands card');

 // 2. Segments with type, chain, range and length; extended chain yields no row.
 await run(page);
 const rows=page.locator('#helix-matrix tbody tr[data-helix]');
 const table=()=>rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
 assert.deepEqual(await table(),[['α-螺旋','A','3–9','7','—']]);
 assert.equal(await text(page.locator('#helix-card [data-stat="strand"] b')),'0');
 assert.equal(await text(page.locator('#helix-card [data-stat="alpha"] b')),'7');
 assert.equal(await text(page.locator('#helix-card [data-stat="310"] b')),'0');
 checks.push('ideal alpha helix listed as A 3-9 (7); a lone extended chain makes no strand');

 // 3. Row click highlights the segment residues in the viewer; clear removes them.
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows.first().click();
 await page.waitForFunction(()=>state.helixLines===7,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),{sticks:['A:3','A:4','A:5','A:6','A:7','A:8','A:9'],count:7});
 assert.equal(await kept(page),'true,true');
 assert.equal(await rows.first().getAttribute('aria-current'),'true');
 await page.click('#helix-clear');
 await page.waitForFunction(()=>state.helixLines===0,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 checks.push('row click adds sticks over the kept cartoon in the 3D viewer; clear button removes them');

 // 4. Two chains, two helix types, non-zero start numbering, keyboard toggle.
 await mount(page,'hx-mixed');await run(page);
 assert.deepEqual(await table(),[['α-螺旋','A','12–26','15','—'],['3₁₀-螺旋','B','5–16','12','—']]);
 assert.equal(await text(page.locator('#helix-card [data-stat="alpha"] b')),'15');
 assert.equal(await text(page.locator('#helix-card [data-stat="310"] b')),'12');
 await rows.nth(1).focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.helixLines===12,null,{timeout:8000});
 assert.equal(await rows.nth(1).getAttribute('aria-current'),'true');
 await page.keyboard.press(' ');
 await page.waitForFunction(()=>state.helixLines===0,null,{timeout:8000});
 checks.push('alpha and 3-10 segments on separate chains with true residue numbering; Enter and Space toggle');

 // 5. No helix, empty file, a real structure.
 await mount(page,'hx-none');await run(page);
 assert.match(await text(page.locator('#helix-card')),/没有检测到/);
 await mount(page,'hx-empty');await page.click('#helix-run');await settled(page);
 assert.match(await text(page.locator('#helix-error')),/没有可分析的/);
 checks.push('all-extended structure reports no segment; empty file refuses');

 // 5b. Real structure: strands from DSSP bridges, with their partner strands and direction.
 await mount(page,'hx-ubq');await run(page);
 assert.deepEqual(await table(),[
  ['β-折叠','A','2–7','6','A 12–16 反平行 · A 66–71 平行'],
  ['β-折叠','A','12–16','5','A 2–7 反平行'],
  ['α-螺旋','A','24–32','9','—'],
  ['β-折叠','A','41–45','5','A 66–71 反平行'],
  ['β-折叠','A','66–71','6','A 41–45 反平行 · A 2–7 平行']
 ]);
 assert.equal(await text(page.locator('#helix-card [data-stat="strand"] b')),'22');
 await rows.nth(0).click();
 await page.waitForFunction(()=>state.helixLines===6,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,['A:2','A:3','A:4','A:5','A:6','A:7']);
 assert.equal(await kept(page),'true,true');
 assert.doesNotMatch(await text(page.locator('#helix-card .ib-note')),/只识别螺旋/);
 // PyMOL util.cbss: cartoon colored by secondary-structure type; loops keep the base scheme.
 await page.click('#helix-paint');
 await page.waitForFunction(()=>state.helixPainted===31,null,{timeout:8000});
 const painted=await page.evaluate(()=>['12','10','25'].map(resi=>{const a=state.viewer.getModelList()[0].selectedAtoms({chain:'A',resi})[0];return resi+':'+(a.style.cartoon?.color??'base');}));
 assert.deepEqual(painted,['12:#f08c00','10:base','25:#e03131']);
 assert.equal(await text(page.locator('#helix-paint')),'恢复原着色');
 await page.click('#helix-paint');
 await page.waitForFunction(()=>state.helixPainted===0,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({chain:'A',resi:2})[0].style.cartoon?.color??'base'),'base');
 checks.push('paint toggle colors every listed segment by type in the viewer and restores the base scheme');
 checks.push('ubiquitin: four strands with partner strand and parallel/antiparallel direction; click highlights the strand');

 // 6. Accessibility and layout.
 await mount(page,'hx-mixed');
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#helix-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#helix-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push('accessibility: th scopes, table label, no overflow');
 await rows.nth(1).click();await page.waitForFunction(()=>state.helixLines===12,null,{timeout:8000});
 await page.locator('#helix-card').screenshot({path:path.join(artifacts,'helix-card.png')});

 // 7. Pure anchors on the core module.
 const pure=await page.evaluate(({ubqText,crnText})=>{
  const api=window.FoldspaceHelix,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const real=api.compute(api.parseBackbone(ubqText,'pdb'))[0];
  chk('ubiquitin: the 23-34 helix is found as 24-32',real.rows.length===5&&real.rows.some(row=>row.type==='alpha'&&row.from===24&&row.to===32),real.rows);
  // Independent reference: the SHEET records of the same file (1-7, 10-17, 40-45, 64-72); ends may differ by up to 2.
  const sheets=[[1,7],[10,17],[40,45],[64,72]];
  const strands=real.rows.filter(row=>row.type==='strand');
  chk('ubiquitin: one strand per SHEET record, ends within 2 residues',sheets.every(([a,b])=>strands.some(row=>Math.abs(row.from-a)<=2&&Math.abs(row.to-b)<=2)),strands);
  chk('every strand has at least 3 residues and a partner',strands.every(row=>row.length>=3&&row.partners.length>0));
  const crn=api.compute(api.parseBackbone(crnText,'pdb'))[0];
  // Crambin SHEET records: 1-4 and 32-35.
  chk('crambin: the 1-4 sheet is found as a strand',crn.rows.some(row=>row.type==='strand'&&Math.abs(row.from-1)<=2&&Math.abs(row.to-4)<=2),crn.rows);
  const short=api.parseBackbone('ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 90.00           N\n','pdb');
  chk('a residue without CA is dropped',short.length===0);
  chk('empty input gives no chains',api.compute([]).length===0);
  chk('cutoff follows Kabsch-Sander',api.ENERGY_CUTOFF===-0.5&&api.MIN_HELIX_LENGTH===3&&api.MIN_STRAND_LENGTH===3);
  chk('an empty file gives no chains',api.parseBackbone('END\n','pdb').length===0);
  return {ok,fail};
 },{ubqText:ubq,crnText:fs.readFileSync(path.join(projectRoot,'fixtures/1CRN.pdb'),'utf8')});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'helix-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
