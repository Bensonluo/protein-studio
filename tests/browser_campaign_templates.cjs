/* The import form's settings can be saved as a template and applied again:
   a template holds the engine, database, execution location and sampling
   numbers but never the batch name, the file or the fixed target; applying
   one sets the engine first, keeps whatever is not selectable any more and
   says so; deleting needs a second click; at most 20 are kept. Isolated
   static server and stubbed API only. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const root=path.resolve(__dirname,'..');
const checks=[],errors=[];let browser,server,dbReady=true;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const campaigns=[{id:'tpl-alpha',name:'Alpha 批次',engine:'reference',status:'active',sealed:false,totalItems:0,counts:{},settings:{}}];
const job={id:'initial',name:'UI fixture',engine:'reference',status:'queued',chains:[]};
const databases=()=>[
 {id:'db-mm',engine:'alphafold3',name:'公共 MSA 库',release:'2024',ready:dbReady,campaignCapability:{available:true},searchStrategy:{mode:'msa'}},
 {id:'db-off',engine:'alphafold3',name:'离线库',release:'',ready:false,campaignCapability:{available:false}},
 {id:'db-cf',engine:'colabfold',name:'ColabFold 库',release:'',ready:true,campaignCapability:{available:true}}];
async function response(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};if(url.pathname==='/api/jobs')return [job];if(url.pathname==='/api/jobs/initial')return job;
 if(url.pathname==='/api/campaigns')return campaigns;if(url.pathname==='/api/databases')return databases();if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/pipeline/config')return {prepWorkers:2,gpuWorkers:1,readyCap:64,capabilities:[{id:'alphafold3',available:true},{id:'colabfold',available:true}]};
 const p=url.pathname.split('/').filter(Boolean);if(p[1]==='campaigns'&&p[3]==='items')return {items:[],total:0};if(p[1]==='campaigns')return campaigns[0];
 throw new Error('Unexpected API '+url.pathname);
}
const waitIdle=page=>page.waitForFunction(()=>!batchState.loading&&!batchState.refreshQueued);
const formValues=page=>page.evaluate(()=>Object.fromEntries(['campaign-engine','campaign-database','campaign-placement','campaign-seeds','campaign-samples'].map(id=>[id,document.getElementById(id).value])));
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('foldspace.batchTemplates')));
const toastText=async(page,pattern)=>{for(let i=0;i<100;i++){const texts=await page.locator('#toast-container .toast-message').allTextContents();if(texts.length&&pattern.test(texts.at(-1)))return texts.at(-1);await pause(20);}return page.locator('#toast-container .toast-message').last().textContent();};
const toastsGone=page=>page.evaluate(()=>{document.querySelectorAll('#toast-container .toast-close').forEach(b=>b.click());});
(async()=>{
 try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{try{const out=await response(new URL(route.request().url()));await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(out)});}catch(e){errors.push(String(e));await route.abort();}});
 const open=async()=>{await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>batchState.loaded&&state.job);await page.selectOption('#campaign-select','tpl-alpha');await waitIdle(page);};
 await open();
 // 1. The template row starts with nothing to apply and no name box.
 assert.deepEqual(await page.locator('#campaign-template option').allTextContents(),['套用已保存的设置…']);
 assert.equal(await page.locator('#campaign-template-remove').isHidden(),true);assert.equal(await page.locator('#campaign-template-save-group').isHidden(),true);
 checks.push('the template row starts empty, without a delete button or a name box');
 // 2. Save the current settings under a typed name.
 await page.selectOption('#campaign-engine','alphafold3');await page.selectOption('#campaign-database','db-mm');
 await page.selectOption('#campaign-placement','hybrid');await page.fill('#campaign-seeds','3');await page.fill('#campaign-samples','8');await page.fill('#campaign-name','不该进模板的批次名');
 await page.click('#campaign-template-save');assert.equal(await page.locator('#campaign-template-save-group').isVisible(),true);assert.equal(await page.locator('#campaign-template-name').inputValue(),'AlphaFold 3');
 await page.fill('#campaign-template-name','AF3 高精度');
 await page.click('#campaign-template-confirm');
 assert.match(await toastText(page,/已保存模板「AF3 高精度」/),/已保存模板「AF3 高精度」/);await toastsGone(page);assert.equal(await page.locator('#campaign-template-save-group').isHidden(),true);
 let list=await stored(page);assert.equal(list.length,1);assert.equal(list[0].name,'AF3 高精度');
 assert.deepEqual(list[0].fields,{'campaign-engine':'alphafold3','campaign-database':'db-mm','campaign-placement':'hybrid','campaign-seeds':'3','campaign-samples':'8' });
 assert.deepEqual(await page.locator('#campaign-template option').allTextContents(),['套用已保存的设置…','AF3 高精度 · AlphaFold 3 · 公共 MSA 库']);
 checks.push('the engine, database, placement and sampling numbers are saved under a name; the batch name, file and target are not');
 // 3. Change everything, then apply the template: all of it comes back, including the dependent database list.
 await page.selectOption('#campaign-engine','colabfold');await page.selectOption('#campaign-placement','local');await page.fill('#campaign-seeds','1');await page.fill('#campaign-samples','1');
 assert.equal((await formValues(page))['campaign-database'],'');
 await page.selectOption('#campaign-template',list[0].id);
 assert.deepEqual(await formValues(page),{'campaign-engine':'alphafold3','campaign-database':'db-mm','campaign-placement':'hybrid','campaign-seeds':'3','campaign-samples':'8' });
 assert.match(await page.locator('#campaign-search-strategy').textContent(),/本次导入将绑定/);assert.equal(await page.locator('#campaign-template-remove').isVisible(),true);assert.match(await toastText(page,/已套用「AF3 高精度」。/),/已套用「AF3 高精度」。/);await toastsGone(page);
 assert.equal(await page.inputValue('#campaign-name'),'不该进模板的批次名');
 checks.push('applying a template restores every saved setting, the database after the engine, and leaves the batch name alone');
 // 4. A redraw keeps the templates and the selection.
 await page.evaluate(()=>renderMain());
 assert.equal(await page.inputValue('#campaign-template'),list[0].id);assert.equal(await page.inputValue('#campaign-database'),'db-mm');
 assert.match(await page.locator('#campaign-search-strategy').textContent(),/本次导入将绑定/);
 checks.push('a full redraw keeps the saved templates, the selected one and the chosen database with its search strategy');
 // 4b. The same redraw keeps an engine and database chosen by hand.
 await page.selectOption('#campaign-engine','colabfold');await page.selectOption('#campaign-database','db-cf');await page.evaluate(()=>renderMain());
 assert.equal(await page.inputValue('#campaign-engine'),'colabfold');assert.equal(await page.inputValue('#campaign-database'),'db-cf');
 checks.push('a full redraw also keeps an engine and database chosen by hand');
 // 5. What is not selectable any more is skipped and named.
 dbReady=false;await page.selectOption('#campaign-engine','colabfold');await page.selectOption('#campaign-database','db-cf');await page.fill('#campaign-samples','2');
 await page.evaluate(()=>refreshCampaignData());await waitIdle(page);
 await page.selectOption('#campaign-template',list[0].id);
 const after=await formValues(page);assert.equal(after['campaign-engine'],'alphafold3');assert.equal(after['campaign-database'],'');assert.equal(after['campaign-samples'],'8');assert.equal(after['campaign-placement'],'hybrid');
 assert.match(await toastText(page,/已套用「AF3 高精度」；[\s\S]*数据库[\s\S]*当前不可用/),/已套用「AF3 高精度」；[\s\S]*数据库[\s\S]*当前不可用/);await toastsGone(page);
 checks.push('a template whose database went offline applies the rest and says which setting was kept');
 // 6. An empty name is refused and the limit of 20 holds.
 await page.evaluate(()=>renderMain());await page.click('#campaign-template-save');await page.fill('#campaign-template-name','   ');await page.click('#campaign-template-confirm');assert.match(await toastText(page,/起个名字/),/起个名字/);await toastsGone(page);
 assert.equal((await stored(page)).length,1);assert.equal(await page.locator('#campaign-template-save-group').isVisible(),true);
 await page.click('#campaign-template-cancel');assert.equal(await page.locator('#campaign-template-save-group').isHidden(),true);
 const many=Array.from({length:20},(_,n)=>({id:'t'+n,name:'模板 '+n,fields:{'campaign-engine':'reference'}}));
 await page.evaluate(items=>localStorage.setItem('foldspace.batchTemplates',JSON.stringify(items)),many);await open();
 assert.equal(await page.locator('#campaign-template option').count(),21);
 await page.click('#campaign-template-save');await page.fill('#campaign-template-name','第二十一个');await page.click('#campaign-template-confirm');assert.match(await toastText(page,/最多保存 20 个模板/),/最多保存 20 个模板/);await toastsGone(page);assert.equal((await stored(page)).length,20);
 checks.push('a template needs a name, and no more than 20 are kept');
 // 7. Deleting takes a second click, and leaving the template disarms it.
 await page.selectOption('#campaign-template','t7');await page.click('#campaign-template-remove');assert.equal(await page.locator('#campaign-template-remove').textContent(),'再点一次确认删除');assert.equal((await stored(page)).length,20);
 await page.selectOption('#campaign-template','t8');assert.equal(await page.locator('#campaign-template-remove').textContent(),'删除这个模板');
 await page.click('#campaign-template-remove');await page.click('#campaign-template-remove');
 list=await stored(page);assert.equal(list.length,19);assert.equal(list.some(item=>item.id==='t8'),false);assert.equal(await page.locator('#campaign-template-remove').isHidden(),true);
 checks.push('a template is deleted only by a second click on the same one');
 // 8. Damaged storage is ignored rather than breaking the form.
 await page.evaluate(()=>localStorage.setItem('foldspace.batchTemplates','{"a":1}'));await open();
 assert.deepEqual(await page.locator('#campaign-template option').allTextContents(),['套用已保存的设置…']);assert.equal(await page.inputValue('#campaign-engine'),'alphafold3');
 checks.push('unreadable stored templates are ignored');
 // 9. The row fits a narrow screen.
 await page.setViewportSize({width:390,height:844});await open();await page.click('#campaign-template-save');
 const box=await page.locator('#campaign-template-save-group').evaluate(el=>({right:el.getBoundingClientRect().right,width:document.documentElement.scrollWidth}));
 assert.ok(box.right<=390&&box.width<=390,JSON.stringify(box));
 checks.push('the template row and the name box fit a 390px screen');
 assert.deepEqual(errors,[]);console.log(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));
 }catch(e){console.error(checks.map((c,n)=>`${n+1}. ok ${c}`).join('\n'));console.error(e);process.exitCode=1;}
 finally{await browser?.close();server?.close();}
})();
