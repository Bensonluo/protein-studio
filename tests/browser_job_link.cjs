/* Copy a shareable #job/<id> deep link from the job detail bar. Clipboard is
   intercepted in the page; fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91},{aa:'C',chain:'A',index:1,residueNumber:2,plddt:84}];
const job={id:'jl-job',name:'链接夹具',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AC'}],result:{structureUrl:'/api/jobs/jl-job/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}};
const files={'jl-job/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [job];
 if(url.pathname==='/api/jobs/jl-job')return job;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.__copied=[];window.__clipFail=false;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.__clipFail)throw new Error('denied');window.__copied.push(text);}}});
  document.execCommand=()=>false;
 });
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('.job-detail-bar #copy-job-link');
 // 1. The action sits next to export in the job detail bar.
 assert.equal((await page.locator('#copy-job-link').textContent()).trim(),'复制链接');
 checks.push('job detail bar offers 复制链接');
 // 2. Clicking copies the absolute #job/<id> URL, flips the label, toasts, and resets.
 const expected=`http://127.0.0.1:${server.address().port}/#job/jl-job`;
 await page.locator('#copy-job-link').click();
 await page.waitForFunction(()=>window.__copied.length===1);
 assert.deepEqual(await page.evaluate(()=>window.__copied),[expected]);
 assert.equal((await page.locator('#copy-job-link').textContent()).trim(),'已复制');
 assert.match(await page.locator('#toast-container .toast').last().textContent(),/已复制任务链接/);
 await page.waitForTimeout(1750);
 assert.equal((await page.locator('#copy-job-link').textContent()).trim(),'复制链接');
 checks.push('click copies the absolute #job/<id> link and resets the label');
 // 3. The copied link actually opens the same job.
 const fresh=await browser.newPage({viewport:{width:1440,height:1000}});fresh.on('pageerror',e=>errors.push(e.message));
 await fresh.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await fresh.goto(expected,{waitUntil:'domcontentloaded'});
 await fresh.waitForSelector('.job-detail-bar strong');
 assert.match(await fresh.locator('.job-detail-bar strong').textContent(),/链接夹具/);
 assert.equal(await fresh.evaluate(()=>location.hash),'#job/jl-job');
 await fresh.close();
 checks.push('the copied deep link opens the same job');
 // 4. A denied clipboard shows an error toast and keeps the label unchanged.
 await page.evaluate(()=>{window.__clipFail=true;});
 await page.locator('#copy-job-link').click();
 await page.waitForFunction(()=>document.querySelectorAll('#toast-container .toast').length>=2);
 assert.match(await page.locator('#toast-container .toast').last().textContent(),/复制失败/);
 assert.equal((await page.locator('#copy-job-link').textContent()).trim(),'复制链接');
 checks.push('clipboard failure shows an error toast without false confirmation');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
