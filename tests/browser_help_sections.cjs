/* The help is grouped by page and opens at the group of the page being
   viewed, as a documentation site lands on the page of the feature you came
   from: the other groups stay, one mark is shown, no earlier sentence is
   lost, and the batch group covers templates and target search. Isolated
   static server and stubbed API only. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const root=path.resolve(__dirname,'..');
const checks=[],errors=[];let browser,server;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const campaigns=[{id:'tpl-alpha',name:'Alpha 批次',engine:'reference',status:'active',sealed:false,totalItems:0,counts:{},settings:{}}];
const job={id:'initial',name:'UI fixture',engine:'reference',status:'queued',chains:[]};
const databases=()=>[
 {id:'db-mm',engine:'alphafold3',name:'公共 MSA 库',release:'2024',ready:true,campaignCapability:{available:true},searchStrategy:{mode:'msa'}},
 {id:'db-off',engine:'alphafold3',name:'离线库',release:'',ready:false,campaignCapability:{available:false}},
 {id:'db-cf',engine:'colabfold',name:'ColabFold 库',release:'',ready:true,campaignCapability:{available:true}}];
async function response(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};if(url.pathname==='/api/jobs')return [job];if(url.pathname==='/api/jobs/initial')return job;
 if(url.pathname==='/api/campaigns')return [];if(url.pathname==='/api/databases')return databases();if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/pipeline/config')return {prepWorkers:2,gpuWorkers:1,readyCap:64,capabilities:[{id:'alphafold3',available:true},{id:'colabfold',available:true}]};
 const p=url.pathname.split('/').filter(Boolean);
 throw new Error('Unexpected API '+url.pathname);
}
(async()=>{
 try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1450,height:900}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{try{const out=await response(new URL(route.request().url()));await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(out)});}catch(e){errors.push(String(e));await route.abort();}});
 const base=`http://127.0.0.1:${server.address().port}`;
 const go=async hash=>{await page.goto(base+'/#'+hash,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>state.view===document.querySelector('#view-container')?.dataset.view||true);await page.waitForTimeout(400);};
 const current=()=>page.evaluate(()=>[...document.querySelectorAll('.help-section.help-current')].map(s=>s.id));
 const sectionInView=id=>page.evaluate(id=>{const box=document.getElementById(id).getBoundingClientRect(),body=document.querySelector('.help-body').getBoundingClientRect();return box.top>=body.top-40&&box.top<body.bottom-40;},id);
 await go('jobs');
 // 1. Five groups, each with a heading; nothing is marked before the help opens.
 assert.deepEqual(await page.locator('.help-section').evaluateAll(items=>items.map(item=>item.id)),['help-start','help-studio','help-jobs','help-campaigns','help-keys']);
 assert.equal(await page.locator('.help-section h3.help-title').count(),5);assert.deepEqual(await current(),[]);
 checks.push('the help is grouped into start, 3D view, tasks, batches and shortcuts');
 // 2. ? on the task page marks the task section and brings it into view.
 await page.keyboard.press('?');await page.waitForSelector('#help-dialog[open]');
 assert.deepEqual(await current(),['help-jobs']);assert.equal(await sectionInView('help-jobs'),true);
 assert.equal(await page.locator('.help-current-pill:visible').count(),1);assert.match(await page.locator('#help-jobs .help-current-pill').textContent(),/当前页面/);
 checks.push('the help opens at the section of the task page');
 // 3. Reopening from another page moves the mark.
 await page.keyboard.press('Escape');await go('campaigns');await page.click('#help-button');await page.waitForSelector('#help-dialog[open]');
 assert.deepEqual(await current(),['help-campaigns']);assert.equal(await sectionInView('help-campaigns'),true);
 assert.match(await page.locator('#help-campaigns').textContent(),/存为模板/);assert.match(await page.locator('#help-campaigns').textContent(),/目标名称或目标 ID/);
 checks.push('from the batch page the help opens at the batch section, which now covers templates and target search');
 await page.keyboard.press('Escape');await go('studio');await page.keyboard.press('?');await page.waitForSelector('#help-dialog[open]');
 assert.deepEqual(await current(),['help-studio']);
 checks.push('from the structure page the 3D section is the one marked');
 // 4. All the earlier sentences are still there.
 const text=await page.textContent('#help-dialog');
 for(const phrase of ['拖动旋转','导入结构','数据导出','上一个','对比所选','保存当前视图'])assert.ok(text.includes(phrase),phrase);
 assert.match(text,/先按 G 再按/);assert.match(text,/status:失败/);assert.match(text,/完整接入方法/);
 checks.push('no earlier help sentence was lost in the regrouping');
 // 5. The dialog fits a narrow screen with the mark intact.
 await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:780});await go('jobs');await page.keyboard.press('?');await page.waitForSelector('#help-dialog[open]');
 const width=await page.evaluate(()=>document.getElementById('help-dialog').getBoundingClientRect().width);
 assert.ok(width<=390,String(width));assert.deepEqual(await current(),['help-jobs']);assert.equal(await sectionInView('help-jobs'),true);
 checks.push('the grouped help fits a 390px screen and still opens at the right section');
 assert.deepEqual(errors,[]);console.log(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));
 }catch(e){console.error(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));console.error(e);process.exitCode=1;}
 finally{await browser?.close();server?.close();}
})();
