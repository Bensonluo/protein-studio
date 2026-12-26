// A task that ends while the person is elsewhere gets one toast naming it and a
// button that opens it. Failures stay until dismissed; many at once are summed
// up; the first load and a task already open in the studio stay silent.
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const done=id=>Object.assign({id,name:'已完成 '+id,engine:'reference',status:'completed',updatedAt:40,chains:[{id:'A',sequence:'ACD'}],seeds:[1],numSamples:1,numRecycles:3,priority:'normal',preset:'monomer',result:{structureUrl:'/api/jobs/'+id+'/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}});
const live=(id,status,updatedAt)=>({id,name:id==='r-1'?'长时间运行的任务名称非常长非常长非常长非常长非常长':'排队任务',engine:'alphafold3',status,updatedAt,stage:'FEATURES',progress:10,chains:[{id:'A',sequence:'MK'}],seeds:[1],numSamples:1,numRecycles:3,result:null});
const jobs=[done('pf-1'),live('r-1','running',9),live('q-1','queued',8)];
const files={'pf-1/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',available:true},{id:'alphafold3',available:true,defaultNumSamples:5,maxNumSamples:10}]};
 if(url.pathname==='/api/jobs')return [...jobs].sort((a,b)=>b.updatedAt-a.updatedAt);
 const member=jobs.find(job=>url.pathname==='/api/jobs/'+job.id);if(member)return member;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'legacy'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
(async()=>{
try{
 await new Promise(r=>server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}}).listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','');if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  const body=payload(url);return route.fulfill({status:body?.__status||200,contentType:'application/json',body:JSON.stringify(body)});});
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>state.jobs.length===3&&state.job);
 await page.waitForSelector('#new-job-button');await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container tbody tr[data-job-id="r-1"]');
 const poll=()=>page.evaluate(()=>refreshJobs());
 const icon=()=>page.getAttribute('#app-icon','href');
 const toasts=()=>page.locator('#toast-container .toast').allTextContents();
 // 0. The tab icon marks running or queued tasks and returns to normal when none are left.
 assert.match(fs.readFileSync(path.join(projectRoot,'web','index.html'),'utf8'),/<link rel="icon" id="app-icon" href="data:image\/svg\+xml,/);
 const idle=await page.evaluate(()=>document.querySelector('#app-icon').dataset.idle);
 assert.match(idle,/^data:image\/svg\+xml/);
 await page.waitForFunction(()=>document.querySelector('#app-icon').href.startsWith('data:image/png'));
 const busy=await icon();assert.match(busy,/^data:image\/png;base64/);
 fs.writeFileSync(path.join(projectRoot,'artifacts','icon-busy.png'),Buffer.from(busy.split(',')[1],'base64'));
 checks.push('the tab icon changes while tasks are running or queued');
 const settle=job=>{jobs[jobs.findIndex(item=>item.id===job.id)]={...job,updatedAt:50};return poll();};
 // 1. Nothing is announced for tasks that had already ended when the page loaded.
 assert.deepEqual(await toasts(),[]);
 checks.push('tasks that had already ended before the page loaded are not announced');
 // 2. A running task that completes is announced once, with a button that opens it.
 await settle({...live('r-1','completed',50),name:'长时间运行的任务名称非常长非常长非常长非常长非常长',progress:100});
 assert.deepEqual(await toasts(),['任务「长时间运行的任务名称非常长非常长非常长非常长非常长」已完成查看×']);
 checks.push('a task that finishes elsewhere is announced by name with a button to open it');
 await page.locator('#toast-container .toast-action').click();
 await page.waitForFunction(()=>state.selectedId==='r-1'&&state.job?.status==='completed');
 assert.equal(await page.evaluate(()=>state.view),'studio');
 assert.deepEqual(await toasts(),[]);
 checks.push('the button opens the finished task and clears its message');
 // 3. A failure is an error message that stays until dismissed, not one that fades.
 await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container tbody tr[data-job-id="q-1"]');
 await settle({...live('q-1','failed',51),error:'Prediction executable exited with status 1.'});
 const failure=page.locator('#toast-container .toast.error');
 assert.equal(await failure.count(),1);
 assert.match(await failure.textContent(),/^任务「排队任务」失败查看×$/);
 assert.equal(await failure.getAttribute('role'),'alert');
 await page.waitForTimeout(6200);
 assert.equal(await failure.count(),1,'the failure message does not fade');
 await page.locator('#toast-container .toast-close').click();
 assert.equal(await page.locator('#toast-container .toast').count(),0);
 checks.push('a failed task raises an error message that stays until dismissed');
 // 4. The same poll does not announce twice; a task still running stays silent.
 await poll();await poll();
 assert.equal(await page.locator('#toast-container .toast').count(),0);
 checks.push('a settled list is not announced again');
 // 5. Many tasks ending together are summed up in one message.
 for(const id of ['b-1','b-2','b-3','b-4','b-5'])jobs.push(live(id,'running',60));
 await poll();
 for(const job of jobs)if(job.id.startsWith('b-')){job.status=job.id==='b-3'?'failed':'completed';job.updatedAt=70;}
 await poll();
 assert.deepEqual(await toasts(),['5 个任务已结束，其中 1 个失败查看×']);
 await page.waitForTimeout(400);await page.screenshot({path:path.join(projectRoot,'artifacts','jobs_notice_toast.png')});
 await page.locator('#toast-container .toast-action').click();
 await page.waitForSelector('#jobs-table-container');
 checks.push('several tasks ending at once are reported in one message that leads to the list');
 await page.screenshot({path:path.join(projectRoot,'artifacts','jobs_notice.png')});
 // 5b. Once no task is running or queued the tab icon returns to the plain mark.
 for(const job of jobs)job.status='completed';await poll();
 assert.equal(await icon(),idle);
 assert.equal(await page.evaluate(()=>document.querySelector('#app-icon').dataset.idle),idle,'the plain mark is kept');
 checks.push('the tab icon returns to the plain mark when no task is active');
 // 6. A task the person is already looking at speaks for itself.
 await page.evaluate(()=>selectJob('pf-1'));await page.waitForFunction(()=>state.selectedId==='pf-1'&&state.job);
 await page.evaluate(j=>{state.jobs=[j,...state.jobs.filter(item=>item.id!==j.id)];},live('r-2','running',80));
 await settle(live('r-2','completed',81));
 assert.equal(await page.evaluate(()=>state.selectedId),'pf-1');
 await settle(live('r-2','cancelled',82)).catch(()=>{});
 jobs[jobs.findIndex(item=>item.id==='pf-1')].status='running';jobs[jobs.findIndex(item=>item.id==='pf-1')].updatedAt=83;await poll();
 await settle(done('pf-1'));
 assert.deepEqual(await toasts(),[]);
 checks.push('a task open in the studio is not announced when it ends');

 assert.deepEqual(errors,[]);
 console.log(checks.map((check,index)=>`ok ${index+1} - ${check}`).join("\n"));
}catch(error){console.error(checks.map((check,index)=>`ok ${index+1} - ${check}`).join('\n'));console.error(error);process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
