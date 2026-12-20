/* Campaign input validation: FASTA and JSONL records with non-standard
   residues or malformed chains are rejected client-side with the offending
   record named, before any campaign is created when the preview catches them;
   valid files still reach POST /api/campaigns. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];let postCount=0,lastBody=null;
const jobs=[{id:'cs-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/cs-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/cs-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [{id:'cf-db',name:'ColabFold DB',engine:'colabfold',ready:true,campaignCapability:{available:true}}];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[{id:'reference',engine:'reference',available:true,staged:true},{id:'colabfold',engine:'colabfold',available:true,staged:true}],predictionMode:'local'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
async function setFile(page,name,content){
 await page.locator('#campaign-file').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(content)});
 await page.waitForFunction(()=>!batchInput.preview?.loading);
}
async function submitExpectError(page,text,fieldId){
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(t=>document.querySelector('#campaign-form-error').textContent.includes(t),text);
 await page.waitForFunction(f=>document.activeElement?.id===f,fieldId);
 return page.evaluate(fieldId=>{const f=document.querySelector('#'+fieldId);return {active:document.activeElement.id,invalid:f.getAttribute('aria-invalid'),describedby:f.getAttribute('aria-describedby'),error:document.querySelector('#campaign-form-error').textContent,preview:document.querySelector('#campaign-input-preview').textContent};},fieldId);
}
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/cs-1/structure')return route.fulfill({contentType:'text/plain',body:fs.readFileSync(path.join(projectRoot,'fixtures','1CRN.pdb'),'utf8')});
  if(url.pathname==='/api/campaigns'&&req.method()==='POST'){
   postCount++;try{lastBody=JSON.parse(req.postData()||'{}');}catch{}
   return route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'夹具拒绝创建'})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#campaigns`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#campaign-form');
 await page.locator('#campaign-name').fill('序列校验批次');
 // 0. Dropping a FASTA on the campaign page fills the batch file input and previews it.
 const dropped=await page.evaluate(()=>{
  const dt=new DataTransfer();dt.items.add(new File(['>dropped\nACDE\n'],'dropped.fasta',{type:'text/plain'}));
  const fire=type=>document.body.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}));
  fire('dragenter');
  const hint=document.querySelector('#drop-overlay-hint').textContent;
  const active=document.querySelector('#drop-overlay').classList.contains('is-active');
  fire('dragover');fire('drop');
  return {hint,active,name:document.querySelector('#campaign-file').files[0]?.name,overlayAfter:document.querySelector('#drop-overlay').classList.contains('is-active')};
 });
 assert.equal(dropped.active,true);assert.equal(dropped.overlayAfter,false);
 assert.ok(dropped.hint.includes('.fasta'),dropped.hint);
 assert.equal(dropped.name,'dropped.fasta');
 await page.waitForFunction(()=>document.querySelector('#campaign-input-preview').textContent.includes('dropped'));
 assert.equal(await page.locator('#import-dialog').evaluate(el=>el.open),false);
 checks.push('dropping a FASTA on the campaign page fills the batch file input and previews it instead of opening structure import');
 // 1. FASTA with non-standard residues: preview flags it and submit rejects before POST.
 await setFile(page,'bad.fasta','>bad_target\nACDXB\n');
 assert.match(await page.locator('#campaign-input-preview').textContent(),/FASTA bad_target 仅接受标准 20 种氨基酸.*X、B/);
 let r=await submitExpectError(page,'仅接受标准 20 种氨基酸','campaign-file');
 assert.equal(r.active,'campaign-file');assert.equal(r.invalid,'true');assert.ok((r.describedby||'').split(/\s+/).includes('campaign-form-error'));
 assert.ok(r.error.includes('X、B'),r.error);
 assert.equal(postCount,0,'no campaign created for an invalid FASTA');
 checks.push('FASTA with unsupported residues is flagged in the preview and rejected before creating a campaign, naming the record and characters');
 // 2. Valid FASTA creates the campaign (fixture then rejects with 422).
 await page.locator('#campaign-name').fill('序列校验批次');
 await setFile(page,'good.fasta','>good\nac de\n');
 await page.waitForFunction(()=>document.querySelector('#campaign-input-preview').textContent.includes('good'));
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('夹具拒绝创建'));
 assert.equal(postCount,1);assert.equal(lastBody.name,'序列校验批次');
 checks.push('valid lowercase/multi-line FASTA passes validation and reaches POST /api/campaigns');
 // 3. JSONL with an unsupported residue names the record and chain.
 await page.locator('#campaign-name').fill('序列校验批次');
 await setFile(page,'bad.jsonl','{"targetId":"t1","name":"J1","chains":[{"id":"A","sequence":"ACDZ"}]}\n');
 assert.match(await page.locator('#campaign-input-preview').textContent(),/JSONL 第 1 项的链 A 仅接受标准 20 种氨基酸.*Z/);
 r=await submitExpectError(page,'JSONL 第 1 项的链 A','campaign-file');
 assert.equal(r.active,'campaign-file');assert.equal(postCount,1);
 checks.push('JSONL with an unsupported residue is rejected before creating a campaign and names the record and chain');
 // 4. JSONL with an empty chains array is rejected with a clear message.
 await page.locator('#campaign-name').fill('序列校验批次');
 await setFile(page,'empty.jsonl','{"targetId":"t2","chains":[]}\n');
 r=await submitExpectError(page,'JSONL 第 1 项需要 chains 数组（至少 1 条链）','campaign-file');
 assert.equal(r.active,'campaign-file');assert.equal(postCount,1);
 checks.push('JSONL with an empty chains array is rejected with the record index');
 // 5. JSONL with missing/empty chain sequence is rejected too.
 await page.locator('#campaign-name').fill('序列校验批次');
 await setFile(page,'noseq.jsonl','{"targetId":"t3","chains":[{"id":"A","sequence":"  "}]}\n');
 r=await submitExpectError(page,'JSONL 第 1 项的第 1 条链缺少序列','campaign-file');
 assert.equal(postCount,1);
 checks.push('JSONL with an empty chain sequence is rejected with the record and chain position');
 // 6. Valid JSONL with lowercase/whitespace sequence is normalized and accepted.
 await page.locator('#campaign-name').fill('序列校验批次');
 await setFile(page,'good.jsonl','{"targetId":"t4","name":"J4","chains":[{"id":"A","sequence":"ac de"}]}\n');
 await page.waitForFunction(()=>document.querySelector('#campaign-input-preview').textContent.includes('J4'));
 await page.locator('#campaign-submit').click();
 await page.waitForFunction(()=>document.querySelector('#campaign-form-error').textContent.includes('夹具拒绝创建'));
 assert.equal(postCount,2);
 checks.push('valid JSONL passes validation and reaches POST /api/campaigns');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
