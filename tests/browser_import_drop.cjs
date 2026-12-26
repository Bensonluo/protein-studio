/* Drag-and-drop structure import: dropping a structure file anywhere on the
   page opens the import dialog with that file, the overlay follows drag state,
   unsupported files and multi-file drops report a clear error, and drops are
   ignored while another modal dialog is open. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[{id:'drop-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/drop-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/drop-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
async function dispatchDrag(page,type,files){
 return page.evaluate(({type,files})=>{
  const dt=new DataTransfer();
  for(const f of files)dt.items.add(new File([f.content],f.name,{type:'text/plain'}));
  const event=new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt});
  document.body.dispatchEvent(event);
  return {prevented:event.defaultPrevented,dropEffect:dt.dropEffect};
 },{type,files});
}
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/drop-1/structure')return route.fulfill({contentType:'chemical/x-pdb',body:fs.readFileSync(path.join(projectRoot,'fixtures','1CRN.pdb'),'utf8')});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id], .job-list [data-job-id]').length>=0&&document.querySelector('#drop-overlay'));
 // 1. Dragenter with a file shows the overlay and allows the drop.
 const enter=await dispatchDrag(page,'dragenter',[{name:'model.pdb',content:'ATOM'}]);
 assert.equal(enter.prevented,true,'dragenter with files should be accepted');
 await page.waitForFunction(()=>document.querySelector('#drop-overlay').classList.contains('is-active'));
 const over=await dispatchDrag(page,'dragover',[{name:'model.pdb',content:'ATOM'}]);
 assert.equal(over.prevented,true,'dragover must be prevented to allow drop');
 checks.push('dragging a file over the page shows the drop overlay and accepts the drop');
 // 2. Leaving the window hides the overlay.
 await dispatchDrag(page,'dragleave',[{name:'model.pdb',content:'ATOM'}]);
 await page.waitForFunction(()=>!document.querySelector('#drop-overlay').classList.contains('is-active'));
 checks.push('leaving the page hides the drop overlay');
 // 3. Dropping a .pdb opens the import dialog with the dropped file.
 const drop=await dispatchDrag(page,'drop',[{name:'dropped-model.pdb',content:'ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 50.00           C\n'}]);
 assert.equal(drop.prevented,true);
 await page.waitForFunction(()=>document.querySelector('#import-dialog').open);
 assert.equal(await page.locator('#import-filename').textContent(),'dropped-model.pdb');
 assert.equal(await page.textContent('#import-jobname'),'，任务名称：dropped-model');
 assert.equal(await page.evaluate(()=>document.querySelector('#drop-overlay').classList.contains('is-active')),false);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'import-source');
 checks.push('dropping a structure file opens the import dialog with that file, focuses the source select, and hides the overlay, and previews the job name');
 // 4. An unsupported file type is rejected with an error toast instead of opening the dialog.
 await page.evaluate(()=>document.querySelector('#import-dialog').close());
 await dispatchDrag(page,'drop',[{name:'notes.txt',content:'hello'}]);
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast')].some(t=>t.textContent.includes('仅支持')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 const alertToast=await page.evaluate(()=>{const t=[...document.querySelectorAll('.toast')].find(x=>x.textContent.includes('仅支持'));return {role:t.getAttribute('role')};});
 assert.equal(alertToast.role,'alert');
 checks.push('dropping an unsupported file type reports a clear error and keeps the dialog closed');
 // 5. Dropping multiple files at once is rejected with a clear error.
 await dispatchDrag(page,'drop',[{name:'a.pdb',content:'ATOM'},{name:'b.pdb',content:'ATOM'}]);
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast')].some(t=>t.textContent.includes('一次只能导入一个结构文件')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('dropping several files at once reports that only one structure file can be imported');
 // 6. Drops are ignored while another modal dialog (new job) is open.
 await page.evaluate(()=>document.querySelector('#job-dialog').showModal());
 await dispatchDrag(page,'dragenter',[{name:'model.pdb',content:'ATOM'}]);
 assert.equal(await page.evaluate(()=>document.querySelector('#drop-overlay').classList.contains('is-active')),false);
 await dispatchDrag(page,'drop',[{name:'model.pdb',content:'ATOM'}]);
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 await page.evaluate(()=>document.querySelector('#job-dialog').close());
 checks.push('drops are ignored while the new-job dialog is open');
 // 7. The help dialog documents drag-and-drop import.
 assert.ok(await page.evaluate(()=>document.querySelector('#help-dialog').textContent.includes('拖到页面')));
 checks.push('the help dialog documents drag-and-drop structure import');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
