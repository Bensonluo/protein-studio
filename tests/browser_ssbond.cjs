/* UI contract fixtures only: real structure files whose deposited SSBOND
   records are the reference for the disulfide card; no production API
   mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/ssbond-core.js');
let server,browser;const checks=[],errors=[];
// Two cysteines whose SG atoms are 8 A apart: reduced, no bond.
const pad=(n,w)=>String(n).padStart(w);
const atom=(serial,name,resi,xyz)=>`ATOM  ${pad(serial,5)}  ${name.padEnd(3)} CYS A${pad(resi,4)}    ${xyz.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00  0.00           C  \n`;
const free=['N','CA','CB','SG'].map((name,i)=>atom(i+1,name,10,[i,0,0])).join('')+['SG','CB','CA','N'].map((name,i)=>atom(i+5,name,20,[9-i,0,0])).join('');
const mkJob=id=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const ids=['ss-crn','ss-ubq','ss-free','ss-empty'],allJobs=ids.map(mkJob),byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const files={'ss-crn/structure':read('1CRN.pdb'),'ss-ubq/structure':read('1UBQ.pdb'),'ss-free/structure':free,'ss-empty/structure':'END\n'};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('ssbond-card');return card&&!card.textContent.includes('检查中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#ssbond-run');await settled(page);}
const highlighted=page=>page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort((a,b)=>+a.split(':')[1]-+b.split(':')[1]));
// Independent textbook torsion (praxeolitic form); scitbx dihedral_angle gives +78.8, -105.61, -86.41 for crambin's three bonds (opposite sign convention).
const dihedral=(p,q,r,t)=>{const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];const b1=sub(q,p),b2=sub(r,q),b3=sub(t,r),n1=cross(b1,b2),n2=cross(b2,b3),m=cross(n1,b2.map(v=>v/Math.hypot(...b2)));return Math.atan2(dot(m,n2),dot(n1,n2))*180/Math.PI;};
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===4);

 // 1. Pure core: the deposited SSBOND records of 1CRN are reproduced.
 const crn=core.compute(core.parseHeavyAtoms(files['ss-crn/structure'],'pdb'));
 const records=files['ss-crn/structure'].split('\n').filter(l=>l.startsWith('SSBOND')).map(l=>({a:[l[15].trim(),+l.substr(17,4)],b:[l[29].trim(),+l.substr(31,4)],d:+l.substr(73,5)}));
 assert.equal(records.length,3);
 assert.deepEqual(crn.bonds.map(b=>[[b.first.chain,b.first.resi],[b.second.chain,b.second.resi]]),records.map(r=>[r.a,r.b]));
 // Cys4-Cys32 is 2.0347 A in the coordinates; the deposited record rounds it up to 2.04.
 crn.bonds.forEach((b,i)=>assert.ok(Math.abs(b.distance-records[i].d)<=0.01,`${b.distance} vs ${records[i].d}`));
 const cb=(c,r)=>core.parseHeavyAtoms(files['ss-crn/structure'],'pdb').find(a=>a.name==='CB'&&a.chain===c&&a.resi===r).xyz;
 records.forEach(r=>{const sg=core.parseHeavyAtoms(files['ss-crn/structure'],'pdb');const p=c=>sg.find(a=>a.name==='SG'&&a.chain===c[0]&&a.resi===c[1]).xyz;
  assert.ok(Math.abs(crn.bonds.find(b=>b.first.resi===r.a[1]).dihedral-dihedral(cb(...r.a),p(r.a),p(r.b),cb(...r.b)))<0.05,'torsion');});
 assert.deepEqual([crn.cysteines,crn.free],[6,0]);
 assert.equal(crn.bonds.map(b=>Math.abs(b.dihedral).toFixed(1)).join(','),'78.8,105.6,86.4'); // scitbx magnitudes
 assert.equal(core.SG_CUTOFF,2.5);
 const ubq=core.compute(core.parseHeavyAtoms(files['ss-ubq/structure'],'pdb'));
 assert.deepEqual([ubq.bonds.length,ubq.cysteines],[0,0]);
 assert.deepEqual([core.compute(core.parseHeavyAtoms(free,'pdb'))].map(r=>[r.bonds.length,r.cysteines,r.free]),[[0,2,2]]);
 checks.push('pure core: crambin reproduces its three deposited SSBOND records (pairs exact, distance within 0.01 A, CB-SG-SG-CB torsion), ubiquitin has none');

 // 2. Idle card after the backbone card.
 await mount(page,'ss-crn');
 assert.equal(await page.locator('#ssbond-card').count(),1);
 assert.equal(await page.locator('#ssbond-list tr[data-ssbond]').count(),0);
 const order=await page.evaluate(()=>['rama-card','ssbond-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[0]<=order[1],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the backbone card');

 // 3. Crambin: three bonds, the row text carries the deposited distance.
 await run(page);
 const stat=async name=>text(page.locator(`#ssbond-card [data-stat="${name}"] b`));
 assert.deepEqual([await stat('total'),await stat('cysteines'),await stat('free')],['3','6','0']);
 const rows=await page.locator('#ssbond-list tr[data-ssbond]').allTextContents();
 assert.equal(rows.length,3);
 assert.match(rows[0],/CYS A3 ↔ CYS A40/);assert.match(rows[0],/2\.00/);
 assert.match(rows[1],/CYS A4 ↔ CYS A32/);assert.match(rows[1],/2\.03/); // coordinates 2.0347 A, SSBOND record 2.04
 assert.match(rows[2],/CYS A16 ↔ CYS A26/);assert.match(rows[2],/2\.05/);
 assert.doesNotMatch(await text(page.locator('#ssbond-card')),/(undefined|NaN|null)/);
 await page.locator('#ssbond-card').screenshot({path:path.join(artifacts,'ssbond-card.png')});
 checks.push('crambin lists Cys3-Cys40 2.00 A, Cys4-Cys32 2.03 A (record 2.04), Cys16-Cys26 2.05 A');

 // 4. Clicking a row marks both cysteines; clear removes them.
 await page.locator('#ssbond-list tr[data-ssbond="0"]').click();
 await page.waitForFunction(()=>state.ssbondMarked===2&&state.viewer.getModelList()[0].selectedAtoms({}).some(a=>a.style?.stick),null,{timeout:8000});
 await page.waitForTimeout(500); // base restyle lands asynchronously, then the highlight is re-applied
 assert.deepEqual(await highlighted(page),['A:3','A:40']);
 assert.match(await text(page.locator('#ssbond-picked')),/CYS A3/);
 await page.click('#ssbond-clear');
 await page.waitForFunction(()=>state.ssbondMarked===0&&!state.viewer.getModelList()[0].selectedAtoms({}).some(a=>a.style?.stick),null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 checks.push('clicking a bond highlights both cysteines in the viewer; clear removes them');

 // 5. No cysteine at all; a structure with free cysteines; empty file.
 await mount(page,'ss-ubq');await run(page);
 assert.equal(await stat('total'),'0');
 assert.match(await text(page.locator('#ssbond-card')),/没有二硫键/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await mount(page,'ss-free');await run(page);
 assert.deepEqual([await stat('total'),await stat('cysteines'),await stat('free')],['0','2','2']);
 await mount(page,'ss-empty');await page.click('#ssbond-run');await settled(page);
 assert.match(await text(page.locator('#ssbond-error')),/没有可分析的/);
 checks.push(`ubiquitin and two reduced cysteines 8 A apart agree with the core; empty file refuses; no horizontal overflow`);

 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.filter(c=>c).length,pageErrors:errors,pureAnchors:records.length*2+9}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
