/* Job form validation errors: the alert summary is focusable, the offending
   field is marked aria-invalid and tied to the message with aria-describedby,
   focus moves to the field (or the summary for API errors), editing clears the
   invalid state, and reopening the dialog starts clean. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
let server,browser;const checks=[],errors=[];let rejectSubmit=false;
const jobs=[{id:'fe-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/fe-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',name:'参考结构',available:true},{id:'alphafold3',name:'AlphaFold 3',available:true}],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'泛素示例',chains:[{id:'A',sequence:'MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG'}]};
 if(url.pathname==='/api/jobs'&&url.search==='')return jobs;
 if(url.pathname==='/api/jobs/fe-1')return jobs[0];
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
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/fe-1/structure')return route.fulfill({contentType:'text/plain',body:read('1CRN.pdb')});
  if(url.pathname==='/api/jobs'&&req.method()==='POST'){
   if(rejectSubmit)return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'队列已满，请稍后重试'})});
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'fe-2',name:'新任务',engine:'reference',status:'queued',chains:[{id:'A',sequence:'MQ'}],result:null})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');
 await page.waitForFunction(()=>document.querySelector('#sequence-input').value.includes('MQIFVK'));
 await page.locator('[data-engine="alphafold3"]').click();
 assert.equal(await page.locator('#form-error').getAttribute('role'),'alert');
 assert.equal(await page.locator('#form-error').getAttribute('tabindex'),'-1');
 // 1. Invalid seeds: message names the field, field is tied to it and focused.
 await page.locator('#job-seeds').fill('abc');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('随机种子'));
 const seeds=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#job-seeds').getAttribute('aria-invalid'),describedby:document.querySelector('#job-seeds').getAttribute('aria-describedby')}));
 assert.equal(seeds.active,'job-seeds');
 assert.equal(seeds.invalid,'true');
 assert.ok((seeds.describedby||'').split(/\s+/).includes('form-error'));
 checks.push('invalid seeds focus the field and tie it to the alert via aria-invalid and aria-describedby');
 // 2. Editing the invalid field clears the error state.
 await page.locator('#job-seeds').fill('1');await page.waitForTimeout(80);
 const cleared=await page.evaluate(()=>({invalid:document.querySelector('#job-seeds').getAttribute('aria-invalid'),describedby:document.querySelector('#job-seeds').getAttribute('aria-describedby'),error:document.querySelector('#form-error').textContent}));
 assert.deepEqual(cleared,{invalid:null,describedby:null,error:''});
 checks.push('editing the invalid field clears aria-invalid, aria-describedby and the alert text');
 // 3. Invalid FASTA: the sequence field takes focus and the invalid state.
 await page.locator('#sequence-input').fill('MKTAY\n>Chain_A\nMKTAY');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('FASTA'));
 const seq=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid'),describedby:document.querySelector('#sequence-input').getAttribute('aria-describedby')}));
 assert.equal(seq.active,'sequence-input');assert.equal(seq.invalid,'true');assert.ok((seq.describedby||'').includes('form-error'));
 checks.push('invalid FASTA focuses the sequence field with aria-invalid');
 // Restore a valid sequence.
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK');
 await page.locator('#job-seeds').fill('1');
 // 4. Backend error: focus moves to the alert summary itself.
 rejectSubmit=true;
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('队列已满'));
 const api=await page.evaluate(()=>({active:document.activeElement.id,error:document.querySelector('#form-error').textContent,invalid:document.querySelectorAll('#job-form [aria-invalid="true"]').length}));
 assert.equal(api.active,'form-error');assert.equal(api.error,'队列已满，请稍后重试');assert.equal(api.invalid,0);
 checks.push('a backend error with no owning field moves focus to the alert summary');
 // 5. Reopening the dialog starts with a clean error state.
 await page.locator('#job-dialog [data-close-dialog]').first().click();
 await page.waitForFunction(()=>!document.querySelector('#job-dialog').open);
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');await page.waitForTimeout(120);
 const fresh=await page.evaluate(()=>({error:document.querySelector('#form-error').textContent,invalid:document.querySelectorAll('#job-form [aria-invalid="true"]').length,describedby:document.querySelector('#sequence-input').getAttribute('aria-describedby')}));
 assert.deepEqual(fresh,{error:'',invalid:0,describedby:null});
 checks.push('reopening the dialog clears the previous error and invalid markers');
 // 5b. Required fields use the same summary instead of native browser bubbles: the form is novalidate and each empty field is named and focused.
 assert.equal(await page.locator('#job-form').getAttribute('novalidate'),'');
 await page.locator('#job-name').fill('');await page.locator('#sequence-input').fill('');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('任务名称'));
 let missing=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#job-name').getAttribute('aria-invalid')}));
 assert.deepEqual(missing,{active:'job-name',invalid:'true'});
 await page.locator('#job-name').fill('新任务');await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('蛋白序列'));
 missing=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid'),nameInvalid:document.querySelector('#job-name').getAttribute('aria-invalid')}));
 assert.deepEqual(missing,{active:'sequence-input',invalid:'true',nameInvalid:null});
 checks.push('empty required fields report through the alert summary and focus each field instead of native bubbles');
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK');await page.locator('#job-seeds').fill('1');
 // 5c. A submission in flight may be dismissed: the reader can keep working
 // elsewhere. If it then fails, the dialog comes back with the error, because
 // the error would otherwise be written into a closed dialog and never seen.
 let releaseSubmit,releaseSubmit2,gateReject=false,posts=0;const gate=new Promise(r=>{releaseSubmit=r;}),gate2=new Promise(r=>{releaseSubmit2=r;});
 await page.route('**/api/jobs',async route=>{
  if(route.request().method()!=='POST')return route.fallback();
  const wait=posts++===0?gate:gate2;await wait;
  if(gateReject)return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'队列已满，请稍后重试'})});
  return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'fe-2',name:'新任务',engine:'reference',status:'queued',chains:[{id:'A',sequence:'MQ'}],result:null})});
 });
 gateReject=true;
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#job-form').getAttribute('aria-busy')==='true');
 assert.equal(await page.locator('#submit-job-button').isDisabled(),true);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('#job-dialog').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#toast-container .toast').count(),0);
 assert.equal(await page.locator('#pending-request').isVisible(),true);
 assert.match(await page.locator('#pending-request').textContent(),/提交/);
 assert.equal(await page.evaluate(()=>state.submitting),true);
 releaseSubmit();
 await page.waitForFunction(()=>document.querySelector('#job-dialog').open&&document.querySelector('#form-error').textContent.includes('队列已满'));
 assert.equal(await page.locator('#job-form').getAttribute('aria-busy'),null);
 assert.equal(await page.evaluate(()=>state.submitting),false);
 assert.equal(await page.locator('#pending-request').isVisible(),false);
 checks.push('Escape dismisses a dialog while its submission is in flight and only the top-bar marker reports it (no duplicate toast)');
 checks.push('a dismissed submission that fails brings the dialog back with its error');

 // 6. A dismissed submission that succeeds stays closed: the job is recorded
 // and the toast confirms it.
 gateReject=false;
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#job-form').getAttribute('aria-busy')==='true');
 await page.locator('#job-dialog [data-close-dialog]').first().click();
 assert.equal(await page.locator('#job-dialog').evaluate(el=>el.open),false);
 releaseSubmit2();
 await page.waitForFunction(()=>!state.submitting);
 assert.equal(await page.locator('#job-dialog').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#form-error').textContent(),'');
 assert.match(await page.locator('#toast-container').textContent(),/任务已提交/);
 assert.equal(await page.evaluate(()=>state.submitting),false);
 checks.push('a dismissed submission that succeeds stays closed and confirms with a toast');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
