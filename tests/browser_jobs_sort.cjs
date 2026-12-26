/* Jobs table sorting: name and creation-time columns join confidence with
   cycleable sort buttons, aria-sort on the active header, and focus kept on
   the pressed header after the table re-renders. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const job=(id,name,status,createdAt,meanPlddt)=>({id,name,engine:'reference',status,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt}:null});
// API order is recency order and must be preserved as the default view.
const jobs=[
 job('js-g','Gamma 夹具','running','2026-03-01T00:00:00Z'),
 job('js-a','Alpha 夹具','failed','2026-02-01T00:00:00Z'),
 job('js-b','Beta 夹具','completed','2026-01-01T00:00:00Z',88.4)
];
const files={'js-b/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 const found=jobs.find(j=>url.pathname==='/api/jobs/'+j.id);if(found)return found;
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
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#job-search');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 const order=()=>page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]')].map(r=>r.dataset.jobId));
 const ariaSort=key=>page.evaluate(k=>[...document.querySelectorAll('#jobs-table-container thead th')].map(th=>({sort:th.getAttribute('aria-sort'),btn:th.querySelector('[data-jobs-sort]')?.dataset.jobsSort||''})).filter(h=>h.btn===k).map(h=>h.sort)[0],key);
 // 1. Name, confidence and created headers are sortable; default order is recency.
 assert.deepEqual(await order(),['js-g','js-a','js-b']);
 for(const key of ['name','confidence','created']){
  assert.equal(await page.locator(`#jobs-sort-${key}`).count(),1);
  assert.equal(await ariaSort(key),'none');
 }
 checks.push('name, confidence and created headers offer sort buttons in default recency order');
 // 2. First name click sorts ascending, marks only that header, keeps focus.
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-a','js-b','js-g']);
 assert.equal(await ariaSort('name'),'ascending');
 assert.equal(await ariaSort('confidence'),'none');
 assert.match(await page.locator('#jobs-sort-name').textContent(),/任务名称 ↑/);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'jobs-sort-name');
 assert.equal(await page.locator('#jobs-result-status').textContent(),'已按任务名称升序排序');
 const sortNameAccessible=await page.locator('#jobs-sort-name').evaluate(el=>{const c=el.cloneNode(true);c.querySelectorAll('[aria-hidden="true"]').forEach(n=>n.remove());return c.textContent.trim();});
 assert.equal(sortNameAccessible,'任务名称');
 checks.push('name ascending sorts alphabetically, sets aria-sort, keeps focus, announces the order, and hides the arrow glyph from its name');
 // 3. Second click reverses; third returns to recency.
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-g','js-b','js-a']);
 assert.equal(await ariaSort('name'),'descending');
 assert.match(await page.locator('#jobs-sort-name').textContent(),/任务名称 ↓/);
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-g','js-a','js-b']);
 assert.equal(await ariaSort('name'),'none');
 assert.equal(await page.locator('#jobs-result-status').textContent(),'已恢复任务默认顺序');
 checks.push('name sort cycles descending then back to recency');
 // 4. Created column starts newest first, then oldest first, then resets.
 await page.locator('#jobs-sort-created').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-g','js-a','js-b']);
 assert.equal(await ariaSort('created'),'descending');
 await page.locator('#jobs-sort-created').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-b','js-a','js-g']);
 assert.equal(await ariaSort('created'),'ascending');
 await page.locator('#jobs-sort-created').click();await page.waitForTimeout(150);
 assert.equal(await ariaSort('created'),'none');
 checks.push('created sort cycles newest first, oldest first, then recency');
 // 5. Confidence sort still toggles and is the only descending header while active.
 await page.locator('#jobs-sort-confidence').click();await page.waitForTimeout(150);
 assert.equal(await page.locator('#jobs-table-container thead th[aria-sort="descending"]').count(),1);
 assert.equal(await ariaSort('confidence'),'descending');
 assert.match(await page.locator('#jobs-sort-confidence').textContent(),/置信度 ↓/);
 assert.deepEqual(await order(),['js-b','js-g','js-a']);
 await page.locator('#jobs-sort-confidence').click();await page.waitForTimeout(150);
 assert.deepEqual(await order(),['js-g','js-a','js-b']);
 checks.push('confidence sort still toggles back to recency');
 // 6. The sort choice is remembered across reloads and corrupt values are ignored.
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.jobsSort')),'name-asc');
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);await page.waitForTimeout(200);
 assert.deepEqual(await order(),['js-a','js-b','js-g']);
 assert.equal(await ariaSort('name'),'ascending');
 checks.push('the selected sort persists across reload and restores the sorted rows and aria-sort');
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(100);
 await page.locator('#jobs-sort-name').click();await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.jobsSort')),null);
 assert.equal(await ariaSort('name'),'none');
 await page.evaluate(()=>localStorage.setItem('foldspace.jobsSort','bogus-value'));
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);await page.waitForTimeout(200);
 assert.deepEqual(await order(),['js-g','js-a','js-b']);
 assert.equal(await ariaSort('name'),'none');
 checks.push('returning to recency clears storage and an unknown stored sort falls back to recency');
 // Status sort: running and queued first, then failed and cancelled, completed last; one step back to recency.
 jobs.push(job('js-q','排队 夹具','queued','2026-04-01T00:00:00Z'),job('js-c','取消 夹具','cancelled','2026-03-15T00:00:00Z'));
 const extra=jobs.slice(-2),ids=()=>page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]')].map(row=>row.dataset.jobId));
 await page.evaluate(list=>{state.jobs=[...state.jobs.filter(item=>!list.some(j=>j.id===item.id)),...list];refreshJobsTable();},extra);
 await page.locator('#jobs-sort-status').click();
 assert.deepEqual(await ids(),['js-g','js-q','js-a','js-c','js-b']);
 assert.equal(await ariaSort('status'),'ascending');
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.jobsSort')),'status');
 assert.match(await page.textContent('#jobs-result-status'),/已按状态排序：运行中、排队中、失败、已取消、已完成/);
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.jobsSort),'status');
 checks.push('the status header sorts running and queued first, then failed, cancelled and completed, is stored, and keeps focus');
 await page.locator('#jobs-sort-status').click();
 assert.deepEqual(await ids(),['js-g','js-a','js-b','js-q','js-c']);
 assert.equal(await ariaSort('status'),'none');
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.jobsSort')),null);
 checks.push('pressing the status header again restores recency and clears the stored sort');
 assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(artifacts,'jobs_sort.png'),fullPage:true});
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
}catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,passed:0,pageErrors:errors}));process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
