/* Saved views for the task list, as Linear's views and Gmail's saved searches
   work: a search, filter and sort get a name, live in this browser, sit above
   the list as chips, and open again in one press. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const job=(id,name,status,createdAt,meanPlddt)=>({id,name,engine:'reference',status,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt}:null});
const jobs=[job('vw-c','Gamma 夹具','failed','2026-03-01T00:00:00Z'),job('vw-b','Beta 夹具','completed','2026-02-01T00:00:00Z',88.4),job('vw-a','Alpha 夹具','completed','2026-01-01T00:00:00Z',70.2)];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 const found=jobs.find(j=>url.pathname===`/api/jobs/${j.id}`);if(found)return found;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
const ids=page=>page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]')].map(r=>r.dataset.jobId));
const chips=page=>page.evaluate(()=>[...document.querySelectorAll('.job-views [data-job-view]')].map(b=>[b.textContent,b.getAttribute('aria-pressed')]));
(async()=>{
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 const base='http://127.0.0.1:'+server.address().port+'/';
 await page.goto(base+'#jobs',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 // 1. There is nothing to save while the list is unfiltered.
 assert.equal(await page.locator('#save-job-view').isDisabled(),true);checks.push('nothing can be saved while the list shows everything');
 await page.locator('#job-search').fill('夹具');await page.waitForFunction(()=>location.hash==='#jobs?q=%E5%A4%B9%E5%85%B7'&&!document.querySelector('#save-job-view').disabled);
 assert.equal(await page.locator('#save-job-view').isEnabled(),true,'typing alone makes the list saveable');checks.push('typing alone makes the list saveable');
 await page.locator('#job-search').fill('');await page.waitForFunction(()=>document.querySelector('#save-job-view').disabled);checks.push('clearing the search disables saving again');
 // 2. A filtered and sorted list is saved under a name, and the chip marks itself current.
 await page.locator('#job-search').fill('夹具');await page.locator('#job-filter').selectOption('completed');
 await page.locator('[data-jobs-sort="confidence"]').click();await page.waitForFunction(()=>location.hash.includes('sort='));
 const hash=new URL(page.url()).hash;assert.deepEqual(await ids(page),['vw-b','vw-a']);
 assert.equal(await page.locator('#save-job-view').isEnabled(),true);await page.locator('#save-job-view').click();
const name=page.locator('.job-view-name');assert.equal(await name.evaluate(el=>document.activeElement===el),true,'the name field takes the focus');checks.push('saving opens a name field with the focus');
 await page.locator('.job-view-name').press('Enter');
 assert.equal(await page.locator('.job-view-name').getAttribute('aria-invalid'),'true','an empty name is refused');checks.push('an empty name is refused');
 await name.fill('完成的夹具');await page.locator('[data-view-save]').click();
 await page.waitForFunction(()=>document.querySelectorAll('.job-views [data-job-view]').length===1);
 assert.deepEqual(await chips(page),[['完成的夹具','true']]);checks.push('the view is saved and its chip marks itself current');
 assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('foldspace.jobViews'))),[{name:'完成的夹具',query:new URL(page.url()).hash.split('?')[1]}]);checks.push('the view stores the search, filter and sort');
 assert.equal(await page.locator('.job-views [data-job-view]').evaluate(el=>document.activeElement===el),true,'focus moves to the new chip');checks.push('focus moves to the new chip');
 // 3. It survives a reload, and applies in one press from another list.
 await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('.job-views [data-job-view]').length===1&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===2);
 await page.locator('#job-search').fill('zz');await page.waitForFunction(()=>location.hash.startsWith('#jobs?q=zz')&&document.querySelector('[data-clear-job-filters]'));
 await page.locator('[data-clear-job-filters]').click();await page.waitForFunction(()=>location.hash==='#jobs?sort=confidence'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 assert.deepEqual(await chips(page),[['完成的夹具','false']]);
 await page.locator('[data-job-view="0"]').click();
 await page.waitForFunction(()=>document.querySelector('#job-search').value==='夹具'&&document.querySelector('#job-filter').value==='completed'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===2);
 assert.deepEqual(await ids(page),['vw-b','vw-a']);assert.equal(new URL(page.url()).hash,hash);checks.push('a saved view reopens its list after a reload');
 // 4. Back leaves the view, as with any list address.
 await page.goBack();await page.waitForFunction(()=>location.hash==='#jobs?sort=confidence'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);checks.push('back leaves the view');
 // 5. Cancel closes the name field without saving.
 await page.locator('#job-filter').selectOption('failed');await page.waitForFunction(()=>document.querySelector('#job-filter').value==='failed');
 await page.locator('#save-job-view').click();await page.locator('.job-view-name').fill('不要保存');await page.locator('[data-view-keep]').click();
 assert.equal(await page.locator('.job-views [data-job-view]').count(),1);assert.equal(await page.locator('#save-job-view').isVisible(),true);checks.push('cancel closes the name field without saving');
 // 6. A second view is added, and either can be removed with the focus staying in the row.
 await page.locator('#save-job-view').click();await page.locator('.job-view-name').fill('失败的');await page.locator('.job-view-name').press('Enter');
 await page.waitForFunction(()=>document.querySelectorAll('.job-views [data-job-view]').length===2);
 await page.locator('[data-job-view-remove="0"]').click();await page.waitForFunction(()=>document.querySelectorAll('.job-views [data-job-view]').length===1);
 assert.deepEqual(await chips(page),[['失败的','true']]);
 assert.equal(await page.locator('[data-job-view="0"]').evaluate(el=>document.activeElement===el),true,'focus stays on the next chip');checks.push('a view can be removed and the focus stays in the row');
 // 7. Corrupted storage does not break the list.
 await page.evaluate(()=>localStorage.setItem('foldspace.jobViews','{"broken":'));
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length>0);
 assert.equal(await page.locator('.job-views [data-job-view]').count(),0);checks.push('corrupted storage does not break the list');
 // 8. The help mentions saved views.
 await page.locator('#help-button').click();await page.locator('#help-dialog[open]').waitFor();
 assert.match(await page.locator('#help-dialog').textContent(),/保存当前视图/);await page.keyboard.press('Escape');checks.push('the help mentions saved views');
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);process.exitCode=1;}
})().finally(async()=>{await browser?.close();server.close();});
