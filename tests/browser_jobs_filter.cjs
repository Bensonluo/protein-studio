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
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/jf-1')return jobs[0];
 if(url.pathname==='/api/jobs/jf-2')return jobs[1];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
// Jobs are added to the fixture list as well as the page state, so a background
// poll that reloads /api/jobs cannot drop them mid-test.
function removeJob(page,id){const index=jobs.findIndex(job=>job.id===id);if(index>=0)jobs.splice(index,1);return page.evaluate(id=>{state.jobs=state.jobs.filter(job=>job.id!==id);refreshJobsTable();},id);}
async function addJob(page,job){jobs.push(job);await page.evaluate(j=>{state.jobs=[...state.jobs.filter(x=>x.id!==j.id),j];refreshJobsTable();},job);}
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
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===2);
 const rowCount=()=>page.evaluate(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length);
 const statusText=()=>page.evaluate(()=>document.querySelector('#jobs-result-status')?.textContent||'');
 // 1. The live status region exists and starts silent; no recovery button while rows show.
 assert.equal(await page.locator('#jobs-result-status').getAttribute('role'),'status');
 assert.equal(await statusText(),'');
 assert.equal(await page.locator('[data-clear-job-filters]').count(),0);
 checks.push('jobs view exposes an empty polite status region and no clear action while results exist');
 // 1b. Filter options show how many jobs fall in each status.
 const labels=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#job-filter option')].map(o=>[o.value,o.textContent])));
 assert.deepEqual(labels,{all:'全部状态（2）',running:'运行中（0）',queued:'排队中（0）',completed:'已完成（1）',failed:'失败（1）',cancelled:'已取消（0）'});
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
 assert.deepEqual(await page.locator('#job-filter option').evaluateAll(options=>Object.fromEntries(options.map(option=>[option.value,option.textContent]))),{all:'全部状态（4）',running:'运行中（1）',queued:'排队中（0）',completed:'已完成（2）',failed:'失败（1）',cancelled:'已取消（0）'});
 await page.locator('#job-search').fill('alpha');await page.waitForTimeout(150);
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（1）');
 assert.equal((await page.locator('#job-filter option[value="failed"]').textContent()),'失败（0）');
 await page.locator('#job-search').press('Escape');await page.waitForTimeout(150);
 assert.equal((await page.locator('#job-filter option[value="all"]').textContent()),'全部状态（4）');
 checks.push('status counts follow the search like facets');
 assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(artifacts,'jobs_filter.png'),fullPage:true});
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
}catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,passed:0,pageErrors:errors}));process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
