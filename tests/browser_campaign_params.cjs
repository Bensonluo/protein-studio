/* Campaign form parameter validation: duplicate or too many seeds and
   out-of-range sample counts are rejected before any campaign is created, the
   offending field takes focus with aria-invalid/aria-describedby, and valid
   values reach POST /api/campaigns with the chosen settings. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];let postCount=0,lastBody=null;
const jobs=[{id:'cp-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/cp-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/cp-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [{id:'cf-db',name:'ColabFold DB',engine:'colabfold',ready:true,campaignCapability:{available:true}}];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[{id:'reference',engine:'reference',available:true,staged:true},{id:'colabfold',engine:'colabfold',available:true,staged:true}],predictionMode:'local'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
async function submitExpectError(page,text,fieldId){
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(t=>document.querySelector('#campaign-form-error').textContent.includes(t),text);
 await page.waitForFunction(f=>document.activeElement?.id===f,fieldId);
 return page.evaluate(fieldId=>{const f=document.querySelector('#'+fieldId);return {active:document.activeElement.id,invalid:f.getAttribute('aria-invalid'),describedby:f.getAttribute('aria-describedby'),error:document.querySelector('#campaign-form-error').textContent};},fieldId);
}
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/cp-1/structure')return route.fulfill({contentType:'text/plain',body:fs.readFileSync(path.join(projectRoot,'fixtures','1CRN.pdb'),'utf8')});
  if(url.pathname==='/api/campaigns'&&req.method()==='POST'){
   postCount++;try{lastBody=JSON.parse(req.postData()||'{}');}catch{}
   return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'找不到兼容的在线节点，请检查执行位置与引擎配置'})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#campaign-form');
 await page.waitForFunction(()=>[...document.querySelectorAll('#campaign-engine option')].some(o=>o.value==='colabfold'));
 await page.locator('#campaign-name').fill('参数批次');
 await page.locator('#campaign-file').setInputFiles({name:'candidates.fasta',mimeType:'text/plain',buffer:Buffer.from('>candidate\nACDE\n')});
 // 1. Duplicate seeds are rejected before creating a campaign.
 await page.locator('#campaign-seeds').fill('1, 2, 2');
 let r=await submitExpectError(page,'随机种子不能重复','campaign-seeds');
 assert.equal(r.active,'campaign-seeds');assert.equal(r.invalid,'true');assert.ok((r.describedby||'').split(/\s+/).includes('campaign-form-error'));
 assert.equal(postCount,0);
 checks.push('duplicate campaign seeds are rejected client-side and focus the seeds field');
 // 2. More than 20 seeds are rejected with the count named.
 await page.locator('#campaign-seeds').fill(Array.from({length:21},(_,i)=>String(i+1)).join(','));
 r=await submitExpectError(page,'随机种子最多 20 个','campaign-seeds');
 assert.equal(r.active,'campaign-seeds');assert.ok(r.error.includes('当前为 21 个'),r.error);assert.equal(postCount,0);
 checks.push('more than 20 campaign seeds are rejected with the count named');
 // 3. Out-of-range sample count focuses the samples field.
 await page.locator('#campaign-seeds').fill('1, 2');
 await page.locator('#campaign-samples').fill('21');
 r=await submitExpectError(page,'每种子采样数需为 1–20 的整数','campaign-samples');
 assert.equal(r.active,'campaign-samples');assert.equal(r.invalid,'true');assert.ok((r.describedby||'').split(/\s+/).includes('campaign-form-error'));
 await page.locator('#campaign-samples').fill('0');
 r=await submitExpectError(page,'每种子采样数需为 1–20 的整数','campaign-samples');
 assert.equal(r.active,'campaign-samples');assert.equal(postCount,0);
 checks.push('out-of-range campaign sample counts are rejected and focus the samples field');
 // 4. ColabFold caps samples at its engine maximum (5), and valid values pass on to the next check.
 await page.locator('#campaign-samples').fill('1');
 await page.locator('#campaign-engine').selectOption('colabfold');
 await page.locator('#campaign-samples').fill('6');
 r=await submitExpectError(page,'每种子采样数需为 1–5 的整数','campaign-samples');
 assert.equal(r.active,'campaign-samples');assert.equal(postCount,0);
 await page.locator('#campaign-samples').dispatchEvent('input');
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent==='');
 assert.equal(await page.locator('#campaign-samples').getAttribute('aria-invalid'),null);
 await page.locator('#campaign-samples').fill('5');
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('数据库配置'));
 checks.push('the campaign sample cap follows the selected engine (ColabFold 1-5) and valid values pass validation');
 // 5. With a ready database the campaign is posted with the validated settings.
 await page.locator('#campaign-database').selectOption('cf-db');
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('找不到兼容的在线节点'));
 assert.equal(postCount,1);
 assert.equal(lastBody.engine,'colabfold');
 assert.equal(lastBody.databaseProfile,'cf-db');
 assert.deepEqual(lastBody.settings.seeds,[1,2]);
 assert.equal(lastBody.settings.numSamples,5);
 checks.push('valid campaign settings reach POST /api/campaigns with the chosen seeds and sample count');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
