/* Jobs list filtering: a zero-match search or filter shows a recovery
   action that resets both controls, and a politely announced status line
   reports the result count. Fixture server only; no backend. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const jobs=[
 {id:'jf-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/jf-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}},
 {id:'jf-2',name:'Beta 夹具',engine:'reference',status:'failed',updatedAt:1,chains:[{id:'A',sequence:'AC'}],result:null}
];
const files={'jf-1/structure':read('1CRN.pdb')};
const renames=[];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/jf-1')return jobs[0];
 if(url.pathname==='/api/jobs/jf-2')return jobs[1];
 const member=jobs.find(job=>url.pathname==='/api/jobs/'+job.id);if(member)return member;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 // A task removed mid-request answers 404, as the service does.
 if(/^\/api\/jobs\/[^/]+$/.test(url.pathname))return {__status:404,error:'Task not found.'};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
// Jobs are added to the fixture list as well as the page state, so a background
// poll that reloads /api/jobs cannot drop them mid-test.
function removeJob(page,id){const index=jobs.findIndex(job=>job.id===id);if(index>=0)jobs.splice(index,1);return page.evaluate(id=>{state.jobs=state.jobs.filter(job=>job.id!==id);refreshJobsTable();},id);}
async function addJob(page,job){const index=jobs.findIndex(x=>x.id===job.id);if(index>=0)jobs.splice(index,1);jobs.push(job);await page.evaluate(j=>{state.jobs=[...state.jobs.filter(x=>x.id!==j.id),j];refreshJobsTable();},job);}
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 const deletes=[];let deleteStatus=200;
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(route.request().method()==='DELETE'){deletes.push(url.pathname);const index=jobs.findIndex(job=>'/api/jobs/'+job.id===url.pathname);if(index>=0&&deleteStatus!==409)jobs.splice(index,1);return route.fulfill({status:deleteStatus,contentType:'application/json',body:JSON.stringify(deleteStatus===200?{deleted:true}:{error:deleteStatus===404?'Task not found.':'Cancel this task and wait for the worker to stop before deleting it.'})});}
  if(route.request().method()==='POST'&&/\/api\/jobs\/[^/]+\/name$/.test(url.pathname)){renames.push({path:url.pathname,...route.request().postDataJSON()});const job=jobs.find(job=>'/api/jobs/'+job.id+'/name'===url.pathname);if(job)job.name=route.request().postDataJSON().name;return route.fulfill({contentType:'application/json',body:JSON.stringify(job||{error:'Task not found.'})});}
  if(route.request().method()==='POST'&&/\/api\/jobs\/[^/]+\/favorite$/.test(url.pathname)){const job=jobs.find(job=>'/api/jobs/'+job.id+'/favorite'===url.pathname),favorite=route.request().postDataJSON().favorite;if(job)job.favorite=favorite;return route.fulfill({contentType:'application/json',body:JSON.stringify(job||{error:'Task not found.'})});}
 if(route.request().method()==='POST'&&/\/api\/jobs\/[^/]+\/favorite$/.test(url.pathname)){const job=jobs.find(job=>'/api/jobs/'+job.id+'/favorite'===url.pathname),favorite=route.request().postDataJSON().favorite;if(job)job.favorite=favorite;return route.fulfill({contentType:'application/json',body:JSON.stringify(job||{error:'Task not found.'})});}
 if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  const body=payload(url);return route.fulfill({status:body?.__status||200,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#job-search');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===2);
 const rowCount=()=>page.evaluate(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length);
 const statusText=()=>page.evaluate(()=>document.querySelector('#jobs-result-status')?.textContent||'');
 // 1. The live status region exists and reports the count from the moment the list opens; no recovery button while rows show.
 assert.equal(await page.locator('#jobs-result-status').getAttribute('role'),'status');
 assert.equal(await statusText(),'任务列表：2 个任务');
 assert.equal(await page.locator('[data-clear-job-filters]').count(),0);
 checks.push('jobs view exposes a polite status region with the task count and no clear action while results exist');
 // 1b. Filter options show how many jobs fall in each status.
 const labels=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#job-filter option')].map(o=>[o.value,o.textContent])));
 assert.deepEqual(labels,{all:'全部状态（2）',favorite:'已收藏（0）',running:'运行中（0）',queued:'排队中（0）',completed:'已完成（1）',failed:'失败（1）',cancelled:'已取消（0）'});
 checks.push('status filter options show accurate per-status counts');
 // 2. Typing a query narrows rows and announces the count.
 await page.locator('#job-search').fill('alpha');await page.waitForTimeout(150);
 assert.equal(await rowCount(),1);
 assert.equal(await statusText(),'筛选结果：1 个任务');
 assert.equal(await page.locator('#export-jobs-csv').isEnabled(),true);
 // Surrounding spaces are ignored, matching the trim used by the highlighter.
 await page.locator('#job-search').fill('  Alpha  ');await page.waitForTimeout(150);
 assert.equal(await rowCount(),1);
 assert.deepEqual(await page.locator('#jobs-table-container mark.search-hit').allTextContents(),['Alpha']);
 await page.locator('#job-search').fill('alpha');await page.waitForTimeout(150);
 checks.push('search narrows the table, trims surrounding spaces, and announces 筛选结果：1 个任务');
 // 3. A query with no match shows the empty message and clear action.
 await page.locator('#job-search').fill('zzz');await page.waitForTimeout(150);
 assert.equal(await rowCount(),0);
 assert.match(await page.locator('#jobs-table-container').textContent(),/没有符合当前搜索与筛选条件的任务/);
 assert.equal(await page.locator('[data-clear-job-filters]').count(),1);
 assert.equal(await statusText(),'筛选结果：0 个任务');
 assert.equal(await page.locator('#export-jobs-csv').isDisabled(),true);
 assert.equal(await page.locator('#export-jobs').isDisabled(),true);
 assert.equal(await page.locator('#export-jobs-csv').getAttribute('title'),'暂无可导出的任务');
 checks.push('zero matches show a plain message, a clear action, announce 0 results, and disable both exports');
 // 4. Clearing resets search, filter, rows, status and returns focus to search.
 await page.locator('#job-filter').selectOption('failed');await page.waitForTimeout(120);
 assert.equal(await rowCount(),0);
 await page.locator('[data-clear-job-filters]').click();await page.waitForTimeout(150);
 assert.equal(await rowCount(),2);
 assert.equal(await page.inputValue('#job-search'),'');
 assert.equal(await page.inputValue('#job-filter'),'all');
 assert.equal(await statusText(),'任务列表：2 个任务');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'job-search');
 assert.equal(await page.locator('[data-clear-job-filters]').count(),0);
 assert.equal(await page.locator('#export-jobs-csv').isEnabled(),true);
 assert.equal(await page.locator('#export-jobs').isEnabled(),true);
 checks.push('clear resets search and status filter, restores both rows, and focuses search');
 // 5. A status filter alone can also reach the recovery state.
 await page.locator('#job-filter').selectOption('completed');await page.waitForTimeout(150);
 assert.equal(await rowCount(),1);
 assert.equal(await page.locator('[data-clear-job-filters]').count(),0);
 await page.locator('#job-search').fill('beta');await page.waitForTimeout(150);
 assert.equal(await rowCount(),0);
 assert.equal(await page.locator('[data-clear-job-filters]').count(),1);
 checks.push('status filter and search combine without losing the recovery action');
 // 6. Counts refresh when the job list changes (polling path).
 await addJob(page,{id:'jf-3',name:'Gamma 夹具',engine:'reference',status:'running',updatedAt:3,chains:[],result:null});
 await page.waitForTimeout(120);
 // Counts are scoped to the search ("beta" here), and still refresh on change.
 assert.equal(await page.locator('#job-search').inputValue(),'beta');
 assert.equal((await page.locator('#job-filter option[value="running"]').textContent()),'运行中（0）');
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（1）');
 await addJob(page,{id:'jf-4',name:'beta delta',engine:'reference',status:'running',updatedAt:5,chains:[],result:null});
 await page.waitForTimeout(120);
 assert.equal((await page.locator('#job-filter option[value="running"]').textContent()),'运行中（1）');
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（2）');
 await removeJob(page,'jf-4');
 checks.push('status counts refresh when jobs change');
 // 7. Escape in a non-empty search clears the query and restores every row.
 await page.locator('[data-clear-job-filters]').click();await page.waitForTimeout(150);
 await page.locator('#job-search').fill('alpha');await page.waitForTimeout(150);
 assert.equal(await page.locator('#job-search').getAttribute('type'),'search');
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(150);
 assert.equal(await page.inputValue('#job-search'),'');
 assert.equal(await rowCount(),3);
 assert.equal(await statusText(),'任务列表：3 个任务');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'job-search');
 checks.push('search is a native search input and Escape clears it in place');
 // 8. Matching text is highlighted in the job name, ID and engine cells; markup stays escaped.
 await page.locator('#job-search').fill('beta');await page.waitForTimeout(150);
 assert.equal(await rowCount(),1);
 assert.deepEqual(await page.locator('#jobs-table-container mark.search-hit').allTextContents(),['Beta']);
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(120);
 await page.locator('#job-search').fill('参考');await page.waitForTimeout(150);
 assert.equal(await rowCount(),3);
 assert.deepEqual(await page.locator('#jobs-table-container mark.search-hit').allTextContents(),['参考','参考','参考']);
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(120);
 await addJob(page,{id:'jf-x',name:'<img src=x onerror=window.__xss=1> 夹具',engine:'reference',status:'completed',updatedAt:4,chains:[],result:null});
 await page.locator('#job-search').fill('img');await page.waitForTimeout(150);
 assert.equal(await page.locator('#jobs-table-container img').count(),0);
 assert.equal(await page.locator('#jobs-table-container mark.search-hit').textContent(),'img');
 assert.equal(await page.evaluate(()=>window.__xss),undefined);
 checks.push('search matches are highlighted in place and HTML in job names stays escaped');
 // 10. Space-separated terms combine with AND (GitHub/Linear list search convention).
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(120);
 await page.locator('#job-search').fill('  ALPHA   参考 ');await page.waitForTimeout(150);
 assert.equal(await rowCount(),1);
 assert.equal(await page.locator('#jobs-table-container tbody tr').first().getAttribute('data-job-id'),'jf-1');
 assert.deepEqual(await page.locator('#jobs-table-container mark.search-hit').allTextContents(),['Alpha','参考']);
 await page.locator('#job-search').fill('alpha beta');await page.waitForTimeout(150);
 assert.equal(await rowCount(),0);
 assert.equal(await page.locator('#jobs-table-container [data-clear-job-filters]').count(),1);
 await page.locator('#job-search').fill('alpha zzz-no-such-term');await page.waitForTimeout(150);
 assert.equal(await rowCount(),0);
 assert.match(await page.locator('#jobs-table-container .jobs-empty').textContent(),/没有任务包含「zzz-no-such-term」/);
 assert.doesNotMatch(await page.locator('#jobs-table-container .jobs-empty').textContent(),/没有任务包含「alpha」/);
 await page.locator('#job-search').fill('a.');await page.waitForTimeout(150);
 assert.equal(await page.locator('#jobs-table-container mark.search-hit').count(),0);
 await page.locator('#job-search').fill(' 失败 ');await page.waitForTimeout(150);
 const failedIds=await page.evaluate(()=>state.jobs.filter(j=>j.status==='failed').map(j=>j.id).sort());
 assert.ok(failedIds.length>0);
 assert.deepEqual(await page.locator('#jobs-table-container tbody tr').evaluateAll(rows=>rows.map(r=>r.dataset.jobId).sort()),failedIds);
 assert.match(await page.locator('#job-search').getAttribute('title'),/空格分隔/);
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(120);
 checks.push('search matches the Chinese status label and the tooltip explains multi-term search');
 checks.push('space-separated terms match with AND, highlight each term, and are treated literally');
 // 11. Status counts are facet counts: they describe the jobs matching the
 // search, so the reader can see which statuses the search leaves.
 assert.equal(await page.locator('#job-search').inputValue(),'');
 await page.locator('#job-search').fill('参考');await page.waitForTimeout(150);
 assert.deepEqual(await page.locator('#job-filter option').evaluateAll(options=>Object.fromEntries(options.map(option=>[option.value,option.textContent]))),{all:'全部状态（4）',favorite:'已收藏（0）',running:'运行中（1）',queued:'排队中（0）',completed:'已完成（2）',failed:'失败（1）',cancelled:'已取消（0）'});
 await page.locator('#job-search').fill('alpha');await page.waitForTimeout(150);
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（1）');
 assert.equal((await page.locator('#job-filter option[value="failed"]').textContent()),'失败（0）');
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(150);
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（4）');
 checks.push('status counts follow the search like facets');
 // 9. Deleting a task asks on the spot, can be kept, and removes it from the list.
 await page.locator('#job-search').fill('');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length>0);const rowsBefore=await rowCount();
 await page.evaluate(()=>selectJob('jf-2'));
 await page.waitForSelector('[data-delete="jf-2"]');
 await page.locator('[data-delete="jf-2"]').click();
 const confirm=page.locator('.job-delete-confirm');
 assert.equal(await confirm.isVisible(),true);assert.match(await confirm.textContent(),/Beta 夹具/);assert.match(await confirm.textContent(),/无法恢复/);assert.equal(await page.locator('[data-delete="jf-2"]').isVisible(),false);
 await page.locator('[data-delete-keep]').click();
 assert.equal(await confirm.count(),0);assert.equal(await page.locator('[data-delete="jf-2"]').isVisible(),true);assert.deepEqual(deletes,[]);
 await page.locator('[data-delete="jf-2"]').click();
 const deleted=page.waitForResponse(r=>r.request().method()==='DELETE');
 await page.locator('[data-delete-confirm]').click();await deleted;
 await page.waitForFunction(()=>!document.querySelector('#jobs-table-container tbody tr[data-job-id="jf-2"]'));
 assert.deepEqual(deletes,['/api/jobs/jf-2']);
 await page.waitForFunction(()=>/已删除任务/.test(document.querySelector('#toast-container').textContent));
 assert.equal(await page.evaluate(()=>state.jobs.length),rowsBefore-1);
 assert.notEqual(await page.evaluate(()=>state.selectedId),'jf-2');assert.ok(await page.locator('.job-detail-bar strong').count());
 checks.push('deleting a task asks for confirmation with its name, can be kept, and removes it from the list');
 // 10. A task removed elsewhere is reported as gone; a running one keeps the question and explains why.
 deleteStatus=404;
 await page.evaluate(()=>selectJob('jf-1'));
 await page.waitForSelector('[data-delete="jf-1"]');
 await page.locator('[data-delete="jf-1"]').click();
 const gone=page.waitForResponse(r=>r.request().method()==='DELETE');
 await page.locator('[data-delete-confirm]').click();await gone;
 await page.waitForFunction(()=>!document.querySelector('.job-delete-confirm')&&/已不在任务列表中/.test(document.querySelector('#toast-container').textContent));
 assert.equal(await page.locator('.toast.error').count(),0);assert.notEqual(await page.evaluate(()=>state.selectedId),'jf-1');
 deleteStatus=409;
 await page.evaluate(()=>selectJob('jf-x'));
 await page.waitForSelector('[data-delete="jf-x"]');
 await page.locator('[data-delete="jf-x"]').click();
 const refused=page.waitForResponse(r=>r.request().method()==='DELETE');
 await page.locator('[data-delete-confirm]').click();await refused;
 await page.waitForSelector('.toast.error');
 assert.match(await page.locator('.toast.error').last().textContent(),/任务仍在运行/);assert.doesNotMatch(await page.locator('.toast.error').last().textContent(),/worker/);
 await page.waitForFunction(()=>{const b=document.querySelector('[data-delete-confirm]');return b&&!b.disabled&&b.textContent==='确认删除';});
 assert.equal(await page.locator('.job-delete-confirm').count(),1);assert.equal(await page.evaluate(()=>state.jobs.length),rowsBefore-2);
 await page.locator('[data-delete-keep]').click();
 assert.equal(await page.locator('.job-delete-confirm').count(),0);
 deleteStatus=200;
 checks.push('a task removed elsewhere is reported as gone, and a running task keeps the question with a plain reason');
 // 11. Renaming happens in place: Enter saves, Escape keeps the old name, an empty name is refused.
 // The refused delete above still removed the task from the fixture list; put it back.
 deleteStatus=200;
 await addJob(page,{id:'jf-x',name:'<img src=x onerror=window.__xss=1> 夹具',engine:'reference',status:'completed',updatedAt:4,chains:[],result:null});
 await page.evaluate(()=>selectJob('jf-x'));
 await page.waitForSelector('[data-rename="jf-x"]');
 await page.locator('[data-rename="jf-x"]').click();
 const renameInput=page.locator('.job-rename-input');
 assert.equal(await renameInput.count(),1);assert.equal(await renameInput.inputValue(),jobs.find(job=>job.id==='jf-x').name);
 await renameInput.fill('改名后的任务');await renameInput.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='改名后的任务');
 assert.match(await page.title(),/改名后的任务/);
 assert.deepEqual(renames.map(r=>r.path),['/api/jobs/jf-x/name']);assert.deepEqual(renames[0],{path:'/api/jobs/jf-x/name',name:'改名后的任务'});
 assert.equal(await page.locator('.job-rename').count(),0);
 assert.equal(await page.evaluate(()=>state.jobs.find(job=>job.id==='jf-x').name),'改名后的任务');
 assert.match(await page.locator('.job-detail-bar strong').textContent(),/改名后的任务/);
 await page.locator('[data-rename="jf-x"]').click();
 await page.locator('.job-rename-input').fill('不会保存');await page.locator('.job-rename-input').press('Escape');
 assert.equal(await page.locator('.job-rename').count(),0);assert.equal(renames.length,1);assert.match(await page.locator('.job-detail-bar strong').textContent(),/改名后的任务/);
 await page.locator('[data-rename="jf-x"]').click();
 await page.locator('.job-rename-input').fill('   ');await page.locator('[data-rename-save]').click();
 await page.waitForSelector('.toast.error');
 assert.equal(renames.length,1);assert.equal(await page.locator('.job-rename').count(),1);
 await page.locator('[data-rename-keep]').click();
 checks.push('renaming a task happens in place: Enter saves, Escape keeps the old name, an empty name is refused');
 // 12. The task list renames in place too, without opening the task.
 await page.evaluate(()=>navigate('jobs'));
 await page.waitForSelector('[data-rename-row="jf-x"]');
 const selectedBefore=await page.evaluate(()=>state.selectedId);
 await page.locator('[data-rename-row="jf-x"]').click();
 assert.equal(await page.evaluate(()=>state.view),'jobs');
 await page.locator('.job-rename-input').fill('列表里改名');await page.locator('.job-rename-input').press('Enter');
 await page.waitForFunction(()=>document.querySelector('#jobs-table-container tr[data-job-id="jf-x"] .job-name')?.textContent==='列表里改名');
 assert.equal(renames.length,2);assert.equal(await page.locator('.job-rename').count(),0);
 assert.equal(await page.evaluate(()=>state.view),'jobs');assert.equal(await page.evaluate(()=>state.selectedId),selectedBefore);
 assert.match(await page.title(),/任务队列/);assert.doesNotMatch(await page.title(),/列表里改名/);
 await page.screenshot({path:path.join(artifacts,'jobs_filter_renamed.png'),fullPage:true});
 checks.push('the task list renames a task in place without opening it, and the tab keeps the list title');
 // 13. The task list deletes in place too: the question names the task, can be kept, and stays in the list.
 deleteStatus=200;
 assert.equal(await page.locator('[data-delete-row="jf-3"]').count(),0);
 await page.locator('[data-delete-row="jf-x"]').click();
 const listConfirm=page.locator('#jobs-table-container .job-delete-confirm');
 assert.equal(await listConfirm.count(),1);assert.match(await listConfirm.textContent(),/列表里改名/);assert.match(await listConfirm.textContent(),/无法恢复/);
 await page.keyboard.press('Escape');
 assert.equal(await listConfirm.count(),0);assert.equal(deletes.length,3);
 await page.locator('[data-delete-row="jf-x"]').click();
 await page.locator('[data-delete-confirm]').click();
 await page.waitForFunction(()=>!document.querySelector('#jobs-table-container tr[data-job-id="jf-x"]'));
 assert.deepEqual(deletes.slice(-1),['/api/jobs/jf-x']);
 assert.equal(await page.evaluate(()=>state.view),'jobs');assert.equal(await page.evaluate(()=>state.selectedId),null);
 assert.equal(await page.locator('[data-delete-row]').count(),0);
 checks.push('the task list asks before deleting a task, can keep it with Escape, and removes the row without leaving the list');
 // 14. Ticking rows selects tasks for one action; select-all covers the listed rows.
 await addJob(page,{id:'jf-5',name:'批量甲',engine:'reference',status:'completed',updatedAt:6,chains:[],result:null});
 await addJob(page,{id:'jf-6',name:'批量乙',engine:'reference',status:'failed',updatedAt:7,chains:[],result:null});
 await page.waitForSelector('[data-select-job="jf-6"]');
 const viewBefore=await page.evaluate(()=>state.view);
 assert.equal(await page.locator('.jobs-bulk').count(),0);
 await page.locator('[data-select-job="jf-5"]').check();
 await page.locator('[data-select-job="jf-6"]').check();
 assert.equal(await page.evaluate(()=>state.view),viewBefore);
 assert.match(await page.locator('.jobs-bulk').textContent(),/已选 2 个任务/);
 // Shift-click ticks the rows from the last one ticked to this one, and clears them the same way.
 await page.locator('[data-select-job="jf-5"]').uncheck();await page.locator('[data-select-job="jf-6"]').uncheck();
 await page.locator('[data-select-job="jf-3"]').check();
 await page.locator('[data-select-job="jf-6"]').click({modifiers:['Shift']});
 assert.match(await page.locator('.jobs-bulk').textContent(),/已选 3 个任务/);
 assert.equal(await page.locator('#jobs-select-all').isChecked(),true);
 await page.locator('[data-select-job="jf-6"]').click({modifiers:['Shift']});
 assert.equal(await page.locator('.jobs-bulk').count(),0);assert.equal(await page.locator('[data-select-job="jf-3"]').isChecked(),false);
 await page.locator('[data-select-job="jf-5"]').check();
 await page.locator('[data-select-job="jf-6"]').check();
 await page.screenshot({path:path.join(artifacts,'jobs_filter_selection.png'),fullPage:true});
 await page.setViewportSize({width:720,height:900});
 // The window resize re-hydrates the scroll regions a moment later; wait for the redraw instead of a fixed pause.
 await page.locator('.jobs-bulk').waitFor({state:'visible'});await page.waitForTimeout(250);
 const firstTick=await page.locator('[data-select-job="jf-5"]').boundingBox();
 assert.ok(firstTick&&firstTick.x>=0&&firstTick.x+firstTick.width<=720,'first tick box is on screen on a narrow window');
 assert.equal(await page.locator('.jobs-bulk').isVisible(),true);
 const openButton=await page.locator('tr[data-job-id="jf-6"] .row-open').boundingBox();
 assert.ok(openButton&&openButton.x+openButton.width<=720,'row actions stay in reach on a narrow window');
 await page.screenshot({path:path.join(artifacts,'jobs_filter_selection_narrow.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.waitForTimeout(250);
 assert.equal(await page.locator('#jobs-select-all').evaluate(el=>el.indeterminate),true);
 const deletesBefore=deletes.length;
 await page.locator('[data-bulk-delete]').click();
 await page.locator('.jobs-bulk .job-delete-confirm').waitFor();
 assert.match(await page.locator('.jobs-bulk .job-delete-confirm').textContent(),/删除所选的 2 个任务及其结果文件\？无法恢复/);
 await page.locator('.jobs-bulk [data-delete-keep]').click();
 assert.equal(deletes.length,deletesBefore);assert.equal(await page.locator('.jobs-bulk').count(),1);
 await page.locator('[data-bulk-delete]').click();
 await page.locator('[data-bulk-confirm]').click();
 await page.waitForFunction(()=>!document.querySelector('tr[data-job-id="jf-5"]')&&!document.querySelector('tr[data-job-id="jf-6"]'));
 assert.deepEqual(deletes.slice(deletesBefore).sort(),['/api/jobs/jf-5','/api/jobs/jf-6']);
 await page.waitForFunction(()=>/已删除 2 个任务/.test(document.querySelector('#toast-container').textContent));
 assert.equal(await page.locator('.jobs-bulk').count(),0);
 // A running task stays, is named with the reason, and keeps its tick.
 await page.locator('#jobs-select-all').check();
 assert.match(await page.locator('.jobs-bulk').textContent(),/已选 1 个任务/);
 deleteStatus=409;
 await page.locator('[data-bulk-delete]').click();
 await page.locator('[data-bulk-confirm]').click();
 await page.waitForFunction(()=>/未删除/.test(document.querySelector('#toast-container').textContent));
 const refusedToast=await page.locator('.toast.error').last().textContent();
 assert.match(refusedToast,/有 1 个任务未删除/);assert.match(refusedToast,/任务仍在运行/);assert.match(refusedToast,/Gamma 夹具/);
 assert.equal(await page.locator('tr[data-job-id="jf-3"]').count(),1);
 assert.doesNotMatch(await page.locator('#toast-container').textContent(),/已删除 0 个任务/);assert.match(await page.locator('#content').textContent(),/勾选任务可批量删除/);
 assert.match(await page.locator('.jobs-bulk').textContent(),/已选 1 个任务/);
 await page.locator('[data-bulk-clear]').click();
 assert.equal(await page.locator('.jobs-bulk').count(),0);assert.equal(await page.locator('[data-select-job="jf-3"]').isChecked(),false);
 deleteStatus=200;
 checks.push('ticking rows selects tasks for one action: one question names the count, tasks that stay are named with the reason');
  // No refresh in flight may report a task that was just deleted as an error.
 assert.doesNotMatch(await page.locator('#toast-container').textContent(),/Task not found/);assert.equal(await page.locator('#connection-dot.off').count(),0);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(artifacts,'jobs_filter.png'),fullPage:true});
 // Favoriting (the star in Gmail, GitHub and Jira): one click marks, one click clears, and the filter narrows to marked tasks.
 {
  await page.evaluate(()=>navigate('jobs'));
  const star=id=>page.locator(`[data-favorite-row="${id}"]`),favoriteCount=()=>page.locator('#job-filter option[value="favorite"]').textContent();
  await star('jf-3').click();
  await page.waitForFunction(()=>/已收藏（1）/.test(document.querySelector('#job-filter option[value="favorite"]')?.textContent));
  assert.equal(await star('jf-3').getAttribute('aria-pressed'),'true');
  await page.locator('#job-filter').selectOption('favorite');
  assert.deepEqual(await page.locator('#jobs-table-container [data-job-id]').evaluateAll(els=>els.map(el=>el.dataset.jobId)),['jf-3']);
  await page.locator('#job-filter').selectOption('all');
  assert.equal(await star('jf-3').getAttribute('aria-pressed'),'true');
  await star('jf-3').click();
  await page.waitForFunction(()=>/已收藏（0）/.test(document.querySelector('#job-filter option[value="favorite"]')?.textContent));
  assert.equal(await star('jf-3').getAttribute('aria-pressed'),'false');
  await page.locator('#job-filter').selectOption('favorite');
  assert.equal(await page.locator('#jobs-table-container [data-job-id]').count(),0);
  assert.match(await page.locator('.jobs-empty').textContent(),/没有符合当前搜索与筛选条件的任务/);
  await page.locator('.jobs-empty [data-clear-job-filters]').click();
  assert.equal(await page.locator('#job-filter').inputValue(),'all');
  assert.equal(await page.locator('#jobs-table-container [data-job-id]').count(),jobs.length);
 }
 // Returning to the task list keeps the last task selected, so a link back to
 // that same task (pasted link, browser Back) still has to open it.
 for(const how of ['goto','back']){
  await page.evaluate(id=>{location.hash='job/'+id;},'jf-3');
  await page.locator('[data-favorite-bar="jf-3"]').waitFor({timeout:10000});
  assert.equal(await page.locator('.job-detail-bar strong').textContent(),'Gamma 夹具');
  if(how==='goto'){
   await page.locator('[data-favorite-bar="jf-3"]').click();
   await page.waitForFunction(()=>document.querySelector('[data-favorite-bar="jf-3"]')?.textContent==='取消收藏');
   assert.equal(await page.locator('[data-favorite-bar="jf-3"]').getAttribute('aria-pressed'),'true');
   await page.evaluate(()=>navigate('jobs'));
   await page.waitForFunction(()=>document.querySelector('[data-favorite-row="jf-3"]')?.getAttribute('aria-pressed')==='true');
   await page.evaluate(()=>history.back());
  }
 }
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
}catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,passed:0,pageErrors:errors}));process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
