/* A task page offers previous and next in the order the task list shows, as
   Linear moves between issues with J and K. The steps follow the current
   search, filter and sort; a task outside the list has no steps. Fixture
   server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const pdb='ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 91.00           C\nEND\n';
const job=(id,name,status,createdAt,meanPlddt)=>({id,name,engine:'reference',status,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt}:null});
const jobs=[job('st-1','Alpha 任务','completed','2026-03-03T00:00:00Z',90),job('st-2','Beta 任务','completed','2026-03-02T00:00:00Z',70),job('st-3','Gamma 任务','completed','2026-03-01T00:00:00Z',80)];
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
const state=page=>page.evaluate(()=>[document.querySelector('.job-detail-bar strong')?.textContent,document.querySelector('.task-step-position')?.textContent||null,location.hash]);
const wait=name=>page=>page.waitForFunction(n=>document.querySelector('.job-detail-bar strong')?.textContent===n&&!!document.querySelector('.task-stepper, .job-detail-bar'),name);
(async()=>{
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',route=>{const u=new URL(route.request().url());if(/^\/api\/jobs\/[^/]+\/structure$/.test(u.pathname))return route.fulfill({contentType:'text/plain',body:pdb});return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(u))});});
 const base='http://127.0.0.1:'+server.address().port+'/';
 await page.goto(base+'#jobs',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 // 1. The first task in list order is 1 / 3 with no previous task.
 await page.locator('[data-open-row="st-1"]').click();await wait('Alpha 任务')(page);
 assert.deepEqual(await state(page),['Alpha 任务','1 / 3','#job/st-1']);checks.push('a task page shows its place in the list');
 assert.equal(await page.locator('[data-step-task="-1"]').isDisabled(),true);assert.equal(await page.locator('[data-step-task="1"]').isEnabled(),true);checks.push('the first task has no previous task');
 assert.match(await page.locator('[data-step-task="1"]').getAttribute('title'),/Beta 任务/,'the next button names the next task');checks.push('the next button names the next task');
 // 2. Next moves through the list order and the address follows.
 await page.locator('[data-step-task="1"]').click();await wait('Beta 任务')(page);
 assert.equal(new URL(page.url()).hash,'#job/st-2');checks.push('next opens the following task and the address follows');
 assert.equal(await page.locator('[data-step-task="-1"]').isEnabled(),true);assert.equal(await page.locator('[data-step-task="1"]').isEnabled(),true);checks.push('a middle task has both steps');
 // 3. J and K do the same from the keyboard.
 await page.keyboard.press('j');await wait('Gamma 任务')(page);
 await page.keyboard.press('k');await wait('Beta 任务')(page);checks.push('J and K step to the next and previous task');
 await page.keyboard.press('j');await wait('Gamma 任务')(page);
 assert.equal(await page.locator('[data-step-task="1"]').isDisabled(),true);checks.push('the last task has no next task');
 // 4. The steps follow the list's current filter.
 await page.goto(base+'#jobs?status=completed&q=Gamma',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 await page.locator('[data-open-row="st-3"]').click();await wait('Gamma 任务')(page);
 assert.equal(await page.locator('.task-stepper').count(),0,'a single matching task offers no steps');checks.push('a single matching task offers no steps');
 // 5. A task outside the current list offers no steps.
 await page.goto(base+'#job/st-1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='Alpha 任务');
 assert.equal(await page.locator('.task-stepper').count(),0);checks.push('a task outside the current list offers no steps');
 // 6. Steps follow the sort: by confidence, the low one is first.
 await page.goto(base+'#jobs?sort=confidence',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#jobs-table-container tbody tr[data-job-id]')?.dataset.jobId==='st-1'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 await page.locator('[data-open-row="st-2"]').click();await wait('Beta 任务')(page);
 assert.equal(await page.locator('.task-step-position').textContent(),'3 / 3');assert.equal(await page.locator('[data-step-task="1"]').isDisabled(),true);
 assert.match(await page.locator('[data-step-task="-1"]').getAttribute('title'),/Gamma 任务/);checks.push('the steps follow the sort');
 // 7. The help lists the keys.
 await page.locator('#help-button').click();await page.locator('#help-dialog[open]').waitFor();
 assert.match(await page.locator('#help-dialog').textContent(),/J（下一个）和 K（上一个）/);await page.keyboard.press('Escape');checks.push('the help lists the keys');
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);process.exitCode=1;}
})().finally(async()=>{await browser?.close();server.close();});
