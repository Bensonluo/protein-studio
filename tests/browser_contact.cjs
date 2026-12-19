/* UI contract fixtures only: hand-placed residues with known distances and a
   real structure file test the contact-map card; no production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/contact-core.js');
let server,browser;const checks=[],errors=[];
function atom(name,resn,chain,resi,xyz){
 const i=atom.i=(atom.i||0)+1;
 return `ATOM  ${String(i).padStart(5)}  ${name.padEnd(3)} ${resn.padEnd(3)} ${chain}${String(resi).padStart(4)}    ${xyz.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00  0.00           ${name[0]}  \n`;
}
// Two antiparallel columns 7.5 A apart (10 contacts, separations 10 to 28),
// a third exactly 8.0 A beyond the second and so out of reach (no contact).
function column(first,last,y,reverse=false){
 let text='',k=0;
 for(let r=first;r<=last;r++){
  const x=3*(reverse?(last-r):k++);
  text+=atom('CA','ALA','A',r,[x,y,0])+atom('CB','ALA','A',r,[x,y,0]);
 }
 return text;
}
const ladder=column(1,10,0,true)+column(20,29,7.5)+column(40,49,15.5);
// Glycine 1 is measured on its CA; alanine 1 on its CB, which is far away.
const gly=atom('CA','GLY','A',1,[0,0,0])+[2,3,4,5,6,7].map(r=>atom('CA','ALA','A',r,[0,0,100*r])).join('')+atom('CA','ALA','A',8,[0,0,0]).trimEnd()+'\n'+atom('CB','ALA','A',8,[7.9,0,0]);
const ala=gly.replace('GLY','ALA')+atom('CB','ALA','A',1,[0,60,0]);
const mkJob=id=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=['ct-ladder','ct-gly','ct-ala','ct-empty','ct-ubq'].map(mkJob),byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'ct-ladder/structure':ladder,'ct-gly/structure':gly,'ct-ala/structure':ala,'ct-empty/structure':'END\n','ct-ubq/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8')};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('contact-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#contact-run');await settled(page);}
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===5);

 // 1. Idle card after the solvent-accessibility card.
 await mount(page,'ct-ladder');
 assert.equal(await page.locator('#contact-card').count(),1);
 assert.equal(await page.locator('#contact-map').count(),0);
 assert.match(await text(page.locator('#contact-card h3')),/接触图/);
 const order=await page.evaluate(()=>['sasa-card','contact-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the solvent-accessibility card');

 // 2. CASP definition: CB (CA for glycine) below 8 A, sequence separation 6-11 short, 12-23 medium, 24+ long.
 await run(page);
 assert.match(await text(page.locator('#contact-card')),/CASP/);
 const stat=async name=>text(page.locator(`#contact-card [data-stat="${name}"] b`));
 assert.deepEqual([await stat('total'),await stat('short'),await stat('medium'),await stat('long')],['10','1','6','3']);
 assert.equal(await page.locator('#contact-map path[data-range]').count(),3);
 assert.match(await page.locator('#contact-map').locator('..').textContent(),/平均间隔 19\.0 · 长程 30%/);
 checks.push('CASP contact definition: 7.5 A column gives 10 contacts (1 short, 6 medium, 3 long); a column exactly 8.0 A away gives none');
 await page.locator('#contact-card').screenshot({path:path.join(artifacts,'contact-card.png')});

 // 3. Clicking the map marks the two residues of the nearest contact.
 await page.locator('#contact-map').scrollIntoViewIfNeeded();
 const box=await page.locator('#contact-map').boundingBox();
 const cells=await page.evaluate(()=>{const m=document.getElementById('contact-map');return {residues:+m.dataset.residues,first:+m.dataset.first};});
 const cell=(box.width-0)/cells.residues;
 // Rows and columns follow the file order (1-10, 20-29, 40-49): residue 29 is the 20th.
 await page.mouse.click(box.x+19.5*cell,box.y+0.5*cell);
 await page.waitForFunction(()=>state.contactMarked===2,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),['A:1','A:29']);
 assert.match(await text(page.locator('#contact-picked')),/1 · 29/);
 await page.click('#contact-clear');
 await page.waitForFunction(()=>state.contactMarked===0,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 checks.push('clicking the map highlights the two residues of the contact at that position; clear removes the highlight');

 // 4. Glycine is measured on its CA, other residues on their CB.
 await mount(page,'ct-gly');await run(page);
 assert.equal(await stat('total'),'1');
 await mount(page,'ct-ala');await run(page);
 assert.equal(await stat('total'),'0');
 checks.push('glycine uses its CA (contact), the same geometry with alanine uses its CB (no contact)');

 // 5. Empty file refuses.
 await mount(page,'ct-empty');await page.click('#contact-run');await settled(page);
 assert.match(await text(page.locator('#contact-error')),/没有可分析的/);
 checks.push('empty file refuses');

 // 6. Accessibility and layout.
 await mount(page,'ct-ubq');await run(page);
 const a11y=await page.evaluate(()=>({label:document.querySelector('#contact-map').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth,legend:document.querySelectorAll('#contact-card .ct-legend span').length}));
 assert.ok(a11y.label&&!a11y.overflow&&a11y.legend===3,JSON.stringify(a11y));
 await page.locator('#contact-card').screenshot({path:path.join(artifacts,'contact-card.png')});
 checks.push('accessibility: labelled map, legend with three ranges, no overflow');

 // 7. Pure anchors against the CASP definition recomputed independently.
 const pure=await page.evaluate(({ubqText,ladderText,glyText,alaText})=>{
  const api=window.FoldspaceContact,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const calc=(t)=>api.compute(api.parseAtoms(t,'pdb'));
  const u=calc(ubqText);
  // Independent recomputation: plain double loop over CB / CA positions.
  const atoms=api.parseAtoms(ubqText,'pdb').filter(a=>a.name==='CB'||a.name==='CA'),pos=new Map();
  atoms.forEach(a=>{if(a.name==='CA')pos.set(a.resi,a.xyz);});
  atoms.forEach(a=>{if(a.name==='CB')pos.set(a.resi,a.xyz);});
  const keys=[...pos.keys()],close=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<8;
  const ranges={short:0,medium:0,long:0};
  keys.forEach((i,x)=>keys.slice(x+1).forEach(j=>{if(j-i<6||!close(pos.get(i),pos.get(j)))return;ranges[j-i<12?'short':j-i<24?'medium':'long']+=1;}));
  const chain=u.chains[0];
  chk('ubiquitin contacts equal an independent double loop (short, medium, long)',chain.short===ranges.short&&chain.medium===ranges.medium&&chain.long===ranges.long,{ours:[chain.short,chain.medium,chain.long],ranges});
  chk('ubiquitin 76 residues in one chain, no pair under separation 6',chain.residues===76&&u.chains.length===1&&chain.contacts.every(c=>c[1]-c[0]>=6));
  chk('contacts are stored once per pair with i below j',chain.contacts.every(c=>c[0]<c[1]));
  chk('method constants',api.CUTOFF===8&&api.MIN_SEPARATION===6);
  const l=calc(ladderText).chains[0];
  chk('ladder: 10 contacts, the 8.0 A column excluded',l.contacts.length===10&&l.contacts.every(c=>c[1]<30),l.contacts.length);
  // Mean gap and long-range share from the contact list itself: 28, 26, ..., 10.
  chk('ladder mean separation 19, long-range share 0.3',Math.abs(l.meanSeparation-19)<1e-9&&Math.abs(l.longFraction-0.3)<1e-9,[l.meanSeparation,l.longFraction]);
  const gaps=chain.contacts.map(c=>c[1]-c[0]);
  chk('ubiquitin mean separation and long-range share recomputed',Math.abs(chain.meanSeparation-gaps.reduce((a,b)=>a+b,0)/gaps.length)<1e-9&&Math.abs(chain.longFraction-gaps.filter(g=>g>=24).length/gaps.length)<1e-9);
  chk('a chain without contacts has no mean separation',calc(alaText).chains[0].contacts.length===0&&calc(alaText).chains[0].meanSeparation===null&&calc(alaText).chains[0].longFraction===null);
  chk('glycine CA rule and CB rule',calc(glyText).chains[0].contacts.length===1);
  chk('a residue without a partner makes no contact; a residue without a CA is left out',api.compute([{name:'CA',resn:'ALA',chain:'A',resi:1,xyz:[0,0,0]}]).chains[0].contacts.length===0&&api.compute([{name:'CB',resn:'ALA',chain:'A',resi:1,xyz:[0,0,0]}]).chains.length===0);
  chk('empty input',JSON.stringify(api.compute([]))==='{"total":0,"chains":[]}');
  return {ok,fail};
 },{ubqText:files['ct-ubq/structure'],ladderText:ladder,glyText:gly,alaText:ala});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'contact-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
