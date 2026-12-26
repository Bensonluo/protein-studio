/* Campaign monitor empty state: with no batches yet the monitor gives a
   primary action that opens the batch file picker and fills the import
   preview. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[{id:'ce-1',name:'夹具任务',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/ce-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return jobs;if(url.pathname==='/api/jobs/ce-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[{id:'reference',engine:'reference',available:true,staged:true}],predictionMode:'local'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#campaign-form');
 // 1. With no batches the monitor explains the next step and offers a file-picking action.
 await page.waitForSelector('#campaign-monitor .batch-empty [data-campaign-pick-file]');
 const empty=await page.locator('#campaign-monitor .batch-empty').textContent();
 assert.ok(empty.includes('等待一份批次清单'),empty);
 assert.ok(empty.includes('选择批次文件'),empty);
 checks.push('an empty campaign monitor offers a primary action to pick a batch file');
 // 2. The action opens the batch file chooser.
 const chooserPromise=page.waitForEvent('filechooser');
 await page.locator('[data-campaign-pick-file]').click();
 const chooser=await chooserPromise;
 assert.equal(chooser.isMultiple(),false);
 checks.push('the empty-state action opens the batch file chooser');
 // 3. Picking a file through that chooser fills the import preview.
 await chooser.setFiles({name:'picked.fasta',mimeType:'text/plain',buffer:Buffer.from('>picked_target\nACDEFGHIK\n')});
 await page.waitForFunction(()=>!batchInput.preview?.loading&&document.querySelector('#campaign-input-preview').textContent.includes('picked_target'));
 const preview=await page.locator('#campaign-input-preview').textContent();
 assert.ok(preview.includes('picked_target'),preview);
 checks.push('a file chosen from the empty state is previewed in the import form');
 // 4. The file name becomes the batch name while the name is still the default;
 // a name the reader typed is never replaced.
 assert.equal(await page.locator('#campaign-name').inputValue(),'picked');
 // Choosing a different file replaces a name the app itself suggested.
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['>second_target\nACDEFGHIK\n'],'second_target.fasta',{type:'text/plain'}));const input=document.querySelector('#campaign-file');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.waitForFunction(()=>document.querySelector('#campaign-name').value==='second_target');
 await page.evaluate(()=>{document.querySelector('#campaign-name').value='我的批次';document.querySelector('#campaign-file').dispatchEvent(new Event('change',{bubbles:true}));});
 await page.waitForTimeout(150);
 assert.equal(await page.locator('#campaign-name').inputValue(),'我的批次');
 await page.evaluate(()=>renderMain());
 assert.equal(await page.locator('#campaign-name').inputValue(),'我的批次');checks.push('the chosen file names the batch unless the name was already edited, and a full re-render keeps that name');
 await page.evaluate(()=>{state.view='jobs';renderMain();state.view='campaigns';renderMain();});
 // The default batch name carries a local date-time, so batches made at
 // different times stay distinguishable in the monitor.
 const defaultName=await page.locator('#campaign-name').inputValue();
 assert.match(defaultName,/^蛋白质结构筛选批次 \d{2}-\d{2} \d{2}:\d{2}$/);
 assert.ok(defaultName.length<120);
 checks.push('the default batch name includes the local date and time');
 // Two batches started in the same minute must not share a default name.
 const uniqueName=await page.evaluate(()=>{const base=batchDefaultName();batchState.campaigns=[{id:'c1',name:base},{id:'c2',name:base+' (2)'}];{state.view='jobs';renderMain();state.view='campaigns';renderMain();}return {base,name:document.querySelector('#campaign-name').value};});
 assert.equal(uniqueName.name,uniqueName.base+' (3)');
 assert.equal(await page.locator('#campaign-name').evaluate(el=>el.checkValidity()),true);
 checks.push('the default batch name avoids the names of existing batches');
 // 6. A file dropped on the page takes the same path as a picked file.
 await page.evaluate(()=>{batchState.campaigns=[];renderMain();});
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['>dropped_target\nACDEFGHIK\n'],'dropped_target.fasta',{type:'text/plain'}));document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));});
 await page.waitForFunction(()=>document.querySelector('#campaign-name').value==='dropped_target');
 checks.push('a batch file dropped on the page names the batch after the file');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
