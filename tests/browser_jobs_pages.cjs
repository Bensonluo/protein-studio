/* A long task list opens with the first 50 rows and grows through the
   show-more control. Search, sort and export still cover every task, and a
   new search or sort starts again from the first page. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
// 120 finished tasks in recency order.
const jobs=Array.from({length:120},(_,i)=>{const id='pg-'+String(i+1).padStart(3,'0'),day=String(6-Math.floor(i/24)).padStart(2,'0'),hour=String(23-i%24).padStart(2,'0');
 return {id,name:'Task '+String(i+1).padStart(3,'0'),engine:'reference',status:'completed',createdAt:`2026-01-${day}T${hour}:00:00Z`,updatedAt:`2026-01-${day}T${hour}:10:00Z`,chains:[{id:'A',sequence:'A'}],result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt:80+(i%10)}};});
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
const rows=page=>page.locator('#jobs-table-container tbody tr[data-job-id]').count();
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 const page=await browser.newPage({acceptDownloads:true});page.on('pageerror',error=>errors.push(String(error)));
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 await page.goto('http://localhost:'+server.address().port+'/#jobs');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length>0);
 // 1: the first 50 rows open the list, newest first, and the count is honest.
 assert.equal(await rows(page),50,'the list opens with 50 rows');checks.push('the list opens with 50 rows');
 assert.equal(await page.locator('#jobs-table-container tbody tr[data-job-id]').first().getAttribute('data-job-id'),'pg-001','the newest task is first');checks.push('the newest task is first');
 assert.equal(await page.locator('[data-jobs-more]').innerText(),'显示更多（还有 70 个）');checks.push('show more says how many remain');
 assert.match(await page.locator('#jobs-result-status').textContent(),/前 50 个，共 120 个任务/);checks.push('screen readers hear how many of the tasks are shown');
 // 2: each press adds 50, and the control leaves when every task is shown.
 const more=page.locator('[data-jobs-more]');await more.focus();await page.keyboard.press('Enter');
 assert.equal(await rows(page),100);assert.equal(await page.locator('[data-jobs-more]').evaluate(el=>el===document.activeElement),true,'focus stays on the control after the redraw');checks.push('focus stays on the control after the redraw');
 await page.keyboard.press('Enter');assert.equal(await rows(page),120);assert.equal(await page.locator('[data-jobs-more]').count(),0);checks.push('the control leaves once every task is shown');
 // 3: search covers tasks beyond the first page.
 await page.locator('#job-search').fill('Task 117');await page.waitForFunction(()=>document.querySelector('#job-search')?.value==='Task 117'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.equal(await page.locator('#jobs-table-container tbody tr[data-job-id]').getAttribute('data-job-id'),'pg-117','a task outside the first page is found');checks.push('a task outside the first page is found');
 await page.locator('#job-filter').selectOption('failed');assert.equal(await rows(page),0);checks.push('the status filter still empties the list');
 await page.locator('#job-filter').selectOption('all');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.equal(await page.locator('#jobs-table-container tbody tr[data-job-id]').getAttribute('data-job-id'),'pg-117','the search survives a filter change');checks.push('the search survives a filter change');
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===50);
 // 4: sorting starts from the first page of the new order.
 await page.locator('[data-jobs-sort="name"]').click();
 assert.equal(await rows(page),50);assert.equal(await page.locator('#jobs-table-container tbody tr[data-job-id]').first().getAttribute('data-job-id'),'pg-001','sorting by name starts from its first page');checks.push('sorting by name starts from its first page');
 // 5: export covers all 120 tasks, not the 50 on screen.
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#export-jobs-csv').click()]);
 const text=fs.readFileSync(await download.path(),'utf8');assert.equal(text.trim().split('\n').length,121,'the CSV holds a header and 120 tasks');checks.push('the CSV holds a header and 120 tasks');
 // 6: only one task row is in the tab order and the control is reachable.
 assert.equal(await page.locator('#jobs-table-container tbody tr[tabindex="0"]').count(),1);checks.push('one task row is in the tab order');
 // 7: a short list has no control.
 await page.locator('#job-search').fill('Task 012');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1&&document.querySelectorAll('[data-jobs-more]').length===0);
 assert.equal(await page.locator('[data-jobs-more]').count(),0);checks.push('a short list has no control');
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
