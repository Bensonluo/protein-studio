/* Layout of the analysis cards on the structure workbench. Thirteen analysis
   cards used to stack at full width, each one line high before it was run, so
   the page grew by about 90 px per card. They now sit in a grid: cards that
   have not been run take one cell; a card that has run spans the full width
   of its tables and plots. UI contract fixtures only; no production API. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const jobs=[{id:'al-crn',name:'al-crn',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:'/api/jobs/al-crn/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const files={'al-crn/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(jobs[0].id===url.pathname.split('/')[3])return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const grid=page=>page.locator('#analysis-grid');
const boxes=page=>page.evaluate(()=>[...document.querySelectorAll('#analysis-grid > .panel')].map(e=>{const r=e.getBoundingClientRect();return {id:e.id,cls:e.className,left:Math.round(r.left),top:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)};}));
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('ssbond-card');return card&&!card.textContent.includes('检查中');},null,{timeout:20000});
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.waitForSelector('#ssbond-card',{timeout:15000});
 // 1. Every analysis card is a direct child of the grid, in reading order.
 let b=await boxes(page);
 const ids=b.map(x=>x.id);
 for(const id of ['clash-card','ligand-card','helix-card','sasa-card','contact-card','cavity-card','rama-card','ssbond-card'])assert.ok(ids.includes(id),id+' not in the grid');
 assert.ok(b.length<=13,'unexpected panels: '+ids.join(','));
 // The interface and chain-fit cards need two or more chains and are covered by their own suites.
 assert.ok(b.every(x=>x.height<=150),'idle card too tall: '+JSON.stringify(b.filter(x=>x.height>150).map(x=>[x.id,x.height])));
 // 2. Idle cards share rows instead of stacking one per row.
 const rows=new Set(b.map(x=>x.top)),gridBox=await (await grid(page)).boundingBox();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.ok(rows.size<=Math.ceil(b.length/3)+1,`${b.length} idle cards occupy ${rows.size} rows`);
 assert.ok(gridBox.height<b.length*60,`grid height ${gridBox.height} for ${b.length} cards`);
 checks.push(`${b.length} idle analysis cards sit in ${rows.size} rows (${Math.round(gridBox.height)} px) with no horizontal overflow`);
 await page.screenshot({path:path.join(artifacts,'analysis_layout.png'),fullPage:true});
 // 3. A narrow window keeps the cards in one column without overflow.
 await page.setViewportSize({width:900,height:1000});b=await boxes(page);
 assert.equal(new Set(b.map(x=>x.left)).size,1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.setViewportSize({width:1450,height:1100});
 // 4. A card that has been run spans the full width of the grid.
 await page.click('#ssbond-run');await settled(page);
 const ss=(await boxes(page)).find(x=>x.id==='ssbond-card');
 assert.equal(ss.width,Math.round(gridBox.width),'run card width '+ss.width+' vs grid '+gridBox.width);
 assert.match(await page.locator('#ssbond-card').textContent(),/SG/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('the run card spans the grid width; 900 px window stays in one column');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.filter(c=>c).length,pageErrors:errors,pureAnchors:0}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
