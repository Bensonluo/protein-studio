/* The task list keeps its search, status filter and sort in the address, as
   GitHub keeps list filters in the query string. A filtered list can be
   bookmarked and reopened, filter and sort changes add history entries, and
   typing replaces the current one. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const job=(id,name,status,createdAt,meanPlddt)=>({id,name,engine:'reference',status,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt}:null});
const jobs=[job('ul-c','Gamma 夹具','failed','2026-03-01T00:00:00Z'),job('ul-b','Beta 参考夹具','completed','2026-02-01T00:00:00Z',88.4),job('ul-a','Alpha 参考夹具','failed','2026-01-01T00:00:00Z')];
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
(async()=>{
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',route=>{const u=new URL(route.request().url());if(/^\/api\/jobs\/[^/]+\/structure$/.test(u.pathname))return route.fulfill({contentType:'text/plain',body:'ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 91.00           C\nEND\n'});return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(u))});});
 const base='http://127.0.0.1:'+server.address().port+'/';
 await page.goto(base+'#jobs',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 // 1. Typing puts the search in the address without adding history entries.
 const settled=async hash=>{await page.waitForFunction(h=>location.hash===h,hash);}
 await page.locator('#job-search').fill('参考');await settled('#jobs?q=%E5%8F%82%E8%80%83');
 assert.equal(new URL(page.url()).hash,'#jobs?q=%E5%8F%82%E8%80%83');checks.push('typing puts the search in the address');
 assert.equal(await page.evaluate(()=>history.length),2,'typing does not add history entries');checks.push('typing does not add history entries');
 // 2. Picking a filter adds an entry.
 await page.locator('#job-filter').selectOption('failed');await settled('#jobs?q=%E5%8F%82%E8%80%83&status=failed');
 assert.deepEqual(await ids(page),['ul-c','ul-a']);checks.push('the filter joins the search in the address');
 // 3. Sorting joins too.
 await page.locator('[data-jobs-sort="name"]').click();await settled('#jobs?q=%E5%8F%82%E8%80%83&status=failed&sort=name-asc');
 assert.deepEqual(await ids(page),['ul-a','ul-c']);checks.push('the sort joins the address');
 // 4. Back steps through the sort, then the filter, each restoring its list.
 await page.goBack();await page.waitForFunction(()=>location.hash==='#jobs?q=%E5%8F%82%E8%80%83&status=failed');
 await page.waitForFunction(()=>document.querySelector('[data-jobs-sort="name"]')?.getAttribute('aria-sort')!=='ascending');
 await page.goBack();await page.waitForFunction(()=>location.hash==='#jobs?q=%E5%8F%82%E8%80%83');
 await page.waitForFunction(()=>document.querySelector('#job-filter')?.value==='all');
 assert.deepEqual(await ids(page),['ul-c','ul-b','ul-a']);checks.push('back steps through the filter and restores the list');
 await page.evaluate(()=>{location.hash='jobs';});await page.waitForFunction(()=>location.hash==='#jobs');
 await page.waitForFunction(()=>document.querySelector('#job-search')?.value===''&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 assert.equal(new URL(page.url()).hash,'#jobs');checks.push('the plain address shows the whole list');
 assert.equal(await page.locator('#jobs-result-status').textContent(),'任务列表：3 个任务');checks.push('the status line matches the list');
 // 5. A shared address opens the same list after a reload.
 await page.goto(base+'#jobs?q=%E5%8F%82%E8%80%83&status=completed&sort=name-desc',{waitUntil:'domcontentloaded'});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#job-search')?.value==='参考'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.deepEqual(await ids(page),['ul-b']);
 assert.equal(await page.locator('#job-filter').inputValue(),'completed');checks.push('a shared address reopens the same list');
 // 6. Unknown values fall back to the whole list instead of an empty one.
 await page.goto(base+'#jobs?q=Alpha&status=nope&sort=nope',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#job-search')?.value==='Alpha'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.equal(await page.locator('#job-filter').inputValue(),'all');assert.deepEqual(await ids(page),['ul-a']);checks.push('unknown filter and sort fall back to the whole list');
 // 7. Clearing the filters clears the address.
 await page.locator('#job-search').fill('zz');await page.waitForFunction(()=>document.querySelector('[data-clear-job-filters]'));
 await page.locator('[data-clear-job-filters]').click();
 await page.waitForFunction(()=>location.hash==='#jobs'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 checks.push('clearing the filters clears the address');
 // 8. Leaving and returning to the list keeps the search and the focus where typing left it.
 await page.locator('#job-search').fill('Alpha');await page.locator('.nav-item[data-view="sources"]').click();
 await page.waitForFunction(()=>location.hash==='#sources');
 await page.locator('.nav-item[data-view="jobs"]').click();
 await page.waitForFunction(()=>location.hash==='#jobs'&&document.querySelector('#job-search')?.value==='Alpha');
 assert.deepEqual(await ids(page),['ul-a']);await page.locator('#job-search').press('End');await page.keyboard.type(' 参考');
 await page.waitForFunction(()=>location.hash==='#jobs?q=Alpha+%E5%8F%82%E8%80%83'&&document.querySelector('#jobs-result-status').textContent==='筛选结果：1 个任务');
 assert.deepEqual(await ids(page),['ul-a']);checks.push('returning to the list keeps its search, and typing goes on from there');
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);process.exitCode=1;}
})().finally(async()=>{await browser?.close();server.close();});
