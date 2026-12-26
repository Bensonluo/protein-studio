/* 2-4 ticked tasks compare side by side, as MLflow's compare-runs table does:
   a column per task, the best of each confidence score marked, collapse keeps
   the selection, and more than four compare the first four. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const job=(id,name,engine,status,createdAt,favorite=false)=>({id,name,engine,status,favorite,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt:85}:null,error:status==='failed'?'显存不足':null});
const jobs=[
 job('cq-a1','激酶 Alpha','reference','completed','2026-03-02T00:00:00Z'),
 job('cq-a2','激酶 Beta','alphafold3','failed','2026-02-02T00:00:00Z'),
 job('cq-b1','受体 Gamma','alphafold3','running','2026-01-02T00:00:00Z'),
 job('cq-c1','Alpha Delta','reference','completed','2025-12-02T00:00:00Z'),
 job('cq-d1','Alpha Epsilon','reference','cancelled','2025-11-02T00:00:00Z')
];
jobs[0].result.ptm=0.8;jobs[0].startedAt='2026-03-02T00:00:10Z';
Object.assign(jobs[3].result,{meanPlddt:92,ptm:0.55,iptm:0.7,sequenceLength:123});
jobs[0].finishedAt='2026-03-02T00:02:40Z';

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
(async()=>{
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/api/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`);
 await page.waitForSelector('#jobs-table-container tbody tr[data-job-id]');
 const panel=page.locator('.job-compare'),bar=page.locator('.jobs-bulk');
 const tick=async id=>{await page.locator(`tr[data-job-id="${id}"] input[type="checkbox"]`).check();};
 const cell=(row,col)=>page.locator('.job-compare tbody tr').nth(row).locator('th,td').nth(col).textContent();
 // 1. Nothing ticked: no comparison is offered.
 assert.equal(await bar.count(),0);checks.push('nothing is offered before tasks are ticked');
 // 2. Two ticked tasks offer a comparison; each task is a column.
 await tick('cq-a1');await tick('cq-a2');
 await page.waitForSelector('[data-bulk-compare]');assert.equal(await panel.count(),0);
 await page.locator('[data-bulk-compare]').click();await page.waitForSelector('.job-compare');
 assert.deepEqual(await page.locator('.job-compare thead th').allTextContents(),['指标','激酶 Alpha ↗','激酶 Beta ↗']);
 assert.equal(await page.locator('[data-bulk-compare]').getAttribute('aria-pressed'),'true');checks.push('two ticked tasks open a comparison with a column each');
 // 3. A task without a score shows a dash; a failed task shows why.
 assert.equal(await cell(3,2),'—');assert.equal(await cell(8,2),'显存不足');checks.push('a task without a score shows a dash and a failed task shows its reason');
 // 4. Four ticked tasks: the best score in a row is marked.
 await tick('cq-b1');await tick('cq-c1');
 assert.deepEqual((await page.locator('.job-compare thead th').allTextContents()).slice(1),['激酶 Alpha ↗','激酶 Beta ↗','受体 Gamma ↗','Alpha Delta ↗']);
 assert.deepEqual((await page.locator('.job-compare-best').allTextContents()).map(t=>t.trim()),['92.0 最高','0.80 最高','0.70 最高']);checks.push('the best score in each row is marked, one per row');
 assert.deepEqual((await page.locator('.job-compare tbody th').allTextContents()).map(t=>t.trim()).slice(3,6),['平均 pLDDT','pTM','ipTM']);
 assert.match(await cell(4,1),/0\.80/);assert.equal(await cell(4,4).then(t=>t.trim()),'0.55');assert.equal(await cell(5,1).then(t=>t.trim()),'—');assert.equal(await cell(2,4),'123');checks.push('scores and lengths read for the tasks that have them');
 assert.match(await cell(6,1),/2 分 30 秒/);checks.push('time taken comes from the task stamps');
 // 5. Collapsing keeps the ticked tasks; clearing drops both.
 await page.locator('[data-compare-close]').click();await page.waitForSelector('.job-compare',{state:'detached'});
 assert.match(await bar.textContent(),/已选 4 个任务/);assert.equal(await page.locator('[data-bulk-compare]').getAttribute('aria-pressed'),'false');checks.push('collapsing the comparison keeps the ticked tasks');
 await page.locator('[data-bulk-clear]').click();await page.waitForSelector('.jobs-bulk',{state:'detached'});checks.push('clearing the selection removes the bar');
 // 6. More tasks than one comparison shows: the first four ticked are compared and the title says so.
 await page.locator('#jobs-select-all').check();await page.waitForSelector('.jobs-bulk');
 assert.match(await page.locator('[data-bulk-compare]').getAttribute('title'),/显示最先勾选的 4 个/);
 await page.locator('[data-bulk-compare]').click();await page.waitForSelector('.job-compare');
 assert.match(await page.locator('.job-compare h3').textContent(),/对比最先勾选的 4 个任务（已选 5 个/);
 assert.equal(await page.locator('.job-compare thead th').count(),5);assert.equal(await page.locator('.job-compare-hint').textContent(),'表格可左右滑动，查看其余任务');assert.deepEqual((await page.locator('.job-compare thead th').allTextContents()).slice(1).map(t=>t.trim()),['激酶 Alpha ↗','激酶 Beta ↗','受体 Gamma ↗','Alpha Delta ↗']);checks.push('five ticked tasks compare the first four, and the title says so');
 // 6b. A column head opens its task.
 await page.locator('.job-compare-open').nth(1).click();
 await page.waitForFunction(()=>location.hash==='#job/cq-a2'&&document.querySelector('[data-step-task]'));
 assert.ok((await page.title()).includes('激酶 Beta'));checks.push('a column head opens its task page');
 await page.goBack();await page.waitForSelector('.job-compare');
 // 7. A narrow screen keeps the comparison readable by scrolling sideways inside its table.
 await page.setViewportSize({width:390,height:844});
 const fits=await page.evaluate(()=>{const p=document.querySelector('.job-compare');return document.documentElement.scrollWidth<=window.innerWidth+1&&p.getBoundingClientRect().right<=window.innerWidth+1;});
 assert.ok(fits,'the comparison stays inside a 390px screen');checks.push('the comparison fits a 390px screen without widening the page');
 await page.locator('.job-compare').screenshot({path:'/tmp/ps-compare-narrow.png'});
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);process.exitCode=1;}
})().finally(async()=>{await browser?.close();server.close();});
