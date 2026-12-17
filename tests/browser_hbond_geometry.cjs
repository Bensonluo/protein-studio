/* UI contract fixtures only: a synthetic backbone amide with its hydrogen
   direction fixed by the preceding C and the Cα, and hand-placed acceptors,
   test the hydrogen-bond geometry grading of the interface polar contacts.
   Criteria: precise = H...A <= 2.5 A and D-H...A angle >= 120 deg; relaxed =
   the same with ChimeraX hbonds tolerances (distSlop 0.4 A, angleSlop 20
   deg); pairs with no fixed hydrogen position are graded "unknown". */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// The amide hydrogen lies on the bisector opposite C(i-1) and Cα: with both
// 30 degrees either side of -x, the N-H vector is +x (1.00 A). An acceptor
// `angle` degrees from N (the H->N direction) lies 180 - angle from +x.
const NH=1,add=(a,b)=>a.map((v,i)=>v+b[i]);
const donor=(base,n)=>[['ALA','A',n-1,{C:add(base,[-0.866,0.5,0])}],['ALA','A',n,{N:base,CA:add(base,[-0.866,-0.5,0])}]];
const rad=d=>d*Math.PI/180;
const along=(base,dist,angle)=>add(add(base,[NH,0,0]),[dist*Math.cos(rad(180-angle)),dist*Math.sin(rad(180-angle)),0]);
const cases=[[add([10,0,0],[3.3,0,0]),'满足',2.3,180],[along([20,0,0],2.7,110),'宽松',2.7,110],[along([30,0,0],2.4,80),'不满足',2.4,80],[add([50,0,0],[3,0,0]),'—',null,null]];
// case 4 has no backbone: a serine hydroxyl's hydrogen is rotatable.
const ser=[[ 'SER','A',5,{OG:[50,0,0]}]];
const acceptors=cases.map(([xyz],k)=>['GLN','B',k+1,{OE1:xyz}]);
acceptors[3]=['SER','B',4,{OG:add([50,0,0],[3,0,0])}];
const list=[...donor([10,0,0],2),...donor([20,0,0],3),...donor([30,0,0],4),...ser,...acceptors];
let serial=0;
const pdb=list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c)).join('\n')).join('\n')+'\nEND\n';
const job=id=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAAA'},{id:'B',sequence:'AAAA'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[job('hb-a')];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return allJobs;
 if(allJobs.some(j=>url.pathname===`/api/jobs/${j.id}`))return allJobs.find(j=>url.pathname===`/api/jobs/${j.id}`);
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const text=async locator=>locator.textContent();
const rows=page=>page.locator('#interface-bonds-matrix tbody tr[data-bond]');
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname==='/api/jobs/hb-a/structure')return route.fulfill({contentType:'text/plain',body:pdb});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},allJobs[0]);
 await page.click('#interface-bonds-run');
 await page.waitForSelector('#interface-bonds-matrix tbody tr[data-bond]',{timeout:20000});

 // 1. Every contact is still listed; the geometry column grades each one.
 const texts=await rows(page).allTextContents();
 assert.equal(texts.length,4);
 const want=[[1,'ALA A2','GLN B1','3.30','满足'],[2,'ALA A3','GLN B2','3.18','宽松'],[3,'ALA A4','GLN B3','2.43','不满足'],[4,'SER A5','SER B4','3.00','—']];
 want.forEach(([k,resA,resB,dist,grade],i)=>{assert.ok(texts[i].includes(resA)&&texts[i].includes(resB),`row ${i} ${texts[i]}`);assert.ok(texts[i].includes(dist),`row ${i} distance ${texts[i]}`);assert.ok(texts[i].endsWith(grade),`row ${i} grade ${texts[i]}`);});
 assert.equal(await text(page.locator('[data-stat="polar"] b')),'4');
 assert.equal(await text(page.locator('[data-stat="precise"] b')),'1');
 const grades=await page.locator('.ib-geo').evaluateAll(els=>els.map(el=>el.dataset.grade));
 assert.deepEqual(grades,['precise','relaxed','poor','unknown']);
 assert.match(await text(page.locator('#interface-bonds-card .ib-geo-sum')),/宽松 1/);
 assert.match(await text(page.locator('#interface-bonds-card .ib-geo-sum')),/不满足 1/);
 assert.match(await text(page.locator('#interface-bonds-card .ib-geo-sum')),/无法判断 1/);
 checks.push('polar contacts graded: precise, relaxed, poor and unknown match the fixtures; none dropped');

 // 2. Each grade states the measured angle and H...A distance in its tooltip.
 const titles=await page.locator('.ib-geo').evaluateAll(els=>els.map(el=>el.title));
 assert.match(titles[0],/180\.0°/);assert.match(titles[0],/2\.30 Å/);
 assert.match(titles[1],/110\.0°/);assert.match(titles[1],/2\.70 Å/);
 assert.match(titles[2],/80\.0°/);assert.match(titles[3],/无法判断/);
 assert.match(await text(page.locator('#interface-bonds-card')),/distSlop|0\.4 Å/);
 checks.push('grades expose angle and H...A distance; the note names the tolerances');

 // 3. The geometry column is reachable and the page does not overflow.
 const layout=await page.evaluate(()=>({scopes:[...document.querySelectorAll('#interface-bonds-matrix th')].every(th=>th.getAttribute('scope')),overflow:document.documentElement.scrollWidth>window.innerWidth,headers:[...document.querySelectorAll('#interface-bonds-matrix thead th')].map(th=>th.textContent)}));
 assert.deepEqual(layout,{scopes:true,overflow:false,headers:['类型','残基对','原子','距离 (Å)','氢键几何']});
 await page.locator('#interface-bonds-card').screenshot({path:path.join(artifacts,'hbond-geometry-card.png')});
 await rows(page).nth(0).click();
 await page.waitForFunction(()=>state.interfaceBondLines===1,null,{timeout:8000});
 checks.push('five scoped columns, no page overflow, row highlight still works');

 // 4. Pure API anchors.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceInterfaceBonds,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(name,resn,ch,resi,xyz)=>({name,resn,chain:ch,resi,xyz});
  const amide=(x,y,angle)=>[at('C','ALA','A',y,[x-0.866,y+0.5,0]),at('N','ALA','A',y+1,[x,y,0]),at('CA','ALA','A',y+1,[x-0.866,y-0.5,0]),at('OE1','GLN','B',1,[x+1+2.5*Math.cos((180-angle)*Math.PI/180),y+2.5*Math.sin((180-angle)*Math.PI/180),0])];
  const near=(a,b)=>Math.abs(a-b)<=1e-3;
  let r=api.compute(amide(0,0,120));
  chk('120 deg 2.5 A is precise',r.rows[0]?.geometry?.grade==='precise'&&near(r.rows[0].geometry.angle,120),r.rows);
  r=api.compute(amide(0,0,119.9));
  chk('119.9 deg is relaxed, not precise',r.rows[0]?.geometry?.grade==='relaxed',r.rows);
  r=api.compute(amide(0,0,99.9));
  chk('99.9 deg is poor',r.rows[0]?.geometry?.grade==='poor',r.rows);
  r=api.compute(amide(0,0,100));
  chk('100 deg is relaxed',r.rows[0]?.geometry?.grade==='relaxed',r.rows);
  r=api.compute(amide(0,0,180));
  chk('linear contact (180 deg) is precise',r.rows[0]?.geometry?.grade==='precise'&&near(r.rows[0].geometry.angle,180),r.rows);
  r=api.compute(amide(0,0,0));
  chk('acceptor behind the amide (0 deg) is poor',r.rows[0]?.geometry?.grade==='poor'&&near(r.rows[0].geometry.angle,0),r.rows);
  r=api.compute([at('N','ALA','A',2,[0,0,0]),at('CA','ALA','A',2,[-0.866,-0.5,0]),at('OE1','GLN','B',1,[2.9,0,0])]);
  chk('no preceding residue: unknown',r.rows[0]?.geometry===null&&r.polar===1,r.rows);
  r=api.compute([at('C','ALA','A',1,[0.866,0.5,0]),at('N','ALA','A',2,[0,0,0]),at('CA','ALA','A',2,[0.866,-0.5,0]),at('OE1','GLN','B',1,[3.3,0,0])]);
  chk('hydrogen pointing away from the acceptor is poor',r.rows[0]?.geometry?.grade==='poor'&&r.polar===1,r.rows);
  r=api.compute([at('N','ALA','A',2,[0,0,0]),at('OE1','GLN','B',1,[3.3,0,0])]);
  chk('no Cα: unknown',r.rows[0]?.geometry===null,r.rows);
  r=api.compute([at('OG','SER','A',1,[0,0,0]),at('ND1','HIS','B',1,[3,0,0])]);
  chk('rotatable hydroxyl: unknown',r.rows[0]?.geometry===null,r.rows);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure geometry anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'hbond-geometry-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
