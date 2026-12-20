/* Jobs empty state: with no jobs at all the table explains how to start and
   offers a primary "new job" action that opens the submission dialog. Fixture
   server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return [];
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'Example',chains:[{id:'A',sequence:'ACDEFGHIK'}]};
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
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  // The startup auto-seed POST is refused so the workspace stays empty.
  if(url.pathname==='/api/jobs'&&route.request().method()==='POST')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic auto-seed unavailable'})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#jobs-table-container .jobs-empty');
 // 1. With no jobs the table explains how to start instead of saying "no matches".
 const empty=await page.locator('#jobs-table-container .jobs-empty').textContent();
 assert.ok(empty.includes('还没有任务'),empty);
 assert.ok(empty.includes('导入结构'),empty);
 assert.equal(await page.locator('#export-jobs-csv').isDisabled(),true);
 assert.equal(await page.locator('#export-jobs').isDisabled(),true);
 checks.push('an empty job list explains how to start instead of showing a no-match message');
 // 2. The primary action opens the new job dialog and focuses the name field.
 await page.locator('[data-empty-new-job]').click();
 await page.waitForFunction(()=>document.querySelector('#job-dialog')?.open===true);
 await page.waitForFunction(()=>document.activeElement?.id==='job-name');
 checks.push('the empty-state action opens the new job dialog with focus on the job name');
 // 3. After closing, the empty state stays and its action can be used again.
 await page.locator('#job-dialog [data-close-dialog]').first().click();
 await page.waitForFunction(()=>document.querySelector('#job-dialog')?.open===false);
 await page.locator('[data-empty-new-job]').click();
 await page.waitForFunction(()=>document.querySelector('#job-dialog')?.open===true);
 checks.push('closing and reopening from the empty state works repeatedly');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
