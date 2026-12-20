/* Job form sequence validation: invalid residues and empty FASTA chains are
   flagged live under the sequence box, block submission on the client with a
   message naming the offending characters/chain through the error summary, and
   focus the sequence field instead of waiting for a backend rejection.
   Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
let server,browser;const checks=[],errors=[];let postCount=0;
const jobs=[{id:'sv-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/sv-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',name:'参考结构',available:true},{id:'alphafold3',name:'AlphaFold 3',available:true}],pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'泛素示例',chains:[{id:'A',sequence:'MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG'}]};
 if(url.pathname==='/api/jobs'&&url.search==='')return jobs;
 if(url.pathname==='/api/jobs/sv-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
const metaState=page=>page.evaluate(()=>{const el=document.querySelector('#input-residue-count');return {text:el.textContent,invalid:el.classList.contains('is-invalid')};});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/sv-1/structure')return route.fulfill({contentType:'text/plain',body:read('1CRN.pdb')});
  if(url.pathname==='/api/jobs'&&req.method()==='POST'){
   postCount++;
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'sv-2',name:'新任务',engine:'alphafold3',status:'queued',chains:[{id:'A',sequence:'MQIFVKTLTGK'}],result:null})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');
 await page.waitForFunction(()=>document.querySelector('#sequence-input').value.includes('MQIFVK'));
 await page.locator('[data-engine="alphafold3"]').click();
 // 1. Unsupported characters are flagged live under the sequence box, naming each character.
 await page.locator('#sequence-input').fill('>Chain_A\nMKTAYXB');
 let meta=await metaState(page);
 assert.equal(meta.invalid,true);
 assert.ok(meta.text.includes('含 2 个不支持字符：X、B'),meta.text);
 checks.push('typing unsupported residues shows a live warning listing the offending characters');
 // 2. A valid sequence clears the live warning and shows the residue/chain summary.
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK');
 meta=await metaState(page);
 assert.deepEqual(meta,{text:'11 个残基 · 1 条链',invalid:false});
 checks.push('a valid sequence clears the warning and restores the residue summary');
 // 3. An empty FASTA record is flagged live by its title.
 await page.locator('#sequence-input').fill('>Chain_A\n>Chain_B\nMQIFVKTLTGK');
 meta=await metaState(page);
 assert.equal(meta.invalid,true);
 assert.ok(meta.text.includes('链 Chain_A 缺少序列'),meta.text);
 checks.push('an empty FASTA record is flagged live by its title');
 // 4. Submitting unsupported residues is blocked on the client, naming the characters,
 //    and focuses the sequence field without sending a request.
 await page.locator('#sequence-input').fill('>Chain_A\nMKTAYXB');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('不支持字符'));
 const bad=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid'),describedby:document.querySelector('#sequence-input').getAttribute('aria-describedby'),error:document.querySelector('#form-error').textContent}));
 assert.equal(bad.active,'sequence-input');
 assert.equal(bad.invalid,'true');
 assert.ok((bad.describedby||'').split(/\s+/).includes('form-error'));
 assert.ok(bad.error.includes('2 个不支持字符：X、B'),bad.error);
 assert.equal(postCount,0,'invalid residues must not reach the API');
 checks.push('submitting unsupported residues is blocked client-side, names them, and focuses the sequence field');
 // 5. Submitting an empty chain is blocked with a message naming the chain.
 await page.locator('#sequence-input').fill('>Chain_A\n>Chain_B\nMQIFVKTLTGK');
 await page.locator('#sequence-input').dispatchEvent('input');
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent==='');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('缺少氨基酸序列'));
 const empty=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid'),error:document.querySelector('#form-error').textContent}));
 assert.equal(empty.active,'sequence-input');assert.equal(empty.invalid,'true');
 assert.ok(empty.error.includes('链 Chain_A '),empty.error);
 assert.equal(postCount,0,'empty chains must not reach the API');
 checks.push('submitting an empty FASTA chain is blocked with a message naming the chain and focuses the sequence field');
 // 6. Fixing the sequence lets the same form submit successfully.
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>!document.querySelector('#job-dialog').open);
 assert.equal(postCount,1);
 assert.equal(await page.locator('#form-error').textContent(),'');
 checks.push('a corrected sequence submits normally and closes the dialog');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
