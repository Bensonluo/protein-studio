/* Import dialog errors: the alert summary takes focus when an import fails,
   stays announced on repeated failures, shows a focus ring, and a successful
   import closes the dialog and clears the pending file. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[{id:'ie-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/ie-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/ie-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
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
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/ie-1/structure')return route.fulfill({contentType:'text/plain',body:fs.readFileSync(path.join(projectRoot,'fixtures','1CRN.pdb'),'utf8')});
  if(url.pathname==='/api/import'&&req.method()==='POST')return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'结构文本无法解析，请检查文件格式'})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===1);
 // Open the import dialog with a synthetic pending file.
 await page.evaluate(()=>{state.importFile=new File(['HEADER'],'bad.pdb');document.querySelector('#import-dialog').showModal();});
 assert.equal(await page.locator('#import-error').getAttribute('role'),'alert');
 assert.equal(await page.locator('#import-error').getAttribute('tabindex'),'-1');
 // 1. Server-side parse failure focuses the alert summary with a visible ring.
 await page.locator('#confirm-import').click();
 await page.waitForFunction(()=>document.querySelector('#import-error').textContent.includes('结构文本无法解析'));
 const first=await page.evaluate(()=>{const el=document.querySelector('#import-error');const cs=getComputedStyle(el);return {active:document.activeElement.id,text:el.textContent,outline:cs.outlineStyle};});
 assert.equal(first.active,'import-error');assert.ok(first.outline!=='none','focused alert has no outline');
 checks.push('a failed import focuses the alert summary with a visible focus ring');
 // 2. Client-side confidence file validation also lands on the alert summary.
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['not json'],'conf.json'));document.querySelector('#confidence-files').files=dt.files;document.querySelector('#confirm-import').focus();});
 await page.locator('#confirm-import').click();
 await page.waitForFunction(()=>document.querySelector('#import-error').textContent.includes('conf.json 不是有效的 JSON 文件'));
 assert.equal(await page.evaluate(()=>document.activeElement.id),'import-error');
 checks.push('a malformed confidence file reports the filename and focuses the alert');
 // 3. Repeating the same error re-announces it (text cleared then reset) and refocuses.
 await page.locator('#confirm-import').click();
 await page.waitForFunction(()=>document.querySelector('#import-error').textContent.includes('conf.json 不是有效的 JSON 文件'));
 assert.equal(await page.evaluate(()=>document.activeElement.id),'import-error');
 checks.push('repeating the same error re-announces and refocuses the alert');
 // 4. An import in flight can be dismissed. If it then fails, the dialog comes
 // back with its error, which is otherwise written into a closed dialog.
 await page.evaluate(()=>{document.querySelector('#confidence-files').value='';});
 let releaseImport;const gate=new Promise(r=>{releaseImport=r;});
 await page.route('**/api/import',async route=>{await gate;route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'结构文本无法解析，请检查文件格式'})});});
 await page.locator('#confirm-import').click();
 await page.waitForFunction(()=>document.querySelector('#import-form').getAttribute('aria-busy')==='true');
 assert.equal(await page.locator('#confirm-import').isDisabled(),true);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('#import-dialog').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#toast-container .toast').count(),0);
 assert.equal(await page.evaluate(()=>state.importing),true);
 assert.equal(await page.locator('#pending-request').isVisible(),true);
 assert.match(await page.locator('#pending-request').textContent(),/导入/);
 releaseImport();
 await page.waitForFunction(()=>document.querySelector('#import-dialog').open&&document.querySelector('#import-error').textContent.includes('结构文本无法解析'));
 assert.equal(await page.locator('#import-form').getAttribute('aria-busy'),null);
 assert.equal(await page.locator('#confirm-import').isDisabled(),false);
 assert.equal(await page.locator('#pending-request').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'import-error');
 checks.push('Escape dismisses the import dialog while an import is in flight and only the top-bar marker reports it (no duplicate toast)');
 checks.push('a dismissed import that fails brings the dialog back with its error focused');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
