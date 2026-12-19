/* UI contract fixtures only: hand-placed backbone atoms with a known
   conformation and real structure files test the backbone-conformation card;
   no production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/rama-core.js');
let server,browser;const checks=[],errors=[];
let serial=0;
const atom=(name,resn,resi,xyz)=>`ATOM  ${String(++serial).padStart(5)}  ${name.padEnd(3)} ${resn.padEnd(3)} A${String(resi).padStart(4)}    ${xyz.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00  0.00           ${name[0]}  \n`;
// Planar backbone with 120 degree bond angles: residue 2 has phi = 0 and
// psi = 0, a general-case outlier. Residues 1 and 3 lack a neighbour.
const zero=[atom('N','ALA',1,[-1.3,-2.25,0])+atom('CA','ALA',1,[-1.3,-0.75,0])+atom('C','ALA',1,[1.3,-0.75,0]),
 atom('N','ALA',2,[0,0,0])+atom('CA','ALA',2,[0,1.5,0])+atom('C','ALA',2,[1.3,2.25,0]),
 atom('N','ALA',3,[2.6,1.5,0])+atom('CA','ALA',3,[2.6,0,0])+atom('C','ALA',3,[3.9,-0.75,0])].join('');
const cispro=zero.replace(' ALA A   3',' PRO A   3'); // the same planar cis peptide, now before a proline
const mkJob=(id,format='pdb')=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:format,provenance:{mode:'reference'},residues:[]}});
const helixTrace=Array.from({length:14},(_,k)=>{const a=k*100*Math.PI/180;return atom('CA','ALA',k+1,[2.3*Math.cos(a),2.3*Math.sin(a),1.5*k]);}).join('');
const allJobs=['rm-zero','rm-cispro','rm-ca','rm-trace','rm-ubq','rm-crn'].map(id=>mkJob(id)),byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'rm-zero/structure':zero,'rm-cispro/structure':cispro,'rm-trace/structure':helixTrace,'rm-ca/structure':atom('CA','ALA',1,[0,0,0])+atom('CA','ALA',2,[4,0,0])+atom('CA','ALA',3,[8,0,0]),
 'rm-ubq/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8'),'rm-crn/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1CRN.pdb'),'utf8')};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('rama-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#rama-run');await settled(page);}
// The CaBLAM section loads its reference grids on demand.
const cablamDone=page=>page.waitForFunction(()=>document.getElementById('rama-cablam')?.dataset.status==='done',null,{timeout:30000});
const highlighted=page=>page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort());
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===6);

 // 1. Idle card after the contact-map card.
 await mount(page,'rm-zero');
 assert.equal(await page.locator('#rama-card').count(),1);
 assert.equal(await page.locator('#rama-plot').count(),0);
 assert.match(await text(page.locator('#rama-card h3')),/主链构象/);
 const order=await page.evaluate(()=>['contact-card','rama-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the contact-map card');

 // 2. A residue with phi = psi = 0 is one outlier among one analysed residue.
 await run(page);
 const stat=async name=>text(page.locator(`#rama-card > .ib-stats [data-stat="${name}"] b`)); // the CaBLAM block has its own stats
 assert.deepEqual([await stat('favored'),await stat('allowed'),await stat('outlier')],['0','0','1']);
 assert.equal(await page.locator('#rama-plot').count(),1);
 assert.equal(await page.locator('#rama-plot [data-class="outlier"]').count(),1);
 assert.match(await text(page.locator('#rama-card')),/MolProbity/);
 assert.match(await text(page.locator('#rama-outliers')),/A 2/);
 await page.locator('#rama-card').screenshot({path:path.join(artifacts,'rama-card.png')});
 checks.push('planar backbone with phi = psi = 0: one analysed residue, counted as an outlier and listed');

 // 3. Clicking the point marks the residue in the viewer.
 await page.locator('#rama-plot').scrollIntoViewIfNeeded();
 const box=await page.locator('#rama-plot').boundingBox();
 // The view box adds a margin on the left and below: phi = psi = 0 is the plot centre.
 await page.mouse.click(box.x+(40+110)*box.width/268,box.y+110*box.height/246);
 await page.waitForFunction(()=>state.ramaMarked===1,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),['A:2']);
 await page.click('#rama-clear');
 await page.waitForFunction(()=>state.ramaMarked===0,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 checks.push('clicking the point highlights the residue; clear removes the highlight');

 // 4. Peptide bonds: the planar cis peptide is reported as a cis non-proline.
 const omegaStat=async kind=>{const row=page.locator(`#rama-omega tr[data-kind="${kind}"]`);return `${await row.getAttribute('data-count')} / ${await row.getAttribute('data-total')}`;};
 assert.deepEqual([await omegaStat('cispro'),await omegaStat('cisnonpro'),await omegaStat('twisted')],['0 / 0','1 / 2','0 / 2']);
 assert.match(await text(page.locator('#rama-omega')),/警示/);
 const row=page.locator('#rama-omega tbody tr[data-resi]').first();
 assert.match(await text(row),/ALA/);
 await row.click();
 await page.waitForFunction(()=>state.ramaMarked===1,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),['A:3']); // the peptide bond belongs to the residue after it
 await page.click('#rama-clear');
 await mount(page,'rm-cispro');await run(page);
 assert.deepEqual([await omegaStat('cispro'),await omegaStat('cisnonpro'),await omegaStat('twisted')],['1 / 1','0 / 1','0 / 2']);
 assert.doesNotMatch(await text(page.locator('#rama-omega')),/警示/);
 checks.push('peptide omega: cis non-proline counted and flagged, cis proline counted and not flagged, row click highlights');

 const caRead=async()=>page.evaluate(()=>({stats:['ca-outlier','ca-ok'].map(name=>document.querySelector(`#rama-cablam [data-stat="${name}"]`).textContent),level:document.getElementById('rama-ca').dataset.level}));
 // 5. A C-alpha-only trace is scored by C-alpha geometry alone (MolProbity's
 // check for models that lack Ramachandran analysis); real structures are mostly favored.
 await mount(page,'rm-trace');await page.click('#rama-run');await cablamDone(page);
 assert.equal(await page.locator('#rama-error').count(),0);
 assert.equal(await page.locator('#rama-ca').getAttribute('data-level'),'ok');
 assert.deepEqual((await caRead()).stats.map(v=>v.match(/\d+/)[0]),['0','10']);
 assert.match(await text(page.locator('#rama-card .panel-heading')),/Cα 几何/);
 assert.equal(await page.locator('#rama-card .rm-svg, #rama-omega, #rama-outliers').count(),0);
 assert.match(await text(page.locator('#rama-card > .ib-note').last()),/只有 Cα 原子/);
 assert.equal(await page.locator('#rama-cablam [data-stat="outlier"]').count(),0);
 assert.match(await text(page.locator('#rama-cablam h4')),/Cα 几何 ·/);
 const motifRow=type=>page.evaluate(type=>{const row=document.querySelector(`#rama-motif tr[data-type="${type}"]`);return row?[...row.cells].map(c=>c.textContent):null;},type);
 assert.deepEqual(await motifRow('alpha'),['α 螺旋','8','1','4–11']); // no DSSP comparison without carbonyl and amide atoms
 assert.equal(await page.locator('#rama-motif tr[data-type]').count(),3);
 assert.doesNotMatch(await text(page.locator('#rama-motif caption')),/DSSP/);
 assert.match(await text(page.locator('#rama-cablam')),/没有离群/);
 await page.locator('#rama-card').screenshot({path:path.join(artifacts,'rama-trace.png')});
 await mount(page,'rm-ca');await page.click('#rama-run');await cablamDone(page);
 assert.equal(await page.locator('#rama-error').count(),0);
 assert.match(await text(page.locator('#rama-cablam')),/不足/);
 await mount(page,'rm-crn');await run(page);
 assert.deepEqual([await stat('favored'),await stat('allowed'),await stat('outlier')],['43','1','0']);
 await mount(page,'rm-ubq');await run(page);
 assert.deepEqual([await stat('favored'),await stat('allowed'),await stat('outlier')],['74','0','0']);
 // 5b. CaBLAM: C-alpha virtual dihedrals against the carbonyl dihedral.
 const cabRead=async()=>page.evaluate(()=>['outlier','disfavored','favored'].map(name=>document.querySelector(`#rama-cablam [data-stat="${name}"]`).textContent));
 await cablamDone(page);
 const cabStat=await cabRead();
 assert.deepEqual(cabStat.map(v=>v.match(/\d+/)[0]),['0','0','72']);
 assert.equal(await page.locator('#rama-cablam').getAttribute('data-level'),'ok');
 assert.match(await text(page.locator('#rama-cablam')),/没有离群或不偏好的残基/);
 assert.deepEqual((await caRead()).stats.map(v=>v.match(/\d+/)[0]),['0','72']);
 assert.deepEqual((await motifRow('alpha')).slice(1,4),['13','3','24–33 · 39 · 57–58']);
 assert.deepEqual((await motifRow('alpha')).slice(4),['13 / 13','5']); // DSSP helix ends 23, 34, 59 and the 3-10 turn around 39 are not predicted
 assert.deepEqual((await motifRow('beta')).slice(1),['19','6','4–5 · 12–17 · 36 · 43 · 49–50 · 66–72','12 / 19','7']); // the strand contour also takes extended loops
 assert.deepEqual((await motifRow('threeten')).slice(1,4),['0','0','—']);
 assert.equal((await caRead()).level,'ok');
 await mount(page,'rm-crn');await cablamDone(page); // already analysed in step 5
 assert.deepEqual((await cabRead()).map(v=>v.match(/\d+/)[0]),['1','0','41']);
 const cabRow=page.locator('#rama-cablam tbody tr[data-resi]').first();
 assert.equal(await cabRow.getAttribute('data-class'),'outlier');
 assert.deepEqual((await caRead()).stats.map(v=>v.match(/\d+/)[0]),['1','41']);
 assert.equal(await page.locator('#rama-ca').getAttribute('data-level'),'warning'); // 1 of 42 = 2.4%, above 1%
 await cabRow.scrollIntoViewIfNeeded();await cabRow.click();
 await page.waitForFunction(()=>state.ramaMarked===1,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[`${await cabRow.getAttribute('data-chain')}:${await cabRow.getAttribute('data-resi')}`]);
 assert.match(await text(page.locator('#rama-picked')),/CaBLAM/);
 assert.doesNotMatch(await text(page.locator('#rama-picked')),/undefined|NaN/,'the picked-residue line names the CaBLAM class');
 await cabRow.click();
 await page.waitForFunction(()=>state.ramaMarked===0,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 await cabRow.click();
 await page.waitForFunction(()=>state.ramaMarked===1,null,{timeout:8000});
 await page.click('#rama-clear');
 await page.locator('#rama-motif').screenshot({path:path.join(artifacts,'cablam-motif.png')});
 await page.locator('#rama-cablam').screenshot({path:path.join(artifacts,'cablam-section.png')});
 await mount(page,'rm-zero');await cablamDone(page); // already analysed in step 2
 assert.match(await text(page.locator('#rama-cablam')),/不足/);
 assert.equal(await page.locator('#rama-cablam tbody tr').count(),0);
 checks.push('CaBLAM secondary structure: ubiquitin alpha 24-33, 39, 57-58 all agreeing with DSSP; C-alpha-only helix trace alpha 4-11; contours match cctbx');
 checks.push('CaBLAM: ubiquitin 0 outliers and 0 disfavored of 72; crambin Pro 19 is an outlier and its row highlights then clears; short chain reports too few residues');
 checks.push('a C-alpha-only helix trace is scored by C-alpha geometry alone (10 of 10 normal, no plots); a trace too short reports too few residues; crambin 43 favored, 1 allowed, 0 outliers; ubiquitin 74 favored');

 // 6. Accessibility and layout.
 const a11y=await page.evaluate(()=>({label:document.querySelector('#rama-plot').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth,legend:document.querySelectorAll('#rama-card .rm-legend span').length}));
 assert.ok(a11y.label&&!a11y.overflow&&a11y.legend===3,JSON.stringify(a11y));
 await page.locator('#rama-card').screenshot({path:path.join(artifacts,'rama-card.png')});
 checks.push('accessibility: labelled plots, legend with three classes, no overflow');

 // 6. Pure anchors against definitions recomputed independently.
 const pure=await page.evaluate(({ubqText,crnText,zeroText,cisproText})=>{
  const api=window.FoldspaceRama,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const calc=t=>api.compute(window.FoldspaceSasa.parseAtoms(t,'pdb'));
  // Independent dihedral (normals of the two planes).
  const sub=(a,b)=>a.map((v,k)=>v-b[k]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
  const dih=(a,b,c,d)=>{const n1=cross(sub(a,b),sub(c,b)),n2=cross(sub(c,b),sub(d,c)),u=sub(c,b).map(v=>v/Math.hypot(...sub(c,b)));return Math.atan2(dot(cross(n1,u),n2),-dot(n1,n2))*180/Math.PI;};
  const near=(x,y)=>Math.abs(x-y)<0.15||Math.abs(Math.abs(x-y)-360)<0.15;
  const result=calc(ubqText),runs=new Map();
  window.FoldspaceSasa.parseAtoms(ubqText,'pdb').filter(a=>['N','CA','C'].includes(a.name)).forEach(a=>{const k=a.resi+a.name;runs.set(k,a.xyz);});
  const [a,b,c,d]=[58,59,60,61].map(r=>runs.get(r+'CA'));
  chk('dihedral equals the plane-normal construction',near(api.dihedral(a,b,c,d),dih(a,b,c,d)),[api.dihedral(a,b,c,d),dih(a,b,c,d)]);
  chk('trans peptide is 180 and cis is 0',Math.abs(Math.abs(api.dihedral([0,1,0],[0,0,0],[1,0,0],[1,-1,0]))-180)<1e-6&&Math.abs(api.dihedral([0,1,0],[0,0,0],[1,0,0],[1,1,0]))<1e-6);
  // Every analysed residue, recomputed from its own atoms.
  const mismatches=result.residues.filter(r=>!near(r.phi,dih(runs.get((r.resi-1)+'C'),runs.get(r.resi+'N'),runs.get(r.resi+'CA'),runs.get(r.resi+'C')))||!near(r.psi,dih(runs.get(r.resi+'N'),runs.get(r.resi+'CA'),runs.get(r.resi+'C'),runs.get((r.resi+1)+'N'))));
  chk('ubiquitin phi and psi of all 74 residues equal the independent angles',result.residues.length===74&&mismatches.length===0,mismatches.slice(0,3));
  chk('ubiquitin alpha helix residues near (-60, -45)',result.residues.filter(r=>r.resi>=24&&r.resi<=31).every(r=>r.phi>-80&&r.phi<-45&&r.psi>-60&&r.psi<-25));
  const counts={favored:0,allowed:0,outlier:0};result.residues.forEach(r=>{counts[r.class]+=1;});
  chk('totals equal the residue classes',counts.favored===result.favored&&counts.allowed===result.allowed&&counts.outlier===result.outlier&&result.residues.length===result.favored+result.allowed+result.outlier);
  // Class boundaries: a score is compared with 0.02 and the allowed cutoff of the type.
  const all=['general','glycine','cispro','transpro','prepro','ileval'];
  chk('cutoffs: favored from 0.02, allowed from 0.0005 / 0.002 / 0.001',api.FAVORED===0.02&&api.ALLOWED.general===0.0005&&api.ALLOWED.cispro===0.002&&all.filter(t=>t!=='general'&&t!=='cispro').every(t=>api.ALLOWED[t]===0.001));
  chk('class follows the score and the cutoffs for sampled angles',all.every(t=>Array.from({length:400},(_,k)=>[k*0.9-180,(k*37%360)-180]).every(([p,s])=>{const v=api.score(t,p,s);return api.evaluate(t,p,s)===(v>=0.02?'favored':v>=api.ALLOWED[t]?'allowed':'outlier');})));
  chk('favored, allowed and outlier examples',api.evaluate('general',-60,-45)==='favored'&&api.evaluate('general',0,0)==='outlier'&&api.evaluate('general',0,180)==='outlier'&&api.evaluate('general',180,180)==='allowed'&&api.evaluate('general',90,-40)!=='favored'&&api.evaluate('glycine',60,45)==='favored');
  // Residue types of MolProbity.
  chk('residue types',api.residueType('PRO','ALA',0)==='cispro'&&api.residueType('PRO','ALA',180)==='transpro'&&api.residueType('PRO','ALA',31)==='transpro'&&api.residueType('GLY','PRO',180)==='glycine'&&api.residueType('ALA','PRO',180)==='prepro'&&api.residueType('ILE','PRO',180)==='prepro'&&api.residueType('VAL','ALA',180)==='ileval'&&api.residueType('LEU','ALA',180)==='general');
  chk('ubiquitin uses the general, Ile/Val, glycine, pre-Pro and trans-Pro plots, no cis-Pro',Object.keys(result.types).sort().join()==='general,glycine,ileval,prepro,transpro');
  const om=calc(zeroText).peptides, kind=o=>Math.abs(o)<30?'cis':Math.abs(o)>150?'trans':'twisted';
  const ref=dih([-1.3,-0.75,0],[1.3,-0.75,0],[0,0,0],[0,1.5,0]), ref2=dih([0,1.5,0],[1.3,2.25,0],[2.6,1.5,0],[2.6,0,0]);
  chk('planar fixture: two measurable peptides with the independent omega and class',om.length===2&&near(om[0].omega,ref)&&near(om[1].omega,ref2)&&om.every(x=>x.type===kind(x.omega)),[om.map(x=>x.omega),ref,ref2]);
  chk('cis within 30, twisted between, trans beyond 150',kind(29)==='cis'&&kind(30)==='twisted'&&kind(150)==='twisted'&&kind(151)==='trans'&&kind(-180)==='trans');
  const up=calc(ubqText);
  chk('ubiquitin: 75 trans peptides, no cis, no twisted',up.peptides.length===75&&up.peptides.every(x=>x.type==='trans')&&up.omega.twisted===0&&up.omega.cisNonPro===0&&up.omega.cisPro===0);
  const crnP=calc(crnText);
  chk('crambin: 45 trans peptides',crnP.peptides.length===45&&crnP.peptides.every(x=>x.type==='trans'));
  const cp=calc(cisproText);
  chk('cis-proline fixture: one cis proline, no cis non-proline',cp.peptides[1].resn==='PRO'&&cp.peptides[1].type==='cis'&&cp.omega.cisPro===1&&cp.omega.cisNonPro===0&&cp.residues[0].type==='prepro');
  const crn=calc(crnText);
  chk('crambin 44 residues: 43 favored, 1 allowed, 0 outliers',crn.residues.length===44&&crn.favored===43&&crn.allowed===1&&crn.outlier===0);
  const z=calc(zeroText);
  chk('planar fixture: one outlier at (0, 0)',z.residues.length===1&&z.residues[0].class==='outlier'&&Math.abs(z.residues[0].phi)<0.01&&Math.abs(z.residues[0].psi)<0.01);
  chk('first and last residues and residues without neighbours are left out',JSON.stringify(api.compute([]).residues)==='[]'&&api.compute([{name:'CA',resn:'ALA',chain:'A',resi:1,xyz:[0,0,0]}]).residues.length===0);
  // Background regions are drawn from the same scores as the residues.
  const bad=[];for(let r=0;r<180;r+=1)for(let c=0;c<180;c+=1){if(api.regionAt('general',r,c)!==api.evaluate('general',r*2-179,c*2-179))bad.push([r,c]);}
  chk('drawn regions equal the classes of the grid cells',bad.length===0,bad.slice(0,3));
  return {ok,fail};
 },{ubqText:files['rm-ubq/structure'],crnText:files['rm-crn/structure'],zeroText:zero,cisproText:cispro});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 // CaBLAM anchors: reference values from the Richardson Lab grids, recomputed
 // offline with the cctbx NDimTable interpolation.
 const cabPure=await page.evaluate(async({ubqText,zeroText,crnText})=>{
  const api=window.FoldspaceCablam,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const grids=await window.Cablam.tables(),tables=grids.cablam,caTables=grids.ca,parse=t=>window.FoldspaceSasa.parseAtoms(t,'pdb');
  const caRef=[
['general',50.1,49.8,91.3,0.989058],
  ['general',50,50,90,0.962858],
  ['general',-57.3,-45.2,110.2,0.0013244],
  ['general',10,10,100,0.0110068],
  ['general',120.4,-130.6,60,2.0435e-07],
  ['general',180,170,150,0.0554144],
  ['general',0,0,5,0],
  ['gly',50.1,49.8,91.3,0.996024],
  ['gly',50,50,90,0.983022],
  ['gly',-57.3,-45.2,110.2,0.047569],
  ['gly',10,10,100,0.0481607],
  ['gly',120.4,-130.6,60,0],
  ['gly',180,170,150,0.0886041],
  ['gly',0,0,5,0],
  ['transpro',50.1,49.8,91.3,0.998888],
  ['transpro',50,50,90,0.998199],
  ['transpro',-57.3,-45.2,110.2,0.00157579],
  ['transpro',10,10,100,0.00380649],
  ['transpro',120.4,-130.6,60,0],
  ['transpro',180,170,150,0.0020752],
  ['transpro',0,0,5,0],
  ['cispro',50.1,49.8,91.3,0.209466],
  ['cispro',50,50,90,0.212433],
  ['cispro',-57.3,-45.2,110.2,0],
  ['cispro',10,10,100,0.191761],
  ['cispro',120.4,-130.6,60,0.00029455],
  ['cispro',180,170,150,0],
  ['cispro',0,0,5,0],];
  const caOff=caRef.filter(([t,a,b,c,v])=>{const x=api.valueAt(caTables[t],[a,b,c]);return v===0?x>1e-9:Math.abs(x/v-1)>0.12;});
  chk('C-alpha geometry reference values from the cctbx interpolation',caOff.length===0,caOff.slice(0,3));
  chk('C-alpha cutoff: outlier below 0.5%',api.CA_OUTLIER===0.005&&api.caClassify(0.005)==='ok'&&api.caClassify(0.0049)==='outlier');
  const ref=[['general',50.1,49.8,12.3,0.387476,'favored'],['general',50,50,0,0.118516,'favored'],['general',-57.3,-45.2,177.9,0.00295499,'outlier'],['general',10,10,10,0.0250996,'disfavored'],['general',120.4,-130.6,60,0.0382283,'disfavored'],['gly',80.2,75.1,20.4,0.0212573,'disfavored'],['transpro',-72.5,145.3,170.1,0.0118476,'disfavored'],['cispro',80,170,10,0.00933426,'outlier']];
  const off=ref.filter(([t,a,b,c,v])=>Math.abs(api.valueAt(tables[t],[a,b,c])/v-1)>0.12||api.classify(api.valueAt(tables[t],[a,b,c]))!==ref.find(r=>r[0]===t&&r[1]===a)[5]);
  chk('reference values and classes from the cctbx interpolation',off.length===0,off.slice(0,3),ref.map(([t,a,b,c])=>api.valueAt(tables[t],[a,b,c])));
  chk('cutoffs: outlier below 1%, disfavored below 5%',api.OUTLIER===0.01&&api.DISFAVORED===0.05&&api.classify(0.01)==='disfavored'&&api.classify(0.0099)==='outlier'&&api.classify(0.05)==='favored'&&api.classify(0.049)==='disfavored');
  const perp=api.perptersect([0,0,0],[1,0,0],[0.5,2,3]);
  chk('perpendicular foot on the C-alpha segment',Math.hypot(perp[0]-0.5,perp[1],perp[2])<1e-9,perp);
  // Independent nu: carbonyl oxygens of three collinear C-alpha atoms.
  const sub=(a,b)=>a.map((v,k)=>v-b[k]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
  const dih=(a,b,c,d)=>{const n1=cross(sub(a,b),sub(c,b)),n2=cross(sub(c,b),sub(d,c)),u=sub(c,b).map(v=>v/Math.hypot(...sub(c,b)));return Math.atan2(dot(cross(n1,u),n2),-dot(n1,n2))*180/Math.PI;};
  const near=(x,y)=>Math.abs(x-y)<0.06||Math.abs(Math.abs(x-y)-360)<0.06; // reported angles are rounded to 0.1 degree
  // Independent foot of a perpendicular: base plus the projection of the offset.
  const footOf=(a,b,p)=>{const u=sub(b,a).map(v=>v/Math.hypot(...sub(b,a)));return a.map((v,k)=>v+u[k]*dot(u,sub(p,a)));};
  const along=(a,b)=>sub(b,a).map(v=>v/Math.hypot(...sub(b,a)));
  const th=40*Math.PI/180,O1=[0.3,1.3,0],O2=[4.1,1.3*Math.cos(th),1.3*Math.sin(th)];
  const cs=[[0,0,0],[3.8,0.2,0],[7.6,-0.2,0],[11.4,0.2,0],[15.2,-0.2,0]],c=api,g=api.geometry(...cs,O1,O2);
  // X1 is the foot on CA1-CA2, X2 on CA2-CA3, for the residue of interest CA2.
  const x1=footOf(cs[1],cs[2],O1),x2=footOf(cs[2],cs[3],O2),m1=c.perptersect(cs[1],cs[2],O1),m2=c.perptersect(cs[2],cs[3],O2);
  const gap=(x,y)=>Math.hypot(...sub(x,y));
  chk('foot of the perpendicular onto the C-alpha segment',gap(x1,m1)<1e-9&&gap(x2,m2)<1e-9&&Math.abs(dot(sub(O1,m1),along(cs[1],cs[2])))<1e-9,[m1,x1]);
  chk('nu equals the independent carbonyl dihedral of the foot points',near(g.nu,dih(O1,x1,x2,O2)),[g.nu,dih(O1,x1,x2,O2)]);
  chk('geometry needs all five C-alpha and both oxygens',api.geometry(...cs.map((p,k)=>k===3?null:p),O1,O2)===null);
  chk('residue categories',api.category('GLY',180)==='gly'&&api.category('PRO',0)==='cispro'&&api.category('PRO',89)==='cispro'&&api.category('PRO',91)==='transpro'&&api.category('ALA',0)==='general');
  const result=api.compute(parse(ubqText),tables,caTables);
  const atoms=parse(ubqText);
  const r61=result.residues.find(r=>r.resi===61),r60=result.residues.find(r=>r.resi===60);
  const runs=new Map();atoms.filter(a=>a.name==='CA').forEach(a=>runs.set(a.resi,a.xyz));
  chk('ubiquitin mu_in and mu_out of residues 60 and 61 equal the independent C-alpha dihedrals',result.residues.length===72&&[r60,r61].every(r=>{const n=r.resi;return near(r.muIn,dih(runs.get(n-2),runs.get(n-1),runs.get(n),runs.get(n+1)))&&near(r.muOut,dih(runs.get(n-1),runs.get(n),runs.get(n+1),runs.get(n+2)));}),[r60,r61].map(r=>[r.muIn,r.muOut,r.nu,r.score]));
  chk('ubiquitin 72 residues: 72 favored, no outlier, no disfavored; classes follow the scores',result.outlier===0&&result.disfavored===0&&result.favored===72&&result.residues.every(r=>r.class===api.classify(r.score))&&result.residues.every(r=>['general','gly','transpro','cispro'].includes(r.category))&&result.residues.filter(r=>r.resn==='PRO').every(r=>r.category==='transpro')&&result.residues.filter(r=>r.resn==='GLY').every(r=>r.category==='gly'));
  const crnTrace=api.compute(parse(crnText),tables,caTables);
  chk('ubiquitin has no C-alpha geometry outlier',result.caTotal===72&&result.caOutlier===0,[result.caTotal,result.caOutlier]);
  chk('cctbx gives crambin one C-alpha geometry outlier of 42',crnTrace.caTotal===42&&crnTrace.caOutlier===1,crnTrace.residues.filter(r=>r.caClass==='outlier').map(r=>[r.resi,r.resn,r.muIn,r.muOut,r.caAngle,r.caScore]));
  // Secondary-structure contours (mu_in, mu_out): cctbx cablamalyze scores.
  const motif=grids.motif, full=api.compute(parse(ubqText),tables,caTables,motif), crnFull=api.compute(parse(crnText),tables,caTables,motif);
  const mRef=[[-159.891,-158.45,0,0.418229,0],[52.195,51.518,0.625551,0,0.0384411],[167.753,-10.622,7.02959e-5,0,0],[-102.247,129.535,0,0,0],[47.61,50.433,0.812833,0,0.0102888],[-136.511,3.523,5.59142e-5,0,0],[-97.424,169.919,0,0.00159185,0],[-154.023,-112.64,0,0.000634518,0]];
  const mOff=mRef.filter(([a,b,...v])=>v.some((x,k)=>{const y=api.valueAt(motif[['alpha','beta','threeten'][k]],[a,b]);return x===0?y>1e-9:Math.abs(y/x-1)>0.12;}));
  chk('secondary-structure contour values from the cctbx interpolation',mOff.length===0,mOff.slice(0,2));
  const seg=(r,type)=>r.segments.filter(x=>!type||x.type===type).map(x=>[x.type,x.start,x.end]);
  chk('too short for CaBLAM',api.compute(parse(zeroText),tables,caTables,motif).residues.length===0&&api.compute([],tables,caTables,motif).residues.length===0);
  // Ideal alpha-helix C-alpha trace: turn 100 degrees, rise 1.5 A, radius 2.3 A.
  const trace=Array.from({length:9},(_,k)=>{const a=k*100*Math.PI/180;return {name:'CA',resn:'ALA',chain:'A',resi:k+1,xyz:[2.3*Math.cos(a),2.3*Math.sin(a),1.5*k]};});
  const tr=api.compute(trace,tables,caTables,motif);
  chk('C-alpha-only helix trace: 5 residues with C-alpha geometry near 50 / 50 / 91 degrees, no outliers, no carbonyl score',tr.caTotal===5&&tr.caOutlier===0&&tr.total===0&&tr.residues.every(r=>r.score===null&&r.caClass==='ok'&&near(r.muIn,50)&&near(r.muOut,50)&&Math.abs(r.caAngle-91)<1),tr.residues.slice(0,1));
  // A C-alpha trace with a gap longer than 4.5 A is not one run of five.
  const ca=[0,1,2,3,9,10,11].map(i=>({name:'CA',resn:'ALA',chain:'A',resi:i+1,xyz:[i*3.8,0,0]}));
  chk('a C-alpha trace with a gap scores nothing',api.compute(ca,tables,caTables,motif).residues.length===0);
  chk('helix segments equal cctbx cablamalyze: ubiquitin 24-33, 39, 57-58 alpha; crambin 7-18 and 24-29 alpha; every residue carries its segment type',JSON.stringify(seg(full,'alpha'))===JSON.stringify([['alpha',24,33],['alpha',39,39],['alpha',57,58]])&&JSON.stringify(seg(crnFull,'alpha'))===JSON.stringify([['alpha',7,18],['alpha',24,29]]),[seg(full),seg(crnFull)]);
  chk('every residue carries the type of its segment',full.residues.every(r=>(r.motif||null)===((full.segments.find(x=>x.start<=r.resi&&r.resi<=x.end)||{}).type||null))&&full.residues.filter(r=>r.motif==='alpha').length===13&&full.motifCount.beta===19,[full.residues.filter(r=>r.motif).map(r=>r.resi)]);
  chk('ideal helix trace: alpha from residue 4 to 6, the scored neighbours of the ends left out',JSON.stringify(seg(tr))===JSON.stringify([['alpha',4,6]])&&tr.motifCount.alpha===3,seg(tr));
  chk('motif cutoffs: alpha and three-ten 0.1%, strand 0.01%',api.MOTIF_CUTOFFS.alpha===0.001&&api.MOTIF_CUTOFFS.threeten===0.001&&api.MOTIF_CUTOFFS.beta===0.0001);
  return {ok,fail};
 },{ubqText:files['rm-ubq/structure'],zeroText:zero,crnText:files['rm-crn/structure']});
 assert.deepEqual(cabPure.fail,[],'CaBLAM anchors');
 checks.push(`CaBLAM pure compute: ${cabPure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length,cablamAnchors:cabPure.ok.length};
 await fsp.writeFile(path.join(artifacts,'rama-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
