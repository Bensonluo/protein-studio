/* Campaign form validation errors: invalid seeds mark and focus the seeds
   field, editing clears the invalid state, and a server-side failure with no
   owning field moves focus to the alert summary. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[{id:'ce-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/ce-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/ce-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/campaigns/ce-batch')return {id:'ce-batch',name:'夹具批次',engine:'reference',status:'paused',totalItems:0,counts:{},settings:{}};
 if(url.pathname.startsWith('/api/campaigns/ce-batch/items'))return {items:[],total:0};
 if(url.pathname==='/api/databases')return [];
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
  if(url.pathname==='/api/campaigns'&&req.method()==='POST')return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'找不到兼容的在线节点，请检查执行位置与引擎配置'})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#campaign-form');
 assert.equal(await page.locator('#campaign-form-error').getAttribute('role'),'alert');
 assert.equal(await page.locator('#campaign-form-error').getAttribute('tabindex'),'-1');
 // 0. Required fields (novalidate): missing file and missing name report through the alert and focus the field.
 assert.equal(await page.locator('#campaign-form').getAttribute('novalidate'),'');
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('请选择要导入'));
 await page.waitForFunction(()=>document.activeElement.id==='campaign-file');
 let req=await page.evaluate(()=>({invalid:document.querySelector('#campaign-file').getAttribute('aria-invalid'),describedby:document.querySelector('#campaign-file').getAttribute('aria-describedby')}));
 assert.equal(req.invalid,'true');assert.ok((req.describedby||'').includes('campaign-form-error'));
 await page.locator('#campaign-file').setInputFiles({name:'candidates.fasta',mimeType:'text/plain',buffer:Buffer.from('>candidate\nACDE\n')});
 await page.waitForTimeout(80);
 assert.equal(await page.locator('#campaign-form-error').textContent(),'');
 await page.locator('#campaign-name').fill('   ');
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('请填写批次名称'));
 await page.waitForFunction(()=>document.activeElement.id==='campaign-name');
 assert.equal(await page.locator('#campaign-name').getAttribute('aria-invalid'),'true');
 await page.locator('#campaign-name').fill('夹具批次');await page.waitForTimeout(80);
 assert.equal(await page.locator('#campaign-form-error').textContent(),'');
 checks.push('missing file and blank campaign name report through the alert, focus the field, and clear on edit');
 // 1. Invalid seeds: the seeds field takes focus and is tied to the alert.
 await page.locator('#campaign-seeds').fill('abc');
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('种子'));
 await page.waitForFunction(()=>document.activeElement.id==='campaign-seeds');
 const invalid=await page.evaluate(()=>({active:document.activeElement.id,error:document.querySelector('#campaign-form-error').textContent,exists:!!document.querySelector('#campaign-seeds'),invalid:document.querySelector('#campaign-seeds').getAttribute('aria-invalid'),describedby:document.querySelector('#campaign-seeds').getAttribute('aria-describedby')}));
 assert.equal(invalid.active,'campaign-seeds');assert.equal(invalid.invalid,'true');assert.ok((invalid.describedby||'').split(/\s+/).includes('campaign-form-error'));
 checks.push('invalid campaign seeds focus the field and tie it to the alert via aria-invalid and aria-describedby');
 // 2. Editing the field clears the error state.
 await page.locator('#campaign-seeds').fill('1');await page.waitForTimeout(100);
 const cleared=await page.evaluate(()=>({invalid:document.querySelector('#campaign-seeds').getAttribute('aria-invalid'),describedby:document.querySelector('#campaign-seeds').getAttribute('aria-describedby'),error:document.querySelector('#campaign-form-error').textContent}));
 assert.deepEqual(cleared,{invalid:null,describedby:null,error:''});
 checks.push('editing the invalid seeds field clears the error state');
 // 3. Backend failure: focus moves to the alert summary instead of a field.
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('找不到兼容的在线节点'));
 const api=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelectorAll('#campaign-form [aria-invalid="true"]').length}));
 assert.equal(api.active,'campaign-form-error');assert.equal(api.invalid,0);
 checks.push('a backend campaign failure moves focus to the alert summary');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
