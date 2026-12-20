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
function chain(ch,n,phi,psi,startAt=1,resn='ALA'){
 let N=[0,0,0],CA=[1.458,0,0],C=place([0,1,0],N,CA,1.525,111.2,0),CB=place([0,1,0],N,CA,1.52,110.5,110);const lines=[];let i=0;
 const emit=(resn,rn,atoms)=>Object.entries(atoms).forEach(([name,xyz])=>{i++;lines.push(`ATOM  ${String(i).padStart(5)}  ${name.padEnd(3)} ${resn.padEnd(3)} ${ch}${String(rn).padStart(4)}    ${xyz.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00 90.00           ${name[0]}  `);});
 for(let k=0;k<n;k++){
  const N2=place(N,CA,C,1.329,116.2,psi),CA2=place(CA,C,N2,1.458,121.7,180),O=place(CA2,N2,C,1.231,120.5,0),C2=place(C,N2,CA2,1.525,111.2,phi),CB2=place(C,N2,CA2,1.52,110.5,110);
  emit(resn,startAt+k,{N,CA,C,O,CB});N=N2;CA=CA2;C=C2;CB=CB2;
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
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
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
 // Hydrophobic surface fraction (Amann et al. 2026, Protein Sci, DOI 10.1002/pro.70614: SASA of C,A,V,I,L,M,F,W,Y,P over total SASA).
 assert.equal(await text(page.locator('#sasa-card [data-stat="hydrophobic"] b')),'100%');
 assert.match(await page.locator('#sasa-matrix thead').textContent(),/疏水面积占比/);
 assert.deepEqual([helixRow[4],strandRow[4]],['100%','100%']);
 // PyMOL `get_sasa_relative` (modules/pymol/util.py): each residue is divided by its own area in an isolated
 // tripeptide (the residue plus its two sequence neighbours), measured with the same algorithm.
 assert.match(await page.locator('#sasa-matrix thead').textContent(),/三肽归一化/);
 assert.ok(helixRow[5].endsWith('%')&&strandRow[5].endsWith('%'),`${helixRow[5]} ${strandRow[5]}`);
 assert.ok(+strandRow[5].replace('%','')>+helixRow[5].replace('%',''));
 assert.match(await page.locator('#sasa-card .ib-note').first().textContent(),/C、A、V、I、L、M、F、W、Y、P/);
 assert.equal(await page.locator('#sasa-matrix th[scope="col"]').count(),7);
 assert.match(await page.locator('#sasa-matrix thead').textContent(),/侧链平均暴露/);
 assert.ok(helixRow[6].endsWith('%')&&strandRow[6].endsWith('%'),`${helixRow[6]} ${strandRow[6]}`);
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
 // The threshold slider is the page's one native range input; it wears the
 // workspace accent instead of the browser's default blue.
 const accent=await page.evaluate(()=>getComputedStyle(document.getElementById('sasa-threshold')).accentColor);
 assert.equal(accent,'rgb(36, 120, 106)',accent);
 checks.push('threshold slider uses the workspace accent color');

 // 7. Paint colors every residue by relative accessibility (PyMOL `spectrum ... blue_white_red` by residue):
 // buried blue, exposed red, the ends of the scale clamped. A row highlight and the paint are alternatives.
 const paint=page.locator('#sasa-paint');
 assert.equal(await paint.getAttribute('aria-pressed'),'false');
 await paint.click();
 await page.waitForFunction(()=>state.sasaPainted===76,null,{timeout:8000});
 const tones=async()=>page.evaluate(()=>Object.fromEntries([3,20,76].map(n=>[n,state.viewer.getModelList()[0].selectedAtoms({chain:'A',resi:String(n)})[0].style.cartoon.color])));
 await page.screenshot({path:path.join(artifacts,'sasa-paint.png')});
 let tone=await tones();
 assert.deepEqual([tone[3],tone[76]],['#0000ff','#ff0000'],JSON.stringify(tone));
 assert.ok(tone[20]>='#f0f0f0','half exposed is near white '+tone[20]);
 assert.equal(await paint.getAttribute('aria-pressed'),'true');
 assert.equal(await paint.textContent(),'恢复原着色');
 await rows.first().click();
 await page.waitForFunction(()=>state.sasaPainted===0&&document.querySelector('#sasa-matrix tbody tr').getAttribute('aria-current')==='true',null,{timeout:8000});
 assert.equal(await paint.getAttribute('aria-pressed'),'false');
 await paint.click();
 await page.waitForFunction(()=>state.sasaPainted===76,null,{timeout:8000});
 await paint.click();
 await page.waitForFunction(()=>state.sasaPainted===0,null,{timeout:8000});
 checks.push('paint: every residue colored blue (buried) to red (exposed) by relative accessibility; row highlight and paint are alternatives');

 // 8. Per-residue export, as PyMOL get_sasa_relative(outfile=...) lists every residue's relative area.
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('#sasa-export')]);
 assert.match(download.suggestedFilename(),/\.csv$/);
 const csv=fs.readFileSync(await download.path(),'utf8').replace(/^\ufeff/,'').split('\r\n');
 assert.deepEqual(csv[0].split(','),['chain','resi','resn','sasa_A2','relative_tien','relative_tripeptide','relative_sidechain','hydrophobic']);
 assert.equal(csv.length,76+2,'76 residues, header, trailing newline');
 const byResi=Object.fromEntries(csv.slice(1,77).map(line=>{const c=line.split(',');return [c[1],c];}));
 assert.deepEqual([byResi['5'][0],byResi['5'][2],byResi['5'][7]],[ 'A','VAL','1']);
 assert.equal(byResi['10'][6],'0.000'); // glycine 10 has no side-chain atoms
 assert.ok(+byResi['5'][4]>0&&+byResi['5'][4]<=1&&+byResi['5'][5]<=1,byResi['5'].join(','));
 assert.ok(+byResi['5'][6]>=0&&+byResi['5'][6]<=1,byResi['5'].join(','));
 assert.match(download.suggestedFilename(),/sa-ubq/);
 checks.push('export: per-residue CSV with area, both relative measures and the hydrophobic flag');
 // Malformed / crafted chain identifiers cannot inject spreadsheet formulas or break columns.
 assert.equal(await page.evaluate(()=>FoldspaceCSV.join([[1,2],['a,b','=SUM(A1)'],[0.5,'ok']])),'1,2\r\n"a,b","\'=SUM(A1)"\r\n0.5,ok');

 // 6. Pure anchors against biotite.structure.sasa (Fibonacci points, probe 1.4) and the Tien et al. 2013 maxima.
 const pure=await page.evaluate(({helixText,lysText,ubqText,crnText})=>{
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
  const lys=calc(lysText),mixed=calc(helixText+lysText);
  chk('poly-LYS has 0% hydrophobic surface',lys.hydrophobic===0&&lys.chains[0].hydrophobic===0,lys.hydrophobic);
  chk('hydrophobic area is the sum of the hydrophobic chains',Math.abs(mixed.hydrophobic-mixed.chains[0].hydrophobic)<1e-6&&Math.abs(mixed.chains[1].hydrophobic)<1e-6,mixed.hydrophobic);
  chk('tripeptide RSA is within 0-100% for every residue (isolated reference, same algorithm)',[u,c].flatMap(r=>r.chains[0].residues).every(r=>r.rsaTripeptide>=0&&r.rsaTripeptide<=1),[u,c].flatMap(r=>r.chains[0].residues).filter(r=>r.rsaTripeptide>1||r.rsaTripeptide<0).length);
  const iso=calc(helixText).chains[0].residues;
  chk('ubiquitin mean tripeptide RSA 0.409 +-0.02 (regression anchor)',Math.abs(u.chains[0].meanTripeptide-0.407)<0.02,u.chains[0].meanTripeptide);
  chk('crambin mean tripeptide RSA 0.446 +-0.02 (regression anchor)',Math.abs(c.chains[0].meanTripeptide-0.446)<0.02,c.chains[0].meanTripeptide);
  chk('tripeptide RSA exceeds the Tien RSA on average (real neighbours bury more than Gly-X-Gly)',u.chains[0].meanTripeptide>u.chains[0].mean&&c.chains[0].meanTripeptide>c.chains[0].mean);
  const ala=calc(helixText).chains[0].residues;
  chk('side-chain area is non-negative and at most the residue area',ala.every(r=>r.sasaSide>=0&&r.sasaSide<=r.sasa));
  const ubqAtoms=api.parseAtoms(ubqText,'pdb'),ubqAreas=api.atomAreas(ubqAtoms),bb=new Map();
  ubqAtoms.forEach((a,i)=>{if(['N','CA','C','O','OXT'].includes(a.name))bb.set(a.resi,(bb.get(a.resi)||0)+ubqAreas[i]);});
  chk('side-chain area = residue area - backbone atom area, recomputed from atomAreas for every ubiquitin residue',u.chains[0].residues.every(r=>Math.abs(r.sasaSide-(r.sasa-bb.get(r.resi)))<1e-9));
  chk('glycine has no side-chain atoms: 0',u.chains[0].residues.filter(r=>r.resn==='GLY').every(r=>r.sasaSide===0&&r.rsaSideTripeptide===0));
  chk('ubiquitin: every residue within 0-100% side-chain exposure, mean 0.392 +-0.02 (regression anchor)',u.chains[0].residues.every(r=>r.rsaSideTripeptide>=0&&r.rsaSideTripeptide<=1)&&Math.abs(u.chains[0].meanSideTripeptide-0.392)<0.02,u.chains[0].meanSideTripeptide);
  const one={ALA:'A',ARG:'R',ASN:'N',ASP:'D',CYS:'C',GLN:'Q',GLU:'E',GLY:'G',HIS:'H',ILE:'I',LEU:'L',LYS:'K',MET:'M',PHE:'F',PRO:'P',SER:'S',THR:'T',TRP:'W',TYR:'Y',VAL:'V'};
  const hp=u.chains[0].residues.filter(r=>'CAVILMFWYP'.includes(one[r.resn])).reduce((a,r)=>a+r.sasa,0);
  chk('ubiquitin hydrophobic fraction equals the sum of hydrophobic residues / total',Math.abs(u.hydrophobic-hp)<1e-6&&Math.abs(u.chains[0].hydrophobicFraction-hp/u.total)<1e-9,u.hydrophobic);
  chk('ubiquitin hydrophobic fraction 0.191 +-0.01 (regression anchor; Amann et al. report 0.20-0.34 for their constructs, no published ubiquitin value)',Math.abs(u.chains[0].hydrophobicFraction-0.191)<0.01,u.chains[0].hydrophobicFraction);
  chk('alanine exceeds 100% is possible but never negative',u.chains[0].residues.every(r=>r.rsa>=0));
  return {ok,fail};
 },{helixText:chain('A',12,-57,-47),lysText:chain('B',12,-139,135,20,'LYS'),ubqText:files['sa-ubq/structure'],crnText:fs.readFileSync(path.join(projectRoot,'fixtures/1CRN.pdb'),'utf8')});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'sasa-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
