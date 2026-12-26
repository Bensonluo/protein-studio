/* Keyboard access to the task list: each row is a tab stop, arrow keys move
   between tasks, Enter opens one and Space ticks it. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const base={status:'failed',result:null,updatedAt:1};
const jobs=[
 Object.assign({id:'pf-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:4,chains:[{id:'A',sequence:'ACD'}],seeds:[1],numSamples:1,numRecycles:3,priority:'normal',preset:'monomer',result:{structureUrl:'/api/jobs/pf-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}}),
 Object.assign({id:'pf-2',name:'Alpha 夹具 副本',engine:'reference',status:'completed',updatedAt:3,chains:[{id:'A',sequence:'ACD'}],seeds:[1],numSamples:1,numRecycles:3,priority:'normal',preset:'monomer',result:{structureUrl:'/api/jobs/pf-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}}),
 Object.assign({},base,{id:'pf-3',error:'Prediction executable exited with status 1. See run.log.',name:'二聚体 复制前',engine:'alphafold3',updatedAt:2,chains:[{id:'A',sequence:'MKV'},{id:'B',sequence:'WY'}],seeds:[7,8],numSamples:4,numRecycles:12,priority:'high',preset:'multimer'}),
 Object.assign({},base,{id:'pf-4',name:'导入 夹具',engine:'import',updatedAt:1,chains:[{id:'A',sequence:'MKV'}],seeds:[1],numSamples:1,numRecycles:1})
];
const cancellations=[];
const files={'pf-1/structure':read('1CRN.pdb'),'pf-7/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',available:true},{id:'alphafold3',available:true,defaultNumSamples:5,maxNumSamples:10},{id:'alphafold2',available:true},{id:'colabfold',available:false}]};
 if(url.pathname==='/api/jobs')return [...jobs].sort((a,b)=>b.updatedAt-a.updatedAt);
 if(/\/(running|queued)$/.test(url.pathname))return {engines:[{id:'reference',available:true}]};
 const favorite=url.pathname.match(/^\/api\/jobs\/([^/]+)\/favorite$/);if(favorite){const job=jobs.find(job=>job.id===favorite[1]);job.favorite=!job.favorite;return {favorite:job.favorite};}
 const cancel=url.pathname.match(/^\/api\/jobs\/([^/]+)\/cancel$/);if(cancel){cancellations.push(cancel[1]);if(cancel[1]==='pf-9')return {__status:500};jobs.find(job=>job.id===cancel[1]).cancelRequested=true;return {ok:true};}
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
 await page.waitForSelector('#job-name',{state:'attached'});await page.waitForFunction(()=>state.jobs.length===4&&state.job);
 await page.waitForSelector('#new-job-button');await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container tbody tr[data-job-id="pf-1"]');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===4);
 // 1a. The list works the moment it opens: a tick right after navigating ticks,
  // without waiting for the background poll that used to be the first to wire the rows.
 await page.locator('[data-select-job="pf-2"]').check();
 assert.equal(await page.evaluate(()=>state.view),'jobs');
 assert.equal(await page.isChecked('[data-select-job="pf-2"]'),true);
 await page.locator('[data-select-job="pf-2"]').uncheck();
 assert.equal(await page.evaluate(()=>state.view),'jobs');
 const focused=()=>page.evaluate(()=>document.activeElement?.dataset?.jobId||document.activeElement?.id||document.activeElement?.tagName);
 const tabindexes=()=>page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tr[data-job-id]')].map(row=>row.getAttribute('tabindex')));
 // 1. Exactly one row sits in the tab order; rows are named for assistive technology.
 assert.deepEqual(await tabindexes(),['0','-1','-1','-1']);
 assert.match(await page.getAttribute('#jobs-table-container tr[data-job-id="pf-1"]','aria-label'),/^Alpha 夹具，已完成，右方向键到操作按钮，回车打开，空格勾选$/);
 assert.deepEqual([...new Set(await page.locator('#jobs-table-container tbody [data-select-job]').evaluateAll(els=>els.map(el=>el.getAttribute('tabindex'))))],['-1']);
 assert.deepEqual([...new Set(await page.locator('#jobs-table-container tbody .row-action').evaluateAll(els=>els.map(el=>el.getAttribute('tabindex'))))],['-1']);
 assert.match(await page.textContent('.section-note'),/方向键在任务间移动，回车打开任务，空格勾选/);
 checks.push('ticking a task right after the list opens ticks it and stays on the list');
 checks.push('the task list keeps one row in the tab order, names each row with its task and status, and states the keys');
 // 1b. Tab leaves the list from the row; the row's own buttons are reached with
 // the right arrow key, one at a time, and the left arrow or Escape comes back.
 await page.locator('#jobs-table-container tr[data-job-id="pf-1"]').focus();
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#jobs-table-container tbody')),false,'Tab does not enter the row buttons');
 await page.locator('#jobs-table-container tr[data-job-id="pf-1"]').focus();
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.favoriteRow),'pf-1');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.deleteRow),'pf-1');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.renameRow),'pf-1');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.openRow),'pf-1');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.openRow),'pf-1','the last button keeps focus');
 await page.keyboard.press('ArrowLeft');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.renameRow),'pf-1');
 await page.keyboard.press('Escape');assert.equal(await focused(),'pf-1');
 await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');
 assert.equal(await focused(),'pf-1','left from the first button returns to the row');
 await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'pf-2','down from a button moves to the next task');
 assert.deepEqual(await tabindexes(),['-1','0','-1','-1']);
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.favoriteRow),'pf-2');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement?.dataset.deleteRow),'pf-2');
 await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>state.view),'jobs','Enter on a button acts on the button, not the row');
 assert.equal(await page.locator('.job-delete-confirm').count(),1,'Enter on the delete button asks the question');
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.job-delete-confirm').count(),0);
 await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');
 assert.equal(await focused(),'pf-1');
 await page.locator('#jobs-table-container tr[data-job-id="pf-3"]').focus();await page.keyboard.press('ArrowRight');
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.favoriteRow),'pf-3');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('[data-favorite-row="pf-3"]')?.getAttribute('aria-pressed')==='true');
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.favoriteRow),'pf-3','the button keeps focus after the list redraws');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('[data-favorite-row="pf-3"]')?.getAttribute('aria-pressed')==='false');
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.favoriteRow),'pf-3');
 checks.push('the row buttons are reached with the right arrow key, one composite with a single tab stop, and the arrows and Escape move back');
 // 2. Arrow keys move by row and carry the tab stop along.
 await page.locator('#jobs-table-container tr[data-job-id="pf-1"]').focus();
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'pf-2');
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'pf-3');
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'pf-4');
 await page.keyboard.press('ArrowDown');assert.equal(await focused(),'pf-4','the last row keeps focus');
 await page.keyboard.press('ArrowUp');assert.equal(await focused(),'pf-3');
 await page.keyboard.press('Home');assert.equal(await focused(),'pf-1');
 await page.keyboard.press('End');assert.equal(await focused(),'pf-4');
 assert.deepEqual(await tabindexes(),['-1','-1','-1','0']);
 checks.push('ArrowDown, ArrowUp, Home and End move the focused row, which stays inside the list and keeps the tab stop');
 // 3. Space ticks the row without leaving it, through the list re-render.
 await page.keyboard.press('ArrowUp');await page.keyboard.press('Space'); assert.equal(await focused(),'pf-3');
 assert.equal(await page.isChecked('[data-select-job="pf-3"]'),true);
  await page.keyboard.press('Space');
 assert.equal(await page.isChecked('[data-select-job="pf-3"]'),false);
 assert.equal(await focused(),'pf-3');
 checks.push('Space ticks and unticks the focused task and focus returns to the same row after the list redraws');
 // 4. Enter opens the focused task.
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.view==='studio'&&state.selectedId==='pf-4'&&!!document.querySelector('.job-detail-bar'));
 assert.equal(await page.locator('#jobs-table-container').count(),0);
 checks.push('Enter opens the focused task');
 // 5. Sorting by keyboard still restores focus to the sort button.
 await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container');
 await page.locator('[data-jobs-sort="name"]').focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.activeElement?.dataset?.jobsSort==='name');
 checks.push('the sort buttons keep their own focus after sorting');
 // 5b. After the list has been redrawn, a row action opens exactly one editor or question.
 await page.locator('[data-rename-row="pf-2"]').click();
 assert.equal(await page.locator('.job-rename').count(),1);
 await page.locator('.job-rename-input').press('Escape');
 assert.equal(await page.locator('.job-rename').count(),0);
 await page.locator('[data-delete-row="pf-2"]').click();
 assert.equal(await page.locator('.job-delete-confirm').count(),1);
 await page.locator('[data-delete-keep]').click();
 assert.equal(await page.locator('.job-delete-confirm').count(),0);
 // Opening a task takes a round trip, so the view is checked after it could have happened.
 await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>state.view),'jobs');
 await page.locator('[data-rename-row="pf-2"]').click();await page.locator('.job-rename [data-rename-keep]').click();
 await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>state.view),'jobs');
 checks.push('after the list has been sorted and redrawn, rename opens one editor and delete one question, and keeping the task closed leaves the list');
 // 6. A failed task says why in the list, and its reason can be searched.
 await page.waitForSelector('#jobs-table-container tr[data-job-id="pf-3"]');
 const note=id=>page.locator(`#jobs-table-container tr[data-job-id="${id}"] .job-failure-note`);
 assert.equal(await page.locator('#jobs-table-container .job-failure-note').count(),2);
 assert.equal(await note('pf-3').getAttribute('title'),'Prediction executable exited with status 1. See run.log.');
 assert.equal(await note('pf-4').textContent(),'失败原因：引擎未返回错误详情');
 await page.fill('#job-search','run.log');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.equal(await focused().then(()=>page.evaluate(()=>document.querySelector('#jobs-table-container tbody tr[data-job-id]')?.dataset.jobId)),'pf-3');
 await page.fill('#job-search','');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===4);
 checks.push('a failed task shows the first line of its error under its name, or says the engine gave none, and the reason is searchable by its stored text');
 // 7. A long reason is cut to one line in the list and kept in full on hover.
 jobs.push(Object.assign({},base,{id:'pf-6',name:'长错误',updatedAt:0,error:' '.repeat(3)+'E '+'x'.repeat(140)}));
 await page.evaluate(()=>refreshJobsTable());
 assert.equal(await note('pf-6').textContent(),'失败原因：E '+'x'.repeat(88)+'…');
 assert.equal((await note('pf-6').getAttribute('title')).length,142);
 assert.equal(await page.locator('#jobs-table-container tr[data-job-id="pf-2"] .job-failure-note, #jobs-table-container tr[data-job-id="pf-1"] .job-failure-note').count(),0);
 checks.push('a long reason is shortened in the list, keeps its full text on hover, and finished tasks show none');
 // 8. Known engine messages are shown in Chinese; the stored text is kept.
 assert.equal(await note('pf-3').textContent(),'失败原因：预测程序异常退出（退出码 1），详情见日志 run.log。');
 assert.equal(await note('pf-3').getAttribute('title'),'Prediction executable exited with status 1. See run.log.');
 await page.fill('#job-search','退出码');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 await page.fill('#job-search','');
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===5);
 assert.equal(await note('pf-4').textContent(),'失败原因：引擎未返回错误详情');
 assert.equal(await note('pf-6').textContent(),'失败原因：E '+'x'.repeat(88)+'…');
 await page.evaluate(()=>selectJob('pf-3'));
 await page.waitForSelector('.job-failure');
 assert.match(await page.textContent('.job-failure'),/任务失败：预测程序异常退出（退出码 1），详情见日志 run\.log。$/);
 checks.push('known engine failures are worded in Chinese in the list and on the task, the stored text is kept on hover, and unknown text is shown as is');
 // 9. The help text, opened with ?, describes the list keys.
 await page.keyboard.press('?');
 await page.waitForSelector('#help-dialog[open]');
 const help=await page.textContent('#help-dialog .help-body');
 for(const part of ['任务列表','↑','↓','Home','End','回车','空格','失败原因','停止按钮','一次停止','「查看」','标签图标带圆点','右方向键'])assert.ok(help.includes(part),'help mentions '+part);
 await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>$('#help-dialog').open),false);
 checks.push('the help opened with ? lists the task list keys and the search fields');
 // 10. A running task shows its stage and progress in the list; other states show the status only.
 await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container');
 const live={id:'pf-7',name:'进行中',engine:'alphafold3',status:'running',stage:'FEATURES',progress:41.6,updatedAt:8,chains:[{id:'A',sequence:'MK'}],seeds:[1],numSamples:1,numRecycles:3,result:null};
 const finishedJob=id=>({...live,status:'completed',progress:100,result:{structureUrl:'/api/jobs/'+id+'/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}});
 const running=live;
 const show=job=>{const index=jobs.findIndex(item=>item.id===job.id);if(index>=0)jobs.splice(index,1);jobs.push(job);return page.evaluate(j=>{state.jobs=[...state.jobs.filter(item=>item.id!==j.id),j];refreshJobsTable();},job);};
 await show(running);
 assert.equal(await page.locator('#jobs-table-container tr[data-job-id="pf-7"] .job-stage-note').textContent(),'特征处理 42%');
 await show({...running,stage:'unknown-stage',progress:null});
 assert.equal(await page.locator('#jobs-table-container tr[data-job-id="pf-7"] .job-stage-note').textContent(),'执行中');
 await show({...running,status:'completed',progress:100});
 assert.equal(await page.locator('#jobs-table-container tr[data-job-id="pf-7"] .job-stage-note').count(),0);
 assert.equal(await page.locator('#jobs-table-container .job-stage-note').count(),0);
 // 11. The note keeps the time: waited since submitting while queued, run since
 // starting while running, and the pipeline header states the total when done.
 const startedAt=Date.now()-185000,createdAt=Date.now()-300000,finishedAt=startedAt+131000;
 await show({...live,startedAt,createdAt});
 let timeNote=page.locator('#jobs-table-container tr[data-job-id="pf-7"] .job-stage-note');
 assert.equal(await timeNote.textContent(),'特征处理 42% · 已运行 3 分 5 秒');
 assert.equal(await page.evaluate(()=>formatDuration(999)),'不足 1 秒');
 assert.equal(await page.evaluate(()=>formatDuration(-5000)),'不足 1 秒','a clock ahead of the server never shows a negative time');
 assert.equal(await page.evaluate(()=>formatDuration(59_900)),'59 秒');
 assert.equal(await page.evaluate(()=>formatDuration(3_600_000+125_000)),'1 小时 2 分');
 await show({...live,status:'queued',createdAt,progress:null});
 assert.equal(await timeNote.textContent(),'排队中 · 已等待 5 分 0 秒');
 await page.evaluate(()=>{const el=document.querySelector('#jobs-table-container .job-elapsed');el.dataset.elapsedFrom=String(Date.now()-61000);updateElapsedLabels();});
 assert.equal(await timeNote.textContent(),'排队中 · 已等待 1 分 1 秒','the time is refreshed in place between redraws');
 checks.push('a running task shows how long it has run and a queued task how long it has waited, and the time keeps moving');
 await show({...finishedJob('pf-7'),startedAt,createdAt,finishedAt});
 await page.evaluate(()=>selectJob('pf-7'));await page.waitForFunction(()=>state.selectedId==='pf-7'&&state.job?.status==='completed');
 assert.match(await page.textContent('.pipeline-panel .panel-heading .subtle'),/^已完成 · 100% · 用时 2 分 11 秒$/);
 await show({...live,id:'pf-1',startedAt,finishedAt:null,status:'failed',error:'Prediction executable exited with status 1.'});
 await page.evaluate(end=>{state.job={...state.job,status:'failed',startedAt:state.jobs.find(job=>job.id==='pf-1').startedAt,finishedAt:end,progress:37};renderMain();},finishedAt);
 assert.match(await page.textContent('.pipeline-panel .panel-heading .subtle'),/^失败 · 37% · 用时 2 分 11 秒$/);
 checks.push('the pipeline header states the total time of a finished or failed task');
 // 13. A running or queued task can be stopped from its row; the question is asked
 // first, keeping it changes nothing, and confirming marks the row at once.
 await page.evaluate(()=>navigate('jobs'));await page.waitForSelector('#jobs-table-container tbody tr[data-job-id="pf-7"]');
 await show({...live,startedAt:Date.now()-65000});
 const cancel=page.locator('[data-cancel-row="pf-7"]');
 assert.equal(await cancel.count(),1);
 assert.equal(await page.locator('[data-cancel-row="pf-1"],[data-cancel-row="pf-3"]').count(),0,'finished tasks offer no stop');
 await cancel.click();
 assert.equal(await page.evaluate(()=>state.view),'jobs','asking does not open the task');
 let question=page.locator('.job-cancel-confirm');
 assert.match(await question.textContent(),/^停止「进行中」？正在进行的计算不会保留，之后可以重新运行。取消任务保留$/);
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-cancel-keep')),true);
 await page.keyboard.press('Escape');
 assert.equal(await question.count(),0);assert.deepEqual(cancellations,[]);
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.cancelRow),'pf-7','focus returns to the stop button');
 await cancel.click();await page.waitForTimeout(200);await page.locator('#jobs-table-container').screenshot({path:path.join(projectRoot,'artifacts','jobs_cancel.png')});
 await cancel.click();await page.locator('[data-cancel-keep]').click();
 assert.deepEqual(cancellations,[]);
 checks.push('stopping a task from the list is asked first, and keeping it sends nothing');
 await cancel.click();await page.locator('[data-cancel-confirm]').click();
 await page.waitForTimeout(600);
 await page.waitForFunction(()=>document.querySelector('#jobs-table-container .job-stage-note')?.textContent==='正在取消…');
 assert.deepEqual(cancellations,['pf-7']);
 assert.equal(await page.locator('[data-cancel-row="pf-7"]').count(),0);
 assert.match(await page.textContent('#toast-container'),/正在停止任务「进行中」/);
 await show({...live,status:'cancelled',cancelRequested:true});
 assert.equal(await page.locator('.job-stage-note').count(),0);
 assert.equal(await page.locator('[data-cancel-row="pf-7"]').count(),0);
 checks.push('confirming the stop sends it once, the row reads 正在取消… until the engine stops, and a stopped task offers none');
 // 14. A queued task is cancelled with its own wording.
 await show({...live,status:'queued',cancelRequested:false,createdAt:Date.now()-20000});
 await page.locator('[data-cancel-row="pf-7"]').click();
 assert.match(await page.locator('.job-cancel-confirm').textContent(),/^取消排队中的「进行中」？取消任务保留$/);
 await page.locator('[data-cancel-confirm]').click();
 await page.waitForFunction(()=>document.querySelector('#jobs-table-container .job-stage-note')?.textContent==='正在取消…');
 assert.deepEqual(cancellations,['pf-7','pf-7']);
 assert.match(await page.textContent('#toast-container'),/已取消排队中的任务「进行中」/);
 checks.push('a queued task is cancelled from its row with wording for the queue');
 // 15. The selection bar stops the selected tasks that are still active, after one
 // question for the whole batch; finished tasks in the selection are left alone.
 await show({...live,startedAt:Date.now()-65000,cancelRequested:false,status:'running'});
 await show({...live,id:'pf-8',name:'等待中',status:'queued',cancelRequested:false,createdAt:Date.now()-30000});
 await show({...live,id:'pf-9',name:'停不下来',status:'running',cancelRequested:false,startedAt:Date.now()-1000});
 await page.locator('[data-select-job="pf-1"]').check();
 assert.equal(await page.locator('[data-bulk-cancel]').count(),0,'finished tasks alone offer no stop');
 await page.locator('[data-select-job="pf-7"]').check();await page.locator('[data-select-job="pf-8"]').check();
 await page.locator('[data-select-job="pf-7"]').focus();
 assert.equal(await page.locator('[data-bulk-cancel]').count(),1);
 await page.locator('[data-bulk-cancel]').click();
 const bulk=page.locator('.jobs-bulk .job-cancel-confirm');
 assert.match(await bulk.textContent(),/^停止所选的 2 个任务（1 个正在运行，1 个还在排队）？正在进行的计算不会保留，之后可以重新运行。停止任务保留$/);
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-delete-keep')),true);
 await page.waitForTimeout(200);await page.locator('.jobs-bulk').screenshot({path:path.join(projectRoot,'artifacts','jobs_bulk_cancel.png')});
 await page.locator('.jobs-bulk [data-delete-keep]').click();
 assert.deepEqual(cancellations,['pf-7','pf-7']);
 assert.equal(await page.locator('[data-select-job="pf-7"]').isChecked(),true,'keeping the tasks keeps the selection');
 await page.locator('[data-bulk-cancel]').click();await page.locator('[data-bulk-cancel-confirm]').click();
 await page.waitForFunction(()=>[...document.querySelectorAll('#jobs-table-container .job-stage-note')].filter(el=>el.textContent==='正在取消…').length===2);
 assert.equal(await page.locator('#jobs-table-container .job-stage-note').count(),3,'a running task that was not selected keeps its stage note');
 assert.deepEqual(cancellations,['pf-7','pf-7','pf-7','pf-8']);
 assert.equal(await page.locator('[data-select-job="pf-7"]').isChecked(),true);
 assert.equal(await page.locator('[data-bulk-cancel]').count(),0,'nothing left to stop');
 assert.match(await page.textContent('#toast-container'),/已请求停止 2 个任务/);
 checks.push('the selection bar stops the selected running and queued tasks after one question and leaves finished ones alone');
 // 16. A task the service cannot stop is reported and does not hold back the others.
 await page.locator('[data-select-job="pf-9"]').check();
 await page.locator('[data-bulk-cancel]').click();await page.locator('[data-bulk-cancel-confirm]').click();
 await page.waitForFunction(()=>[...document.querySelectorAll('#toast-container .toast')].some(el=>el.textContent.includes('未能停止')));
 assert.deepEqual(cancellations.slice(4),['pf-9']);
 assert.equal(await page.locator('[data-bulk-cancel]').count(),1,'the task that could not be stopped can be tried again');
 assert.match(await page.textContent('#toast-container .toast.error'),/有 1 个任务未能停止/);
 checks.push('a task the service cannot stop is reported on its own and can be tried again');
 assert.deepEqual(errors,[]);
 console.log(checks.map((check,index)=>`ok ${index+1} - ${check}`).join("\n"));
}catch(error){console.error(checks.map((check,index)=>`ok ${index+1} - ${check}`).join('\n'));console.error(error);process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
