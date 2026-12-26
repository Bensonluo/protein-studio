/* field:value words narrow one field of the task search, as GitHub's is:failed
   and Linear's status:Failed do. Other words stay free text, English and
   Chinese keys both work, unknown values name the word that excluded
   everything, and the words survive the address. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const job=(id,name,engine,status,createdAt,favorite=false)=>({id,name,engine,status,favorite,createdAt,updatedAt:createdAt,chains:[{id:'A',sequence:'A'}],result:status==='completed'?{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,meanPlddt:85}:null,error:status==='failed'?'显存不足':null});
const jobs=[
 job('fq-a1','激酶 Alpha','reference','completed','2026-03-02T00:00:00Z',true),
 job('fq-a2','激酶 Beta','alphafold3','failed','2026-02-02T00:00:00Z'),
 job('fq-b1','受体 Gamma','alphafold3','running','2026-01-02T00:00:00Z'),
 job('fq-c1','Alpha Delta','reference','completed','2025-12-02T00:00:00Z')
];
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
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const open=async q=>{await page.goto(base+'#jobs?q='+encodeURIComponent(q),{waitUntil:'domcontentloaded'});await page.waitForFunction(v=>document.querySelector('#job-search')?.value===v,q);};
 const ids=()=>page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]')].map(r=>r.dataset.jobId));
 await open('激酶');assert.deepEqual(await ids(),['fq-a1','fq-a2']);checks.push('a plain word still searches everything');
 // 1. status narrows to one status, in English or Chinese, and joins free text.
 await open('激酶 status:failed');assert.deepEqual(await ids(),['fq-a2']);checks.push('status:failed narrows the search to failed tasks');
 await open('is:失败');assert.deepEqual(await ids(),['fq-a2']);checks.push('a Chinese status word works with is:');
 await open('status:running');assert.deepEqual(await ids(),['fq-b1']);checks.push('status:running finds the running task');
 // 2. is:收藏 keeps the favourites only.
 await open('is:收藏');assert.deepEqual(await ids(),['fq-a1']);checks.push('is:收藏 keeps the favourites');
 // 3. engine matches the engine name shown in the list.
 await open('engine:fold3');assert.deepEqual(await ids(),['fq-a2','fq-b1']);checks.push('engine:fold3 finds the tasks of that engine');
 await open('引擎：参考');assert.deepEqual(await ids(),['fq-a1','fq-c1']);checks.push('引擎： matches the engine name shown in the list');
 // 4. name and id narrow to one field: the id is a prefix, and a word in another field no longer matches.
 await open('name:激酶');assert.deepEqual(await ids(),['fq-a1','fq-a2']);checks.push('name: keeps tasks whose name holds the word');
 await open('name:ALPHA');assert.deepEqual(await ids(),['fq-a1','fq-c1']);checks.push('name: matches names regardless of case');
 await open('name:显存');assert.deepEqual(await ids(),[]);checks.push('name: does not match a word outside the name');
 await open('id:fq-b');assert.deepEqual(await ids(),['fq-b1']);checks.push('id: matches the start of the task id');
 // 5. created: compares the creation day.
 await open('created:>2026-01-01');assert.deepEqual(await ids(),['fq-a1','fq-a2','fq-b1']);checks.push('created:> keeps tasks created after a day');
 await open('created:<=2026-01-01');assert.deepEqual(await ids(),['fq-c1']);checks.push('created:<= keeps tasks created up to a day');
 await open('created:2026-02-02');assert.deepEqual(await ids(),['fq-a1','fq-a2']);checks.push('created: without a sign means that day or later');
 // 6. Words combine, and the full-width colon and Chinese keys work.
 await open('状态：失败 名称：beta');assert.deepEqual(await ids(),['fq-a2']);checks.push('Chinese keys and a full-width colon combine');
 // 7. An unknown value names the word; an unknown field stays free text.
 await open('status:nope');assert.deepEqual(await ids(),[]);checks.push('an unknown status leaves no tasks');
 assert.match(await page.locator('.jobs-empty').textContent(),/没有任务包含「status:nope」/);checks.push('the empty state names the unknown word');
 await open('engine:不存在');assert.deepEqual(await ids(),[]);assert.match(await page.locator('.jobs-empty').textContent(),/engine:不存在/);checks.push('an unknown engine leaves no tasks');
 // 8. The status counts describe the tasks the search leaves.
 await open('激酶');const counts=await page.evaluate(()=>[...document.querySelectorAll('#job-filter option')].map(o=>o.textContent));
 assert.deepEqual(counts,['全部状态（2）','已收藏（1）','运行中（0）','排队中（0）','已完成（1）','失败（1）','已取消（0）']);checks.push('the status counts follow the search');
 // 9. The status filter and a field word combine.
 await page.locator('#job-filter').selectOption('completed');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.deepEqual(await ids(),['fq-a1']);await page.locator('#job-filter').selectOption('all');await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===2);checks.push('the status filter and the search combine');
 // 10. Typing a field word puts it in the address and a reload keeps it.
 await page.locator('#job-search').fill('name:激酶 is:收藏');await page.waitForFunction(()=>location.hash==='#jobs?q=name%3A%E6%BF%80%E9%85%B6+is%3A%E6%94%B6%E8%97%8F'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#job-search')?.value==='name:激酶 is:收藏'&&document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 assert.deepEqual(await ids(),['fq-a1']);checks.push('a field search survives the address and a reload');
 // 11. A word with a colon in an unknown field is free text.
 await open('error:显存');assert.deepEqual(await ids(),[]);checks.push('an unknown field is not a rule: nothing else holds that word');
 await open('显存');assert.deepEqual(await ids(),['fq-a2']);checks.push('free text still finds the failure reason');
 // 11b. Field values light up in the column they matched, and English status words find their tasks.
 await open('name:激酶');
 const marks=await page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]')].map(r=>[r.dataset.jobId,[...r.querySelectorAll('mark.search-hit')].map(m=>[m.closest('.job-name,.job-subline')?.className,m.textContent])]));
 assert.deepEqual(marks,[['fq-a1',[['job-name','激酶']]],['fq-a2',[['job-name','激酶']]]]);checks.push('a name: value lights up in the task name');
 await open('id:fq-b');assert.equal(await page.locator('#jobs-table-container tbody mark.search-hit').innerText(),'fq-b');checks.push('an id: value lights up in the id line');
 await open('completed');assert.deepEqual(await ids(),['fq-a1','fq-c1']);checks.push('an English status word finds its tasks as free text');
 // 12. The help and the search box describe the fields.
 await page.locator('#help-button').click();await page.locator('#help-dialog[open]').waitFor();
 assert.match(await page.locator('#help-dialog').textContent(),/status:失败/);assert.match(await page.locator('#help-dialog').textContent(),/created:>2026-01-01/);await page.keyboard.press('Escape');
 assert.match(await page.locator('#job-search').getAttribute('title'),/created:>2026-01-01/);checks.push('the help and the search box describe the fields');
 // 12. A mistyped field or value is named with what was meant, as a search
 // engine's "did you mean" does; the word itself still matches nothing.
 const empty=async text=>{await open(text);assert.deepEqual(await ids(),[]);return page.locator('.jobs-empty').textContent();};
 assert.match(await empty('favourite:true'),/「favourite:true」是否想写 favorite:值？/);checks.push('a mistyped field offers the field it is close to');
 assert.match(await empty('creat:>2026-01-01'),/是否想写 created:值？/);checks.push('a shortened field offers the field it starts');
 assert.doesNotMatch(await empty('error:显存'),/是否想写/);checks.push('a word with a colon that is near no field gets no suggestion');
 assert.match(await empty('status:nope'),/「nope」不是可识别的状态，可用：.*收藏/);checks.push('an unknown status value lists the values that work');
 assert.match(await empty('engine:不存在'),/「不存在」不是已有的引擎，可用：.*参考结构/);checks.push('an unknown engine value lists the engines that exist');
 assert.deepEqual(errors,[]);checks.push('no page errors');
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);process.exitCode=1;}
})().finally(async()=>{await browser?.close();server.close();});
