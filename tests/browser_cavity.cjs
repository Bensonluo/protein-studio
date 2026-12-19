/* UI contract fixtures only: a closed carbon shell with a known inner volume
   and real structure files test the enclosed-cavity card; no production API
   mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/cavity-core.js');
let server,browser;const checks=[],errors=[];
// A sealed cube shell on a 3 A lattice: 18 A inner side, 1643 A3 of void,
// i.e. 1824 grid points at 1 A spacing. `rot` tilts it off the grid axes,
// `open` removes one face.
function cube(rot=0,open=false,shift=0){
 let text='',i=0;
 const turn=p=>rot?[p[0],Math.cos(rot)*p[1]-Math.sin(rot)*p[2],Math.sin(rot)*p[1]+Math.cos(rot)*p[2]]:p;
 for(let x=0;x<=18;x+=3)for(let y=0;y<=18;y+=3)for(let z=0;z<=18;z+=3){
  if(![x,y,z].some(v=>v===0||v===18))continue;
  if(open&&z===18&&Math.abs(x-9)<=4.5&&Math.abs(y-9)<=4.5)continue;
  const p=turn([x-9,y-9,z-9]).map((v,k)=>v+(k?0:shift));
  text+=`ATOM  ${String(++i).padStart(5)}  CA  ALA A${String(i).padStart(4)}    ${p.map(v=>v.toFixed(3).padStart(8)).join('')}  1.00  0.00           C  \n`;
 }
 return text;
}
const sealed=cube(),tilted=cube(0.5),leaking=cube(0,true);
const mkJob=id=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=['cv-sealed','cv-tilted','cv-open','cv-empty','cv-ubq','cv-t4l'].map(mkJob),byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'cv-sealed/structure':sealed,'cv-tilted/structure':tilted,'cv-open/structure':leaking,'cv-empty/structure':'END\n','cv-ubq/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1UBQ.pdb'),'utf8'),'cv-t4l/structure':fs.readFileSync(path.join(projectRoot,'fixtures/1L90.pdb'),'utf8')};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('cavity-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#cavity-run');await settled(page);}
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
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===6);

 // 1. Idle card between the contact-map card and the backbone card.
 await mount(page,'cv-sealed');
 assert.equal(await page.locator('#cavity-card').count(),1);
 assert.equal(await page.locator('#cavity-list tr[data-cavity]').count(),0);
 assert.match(await text(page.locator('#cavity-card h3')),/封闭空腔/);
 const order=await page.evaluate(()=>['contact-card','cavity-card','rama-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[0]<=order[1]&&order[1]<=order[2],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the contact-map card');

 // 2. Sealed shell: one cavity near the analytic 1643 A3.
 await run(page);
 const stat=async name=>text(page.locator(`#cavity-card [data-stat="${name}"] b`));
 assert.deepEqual([await stat('total'),await stat('largest')],['1','1824']);
 assert.equal(await page.locator('#cavity-list tr[data-cavity]').count(),1);
 const sealedRow=await text(page.locator('#cavity-list tr[data-cavity="0"]'));
 assert.match(sealedRow,/1824/);
 assert.match(sealedRow,/6\.[3-8] Å/); // inscribed probe radius: 7.3 A analytic, one grid step less
 assert.match(await text(page.locator('#cavity-card')),/1\.4 Å/);
 checks.push('sealed shell: one cavity of 1824 A3 (analytic void 1643 A3) that holds a probe of radius about 7 A');
 await page.locator('#cavity-card').screenshot({path:path.join(artifacts,'cavity-card.png')});

 // 3. Clicking the row marks the lining residues; clear removes them.
 await page.locator('#cavity-list tr[data-cavity="0"]').click();
 await page.waitForFunction(()=>state.cavityMarked>0,null,{timeout:8000});
 const marked=await highlighted(page);
 // the 150 inner-face atoms; the shell's edges and outer layer are farther than a probe
 assert.equal(marked.length,150);
 assert.match(await text(page.locator('#cavity-picked')),/空腔 1/);
 await page.click('#cavity-clear');
 await page.waitForFunction(()=>state.cavityMarked===0,null,{timeout:8000});
 assert.deepEqual(await highlighted(page),[]);
 checks.push('clicking a cavity highlights its lining residues in the viewer; clear removes them');

 // 4. A tilt of the shell keeps the volume; one open face removes the cavity.
 await mount(page,'cv-tilted');await run(page);
 assert.equal(await stat('largest'),'1864');
 await mount(page,'cv-open');await run(page);
 assert.deepEqual([await stat('total'),await page.locator('#cavity-list tr[data-cavity]').count()],['0',0]);
 assert.match(await text(page.locator('#cavity-card')),/没有封闭空腔/);
 checks.push('tilted shell 1864 A3; a shell with an opening has no cavity');

 // 5. Empty file refuses; ubiquitin has no cavity at the water probe.
 await mount(page,'cv-empty');await page.click('#cavity-run');await settled(page);
 assert.match(await text(page.locator('#cavity-error')),/没有可分析的/);
 await mount(page,'cv-ubq');await run(page);
 assert.equal(await stat('total'),'0');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('empty file refuses; ubiquitin reports no cavity; no horizontal overflow');

 // 5b. T4 lysozyme L99A: the buried cavity with its published lining residues.
 await mount(page,'cv-t4l');await run(page);
 assert.equal(await stat('total'),'1');
 const t4l=await text(page.locator('#cavity-list tr[data-cavity="0"]'));
 assert.match(t4l,/LEU 84/);assert.match(t4l,/ALA 99/);assert.match(t4l,/PHE 153/);
 assert.match(t4l,/疏水 14\/15/);
 await page.locator('#cavity-card').screenshot({path:path.join(artifacts,'cavity-card-t4l.png')});
 checks.push('T4 lysozyme L99A: one cavity lined by Ala99 and the published wild-type cavity residues (Leu84 ... Phe153)');

 // 6. Pure anchors against hand-computed geometry.
 const pure=await page.evaluate(({sealedText,tiltedText,openText,ubqText,t4lText,farText})=>{
  const api=window.FoldspaceCavity,parse=t=>window.FoldspaceSasa.parseAtoms(t,'pdb'),ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const L99A=['ILE78','LEU84','VAL87','TYR88','LEU91','ALA99','MET102','VAL103','VAL111','PHE114','SER117','LEU118','LEU121','LEU133','PHE153'];
  const calc=(t,probe)=>api.compute(parse(t),window.FoldspaceSasa.HYDROPHOBIC,probe);
  const s=calc(sealedText);
  chk('sealed shell: one cavity of 1824 A3 at the origin',s.total===1&&s.cavities[0].volume===1824&&s.cavities[0].centre.every(v=>Math.abs(v)<1e-9),s.cavities);
  chk('sealed shell: inscribed probe radius within one grid step of 7.3 A',Math.abs(s.cavities[0].probeRadius-7.3)<1.1,s.cavities[0].probeRadius);
  chk('sealed shell: the 150 inner-face residues line it, all alanine so hydrophobic share 1',s.cavities[0].residues.length===150&&s.cavities[0].hydrophobicShare===1,s.cavities[0].residues.length);
  chk('sealed shell: total volume equals the single cavity',s.volume===1824&&s.step===1&&s.probe===1.4);
  chk('tilted shell: one cavity within 15% of the sealed volume',calc(tiltedText).cavities.length===1&&Math.abs(calc(tiltedText).cavities[0].volume/1824-1)<0.15);
  chk('shell with an opening: no cavity',calc(openText).total===0);
  chk('a smaller probe (0.5 A) reaches more of the void than the water probe: 2896 A3 against 1824 A3',calc(sealedText,0.5).cavities[0].volume===2896);
  chk('a point probe slips between atoms 3 A apart, so this shell is no longer sealed',calc(sealedText,0).total===0);
  chk('two sealed shells 60 A apart give two cavities of equal volume',(()=>{const two=calc(sealedText+farText);return two.total===2&&two.cavities[0].volume===two.cavities[1].volume&&two.volume===3648;})());
  chk('ubiquitin: no cavity',calc(ubqText).total===0);
  const l=calc(t4lText).cavities;
  const lining=l[0]?l[0].residues.map(r=>r.resn+' '+r.resi):[];
  chk('T4 lysozyme L99A: one cavity that includes Ala99 and the wild-type cavity residues Leu84, Val111, Phe114, Leu121, Leu133, Phe153 (Matthews & Liu 2009)',l.length===1&&['ALA 99','LEU 84','VAL 111','PHE 114','LEU 121','LEU 133','PHE 153'].every(r=>lining.includes(r)),lining);
  chk('cavities are listed largest first and the total adds up',calc(sealedText).cavities.every((c,i,a)=>!i||a[i-1].volume>=c.volume)&&l.length===1&&calc(t4lText).volume===l[0].volume);
  chk('hydrogens and atoms without coordinates are ignored',api.compute([{name:'H',resn:'ALA',chain:'A',resi:1,element:'H',xyz:[0,0,0]},{name:'CA',resn:'ALA',chain:'A',resi:1,xyz:[NaN,0,0]}]).total===0);
  chk('empty input',api.compute([]).total===0);
  chk('method constants',api.STEP===1&&api.PROBE_RADIUS===1.4&&api.MAX_ATOMS===20000);
  return {ok,fail};
 },{sealedText:sealed,tiltedText:tilted,openText:leaking,ubqText:files['cv-ubq/structure'],t4lText:files['cv-t4l/structure'],farText:cube(0,false,60)});
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'cavity-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);console.exit(1);});
