/* Residue limit feedback: the configured PROTEIN_STUDIO_MAX_RESIDUES
   (maxResiduesPerTarget in /api/system.pipeline) is surfaced live under the
   sequence box and enforced before submission - total length for a complex,
   per-chain length for batch mode - with focus moved to the sequence field.
   Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
let server,browser;const checks=[],errors=[];let postCount=0,batchCount=0;
const jobs=[{id:'rl-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/rl-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const LIMIT=10;
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',name:'参考结构',available:true,defaultNumSamples:1,maxNumSamples:20},{id:'alphafold3',name:'AlphaFold 3',available:true,defaultNumSamples:5,maxNumSamples:20}],pipeline:{predictionMode:'local',maxResiduesPerTarget:LIMIT}};
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'泛素示例',chains:[{id:'A',sequence:'MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG'}]};
 if(url.pathname==='/api/jobs'&&url.search==='')return jobs;
 if(url.pathname==='/api/jobs/rl-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers',maxResiduesPerTarget:LIMIT};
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
  if(url.pathname==='/api/jobs/rl-1/structure')return route.fulfill({contentType:'text/plain',body:read('1CRN.pdb')});
  if(url.pathname==='/api/jobs'&&req.method()==='POST'){postCount++;return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'rl-2',name:'新任务',engine:'alphafold3',status:'queued',chains:[],result:null})});}
  if(url.pathname==='/api/jobs/batch'&&req.method()==='POST'){batchCount++;return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({count:2,jobs:[{id:'rl-3',name:'批任务',engine:'alphafold3',status:'queued',chains:[],result:null}]})});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');
 await page.waitForFunction(()=>document.querySelector('#sequence-input').value.includes('MQIFVK'));
 await page.locator('[data-engine="alphafold3"]').click();
 // 1. A complex longer than the configured limit is flagged live under the box.
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK');
 let meta=await metaState(page);
 assert.equal(meta.invalid,true);
 assert.ok(meta.text.includes('超过当前上限 10'),meta.text);
 checks.push('a complex longer than the configured residue limit is flagged live');
 // 2. Submitting it is blocked client-side, names the length and limit, and focuses the sequence field.
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('超过当前上限'));
 const over=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid'),error:document.querySelector('#form-error').textContent}));
 assert.equal(over.active,'sequence-input');assert.equal(over.invalid,'true');
 assert.ok(over.error.includes('序列总长度 11 个残基'),over.error);
 assert.ok(over.error.includes('PROTEIN_STUDIO_MAX_RESIDUES'),over.error);
 assert.equal(postCount,0);
 checks.push('submitting a complex over the residue limit is blocked with the limit named and focuses the sequence field');
 // 3. Two chains that each fit under the limit but sum above it are also blocked in complex mode.
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTL\n>Chain_B\nMQIFVKTL');
 await page.locator('#sequence-input').dispatchEvent('input');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('序列总长度 16 个残基'));
 assert.equal(await page.evaluate(()=>document.activeElement.id),'sequence-input');
 assert.equal(postCount,0);
 checks.push('a complex whose chains together exceed the limit is blocked with the total length');
 // 4. In batch mode the limit applies per independent job, so the same two chains are allowed.
 await page.locator('#input-mode').selectOption('batch');
 await page.waitForFunction(()=>document.querySelector('#input-residue-count').textContent.includes('2 个独立任务'));
 meta=await metaState(page);
 assert.equal(meta.invalid,false,meta.text);
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>!document.querySelector('#job-dialog').open);
 assert.equal(batchCount,1);assert.equal(postCount,0);
 checks.push('in batch mode the limit applies per chain, so two fitting chains submit successfully');
 // 5. In batch mode a single over-limit chain is flagged live and blocked, naming the chain.
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');
 await page.locator('[data-engine="alphafold3"]').click();
 await page.locator('#input-mode').selectOption('batch');
 await page.locator('#sequence-input').fill('>LongChain\nMQIFVKTLTGK');
 meta=await metaState(page);
 assert.equal(meta.invalid,true);
 assert.ok(meta.text.includes('链 LongChain 长度 11 个残基，超过上限 10'),meta.text);
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent.includes('链 LongChain 长度 11 个残基'));
 const batchOver=await page.evaluate(()=>({active:document.activeElement.id,invalid:document.querySelector('#sequence-input').getAttribute('aria-invalid')}));
 assert.equal(batchOver.active,'sequence-input');assert.equal(batchOver.invalid,'true');
 assert.equal(batchCount,1);
 checks.push('in batch mode an over-limit chain is flagged live and blocked with the chain named');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
