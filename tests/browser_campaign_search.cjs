/* Batch targets are searched on the server by name or target id: the request
   carries q, Enter asks at once, typing asks after a pause, a late reply to
   older words is dropped, the search combines with the stage filter, and an
   empty result names the words. Isolated static server and stubbed API only. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const root=path.resolve(__dirname,'..');
const checks=[],errors=[],asked=[];let browser,server,slowReady=false;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const campaigns=[{id:'ux-alpha',name:'Alpha · 固定靶标筛选',engine:'reference',status:'active',sealed:false,totalItems:5,counts:{ready:1,failed:1,completed:1},settings:{}}];
const job={id:'initial',name:'UI fixture',engine:'reference',status:'queued',chains:[]};
const items=[['ready','ux-alpha ready target','ready'],['failed','ux-alpha failed target','failed'],['done','ux-alpha delivered target','completed'],['T004','kinase gamma','completed'],['T005','Kinase delta 50%','completed']]
 .map(([targetId,name,stage],n)=>({id:'ux-alpha-'+n,targetId,name,stage,sequenceLength:4,attempt:1}));
async function response(url,method){
 if(url.pathname==='/api/health')return {data:{status:'ok'}};if(url.pathname==='/api/system')return {data:{engines:[]}};if(url.pathname==='/api/jobs')return {data:[job]};if(url.pathname==='/api/jobs/initial')return {data:job};
 if(url.pathname==='/api/campaigns')return {data:campaigns};if(url.pathname==='/api/databases')return {data:[]};if(url.pathname==='/api/cluster')return {data:{nodes:[],batches:[],transfers:[],events:[]}};if(url.pathname==='/api/pipeline/config')return {data:{prepWorkers:2,gpuWorkers:1,readyCap:64,capabilities:[]}};
 const p=url.pathname.split('/').filter(Boolean);
 if(p[1]==='campaigns'&&p[3]==='items'){
  const q=url.searchParams.get('q'),stage=url.searchParams.get('stage');asked.push({q,stage});
  if(q==='ready'&&slowReady){slowReady=false;await pause(700);}
  let rows=items;if(stage)rows=rows.filter(i=>i.stage===stage);
  // The stub keeps only what the server's LIKE would keep: case-insensitive, % is literal.
  if(q)rows=rows.filter(i=>[i.targetId,i.name].some(v=>String(v).toLowerCase().includes(q.toLowerCase())));
  return {data:{items:rows,total:rows.length}};
 }
 if(p[1]==='campaigns')return {data:campaigns.find(c=>c.id===p[2])};
 throw new Error('Unexpected API '+url.pathname);
}
const waitIdle=page=>page.waitForFunction(()=>!batchState.loading&&!batchState.refreshQueued);
(async()=>{
 try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{try{const url=new URL(route.request().url()),out=await response(url,route.request().method(),route.request().postData());await route.fulfill({status:out.status||200,contentType:'application/json',body:JSON.stringify(out.data)});}catch(e){errors.push(String(e));await route.abort();}});
 await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>batchState.loaded&&state.job);await page.selectOption('#campaign-select','ux-alpha');await waitIdle(page);
 const search=page.locator('#campaign-target-search'),names=()=>page.locator('.campaign-target-link').allTextContents();
 // 1. The box sits with the stage and sort controls and starts empty, with every target listed.
 asked.length=0;
 assert.equal(await search.inputValue(),'');assert.equal(await page.locator('.campaign-target-search').evaluate(el=>el.closest('.campaign-list-controls')!==null),true);
 assert.equal((await names()).length,5);checks.push('the target search sits with the stage and sort controls and starts empty');
 // 2. Typing asks after a pause, the request carries q, and focus and caret stay in the box.
 await search.fill('gamma');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===1);
 assert.deepEqual(asked.at(-1),{q:'gamma',stage:null});assert.deepEqual(await names(),['kinase gamma']);checks.push('typing asks the server with q and lists the matching targets');
 assert.equal(await search.evaluate(el=>document.activeElement===el),true);assert.equal(await search.inputValue(),'gamma');checks.push('focus and the typed words stay in the box across the redraw');
 assert.match(await page.locator('.batch-items .panel-footer').textContent(),/共 1 项/);checks.push('the count under the table counts the matches');
 // 3. The words are kept when the list is redrawn for another reason.
 await page.evaluate(()=>renderCampaignMonitorRegion());assert.equal(await search.inputValue(),'gamma');assert.equal(await search.evaluate(el=>document.activeElement===el),true);checks.push('a redraw keeps the search and the focus in it');
 // 4. Case does not matter and a percent sign is an ordinary character.
 await search.fill('KIN');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===2);assert.deepEqual(await names(),['kinase gamma','Kinase delta 50%']);
 await search.fill('50%');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===1);assert.deepEqual(await names(),['Kinase delta 50%']);checks.push('the search ignores case and treats % as an ordinary character');
 // 5. Enter asks at once, without the pause.
 asked.length=0;await search.fill('ready');await pause(400);asked.length=0;const startedAt=Date.now();await search.press('Enter');for(let i=0;i<100&&!asked.length;i++)await pause(10);const elapsed=Date.now()-startedAt;
 for(let i=0;i<100&&!asked.length;i++)await pause(10);
 assert.ok(asked.length,'Enter sent the request');assert.ok(elapsed<280,`Enter waited ${elapsed} ms`);assert.deepEqual(asked.at(-1),{q:'ready',stage:null});
 await waitIdle(page);assert.deepEqual(await names(),['ux-alpha ready target']);checks.push('Enter asks at once, before the typing pause ends');
 // 6. A late reply to older words does not replace the newer result.
 slowReady=true;asked.length=0;await search.fill('ready');await search.fill('gamma');await page.waitForFunction(()=>batchState.page.total===1);
 await pause(900);await waitIdle(page);assert.deepEqual(await names(),['kinase gamma']);assert.equal(await search.inputValue(),'gamma');checks.push('a delayed reply to older words is dropped');
 // 7. The search combines with the stage filter.
 await page.selectOption('#campaign-stage-filter','failed');await waitIdle(page);
 assert.deepEqual(asked.at(-1),{q:'gamma',stage:'failed'});assert.match(await page.locator('.campaign-table-empty').textContent(),/没有名称或 ID 包含「gamma」的目标/);checks.push('the search combines with the stage filter and an empty result names the words');
 await search.fill('target');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===1);assert.deepEqual(await names(),['ux-alpha failed target']);checks.push('a matching target appears under the stage filter');
 // 8. Clearing the box brings the list back.
 await search.fill('');for(let i=0;i<500&&asked.at(-1).q==='target';i++)await pause(10);await waitIdle(page);
 assert.equal(asked.at(-1).q,null);assert.equal(asked.at(-1).stage,'failed');assert.equal((await names()).length,1);
 await page.selectOption('#campaign-stage-filter','');await waitIdle(page);assert.equal((await names()).length,5);checks.push('clearing the search brings every target back');
 // 9. A narrow screen keeps the box inside the page.
 await page.setViewportSize({width:390,height:844});await search.fill('gamma');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===1);
 const fits=await search.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=window.innerWidth+1&&document.documentElement.scrollWidth<=window.innerWidth+1;});
 assert.ok(fits);await page.locator('.batch-items').screenshot({path:'/tmp/ps-campaign-search-narrow.png'});checks.push('the search box fits a 390px screen');
 await page.setViewportSize({width:1450,height:1100});await page.locator('.campaign-list-controls').screenshot({path:'/tmp/ps-campaign-search.png'});
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);if(errors.length)console.error('page errors:',errors.slice(0,5));process.exitCode=1;}
})().finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));});
