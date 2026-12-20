/* Failed job detail: the failure reason stored on the job is surfaced as an
   alert banner above the workspace, with a fallback message when the engine
   gave none, while completed jobs show no failure banner. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
let server,browser;const checks=[],errors=[];
let retryPosts=0;let releaseRetry;const retryGate=new Promise(resolve=>{releaseRetry=resolve;});
const okJob={id:'ok-1',name:'完成的任务',engine:'reference',status:'completed',updatedAt:3,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/ok-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}};
const failedJob={id:'fail-1',name:'失败的任务',engine:'alphafold3',status:'failed',updatedAt:2,chains:[{id:'A',sequence:'MQIFVKTLTGK'}],error:'CUDA out of memory while running AlphaFold 3',result:null};
const silentFail={id:'fail-2',name:'无详情的失败',engine:'alphafold2',status:'failed',updatedAt:1,chains:[{id:'A',sequence:'MQIFVKTLTGK'}],error:null,result:null};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return [okJob,failedJob,silentFail];
 if(url.pathname==='/api/jobs/ok-1')return okJob;
 if(url.pathname==='/api/jobs/fail-1')return failedJob;
 if(url.pathname==='/api/jobs/fail-2')return silentFail;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'local'};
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
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/ok-1/structure')return route.fulfill({contentType:'text/plain',body:read('1CRN.pdb')});
  if(url.pathname==='/api/jobs/fail-1/retry'&&req.method()==='POST'){retryPosts++;await retryGate;return route.fulfill({contentType:'application/json',body:JSON.stringify({id:'ok-1'})});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#job/fail-1`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('.job-failure');
 // 1. The failure reason appears in an alert banner above the workspace.
 const banner=await page.evaluate(()=>{const el=document.querySelector('.job-failure');return {role:el.getAttribute('role'),text:el.textContent,aboveWorkspace:!!(el.compareDocumentPosition(document.querySelector('.workspace-grid'))&Node.DOCUMENT_POSITION_FOLLOWING)};});
 assert.equal(banner.role,'alert');
 assert.ok(banner.text.includes('任务失败'),banner.text);
 assert.ok(banner.text.includes('CUDA out of memory while running AlphaFold 3'),banner.text);
 assert.equal(banner.aboveWorkspace,true);
 checks.push('a failed job shows its error reason in an alert banner above the workspace');
 // 2. The retry action sits next to the failure.
 assert.equal(await page.locator('[data-retry="fail-1"]').count(),1);
 checks.push('a failed job keeps the retry action next to the failure banner');
 // 2b. A double click on retry sends one request and disables the button while in flight.
 await page.evaluate(()=>{const b=document.querySelector('[data-retry="fail-1"]');b.click();b.click();});
 await page.waitForFunction(()=>{const b=document.querySelector('[data-retry="fail-1"]');return b&&b.disabled&&b.textContent==='正在重新提交…'&&b.getAttribute('aria-busy')==='true';});
 await new Promise(r=>setTimeout(r,200));
 assert.equal(retryPosts,1,'double click must send one retry request');
 releaseRetry();
 await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='完成的任务');
 assert.equal(retryPosts,1);
 assert.match(await page.locator('.toast').last().textContent(),/已重新提交任务/);
 checks.push('a double click on retry sends exactly one request and disables the button while in flight');
 // 3. A failed job without an engine message falls back to a helpful prompt.
 await page.evaluate(()=>selectJob('fail-2'));
 await page.waitForFunction(()=>document.querySelector('.job-failure')?.textContent.includes('无详情的失败')||document.querySelector('.job-detail-bar strong')?.textContent==='无详情的失败');
 await page.waitForFunction(()=>document.querySelector('.job-failure')?.textContent.includes('引擎未返回错误详情'));
 const fallback=await page.locator('.job-failure').textContent();
 assert.ok(fallback.includes('重新运行'),fallback);
 checks.push('a failed job with no error message shows a fallback hint to retry');
 // 4. Completed jobs show no failure banner and no retry action.
 await page.evaluate(()=>selectJob('ok-1'));
 await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='完成的任务');
 assert.equal(await page.locator('.job-failure').count(),0);
 assert.equal(await page.locator('[data-retry]').count(),0);
 checks.push('completed jobs show no failure banner or retry action');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
