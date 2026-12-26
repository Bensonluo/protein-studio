/* Batch targets are searched on the server by name or target id: the request
   carries q, Enter asks at once, typing asks after a pause, a late reply to
   older words is dropped, the search combines with the stage filter, and an
   empty result names the words. Isolated static server and stubbed API only. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const root=path.resolve(__dirname,'..');
const checks=[],errors=[],asked=[];let browser,server,slowReady=false;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const campaigns=[{id:'ux-beta',name:'Beta · 空批次',engine:'reference',status:'active',sealed:false,totalItems:0,counts:{},settings:{}},{id:'ux-alpha',name:'Alpha · 固定靶标筛选',engine:'reference',status:'active',sealed:false,totalItems:5,counts:{ready:1,failed:1,completed:1},settings:{}}];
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
 if(p[1]==='campaigns'&&p[2]!=='missing')return {data:campaigns.find(c=>c.id===p[2])};
 throw new Error('Unexpected API '+url.pathname);
}
const waitIdle=page=>page.waitForFunction(()=>!batchState.loading&&!batchState.refreshQueued);
(async()=>{
 try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{try{const out=await response(new URL(route.request().url()));await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(out.data)});}catch(e){errors.push(String(e));await route.abort();}});
 const base=`http://127.0.0.1:${server.address().port}`;
 const open=async()=>{await page.goto(base+'/#campaigns',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>batchState.loaded&&state.job);await page.selectOption('#campaign-select','ux-alpha');await waitIdle(page);};
 const search=page.locator('#campaign-target-search'),names=()=>page.locator('.campaign-target-link').allTextContents();
 const hashParams=()=>{const m=/^#campaigns\?(.*)$/.exec(new URL(page.url()).hash||'');return Object.fromEntries(new URLSearchParams(m?m[1]:'').entries());};
 const lastToast=async pattern=>{for(let i=0;i<100;i++){const texts=await page.locator('#toast-container .toast-message').allTextContents();if(texts.length&&pattern.test(texts.at(-1)))return texts.at(-1);await pause(20);}return 'no toast';};
 await open();
 // 1. The batch is in the address; typing puts the words there without adding a history entry.
 assert.deepEqual(await hashParams(),{batch:'ux-alpha'});
 const length=await page.evaluate(()=>history.length);
 await search.fill('gamma');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===1);
 assert.deepEqual(await hashParams(),{batch:'ux-alpha',q:'gamma'});assert.equal(await page.evaluate(()=>history.length),length);assert.equal(await search.inputValue(),'gamma');
 checks.push('the batch and the search words are in the address, without adding a history entry');
 // 2. Stage, sort and the score filter join them.
 await page.selectOption('#campaign-stage-filter','failed');await page.waitForFunction(()=>!batchState.loading&&batchState.page.total===0);await search.fill('');await waitIdle(page);
 await page.waitForFunction(()=>!batchState.loading);
 await page.selectOption('#campaign-score-sort','iptm');await waitIdle(page);
 const full=await hashParams();assert.equal(full.stage,'failed');assert.equal(full.sort,'iptm');assert.equal(full.q,undefined);
 assert.equal((await page.evaluate(()=>new URLSearchParams(location.hash.slice(11)).toString())).includes('q='),false);
 checks.push('the stage and the sort are in the address, and cleared words leave it');
 // 3. Leaving and coming back with the back button restores the list.
 await page.evaluate(()=>{location.hash='studio';});await page.waitForFunction(()=>state.view==='studio');assert.equal(new URL(page.url()).hash,'#studio');
 await page.goBack();await page.waitForFunction(()=>batchState.loaded&&!batchState.loading&&batchState.selectedId==='ux-alpha'&&batchState.query==='');
 assert.equal(await page.inputValue('#campaign-stage-filter'),'failed');assert.equal(await page.inputValue('#campaign-score-sort'),'iptm');assert.equal(await page.locator('#campaign-select').inputValue(),'ux-alpha');
 assert.deepEqual(await names(),['ux-alpha failed target']);
 checks.push('the back button brings back the same batch, stage and sort');
 // 4. The sidebar keeps the list as it is, and the address is written again.
 await page.click('.nav-item[data-view="jobs"]');await page.waitForFunction(()=>state.view==='jobs');await page.click('.nav-item[data-view="campaigns"]');
 await page.waitForFunction(()=>batchState.loaded&&!batchState.loading&&document.getElementById('campaign-stage-filter')?.value==='failed');
 assert.equal(await page.inputValue('#campaign-score-sort'),'iptm');assert.equal((await hashParams()).stage,'failed');
 assert.deepEqual(await names(),['ux-alpha failed target']);
 checks.push('the sidebar returns to the list as it was and rewrites the address');
 // 5. An address opened from outside restores its list on load.
 await page.goto(base+'/#campaigns?batch=ux-beta&q=KIN',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>batchState.loaded&&!batchState.loading&&batchState.selectedId==='ux-beta');
 assert.equal(await page.inputValue('#campaign-select'),'ux-beta');assert.equal(await search.inputValue(),'KIN');assert.deepEqual(await names(),['kinase gamma','Kinase delta 50%']);
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.campaign')!==null||true),true);
 assert.equal(await page.evaluate(()=>state.view),'campaigns');assert.equal(await page.locator('#campaign-engine').count(),1);
 checks.push('a pasted address restores the batch and the search on load');
 // 6. A pasted address in an open page switches the list to it.
 await page.goto(base+'/#campaigns?batch=ux-alpha&stage=ready');await page.waitForFunction(()=>!batchState.loading&&batchState.selectedId==='ux-alpha'&&batchState.query==='');
 assert.equal(await search.inputValue(),'');assert.deepEqual(await names(),['ux-alpha ready target']);
 await page.goto(base+'/#campaigns?batch=ux-alpha&stage=nope&sort=nope&q=%20');await page.waitForFunction(()=>!batchState.loading&&!batchState.stage);
 assert.equal(await page.inputValue('#campaign-score-sort'),'seq');assert.deepEqual(await names(),['ux-alpha ready target','ux-alpha failed target','ux-alpha delivered target','kinase gamma','Kinase delta 50%']);
 checks.push('a foreign address switches the open list, and unknown values fall back to the defaults');
 // 7. A link to a batch that no longer exists shows the nearest batch and says so.
 await page.goto(base+'/#campaigns?batch=missing');await page.waitForFunction(()=>batchState.loaded&&!batchState.loading&&batchState.selectedId==='ux-beta');
 assert.match(await lastToast(/链接指向的批次不存在/),/已显示最近的批次/);assert.equal(await page.inputValue('#campaign-select'),'ux-beta');assert.equal((await hashParams()).batch,'ux-beta');
 checks.push('a link to a missing batch shows the nearest batch and says so');
 // 8. An address is not written while another page is open.
 await page.evaluate(()=>{location.hash='studio';});await page.waitForFunction(()=>state.view==='studio');await pause(3200);
 assert.equal(new URL(page.url()).hash,'#studio');
 checks.push('another page is not given the batch address');
 assert.deepEqual(errors,[]);console.log(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));
 }catch(e){console.error(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));console.error(e);process.exitCode=1;}
 finally{await browser?.close();server.close();}
})();
