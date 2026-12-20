/* Job form parameter validation: duplicate or too many seeds, out-of-range
   sample counts and Recycles values, and the AlphaFold 2 monomer rule are
   caught before submission with the message tied to the offending field and
   focus moved to it. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
let server,browser;const checks=[],errors=[];let postCount=0,lastPayload=null;
const jobs=[{id:'jp-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/jp-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const engines=[
 {id:'reference',name:'参考结构',available:true,defaultNumSamples:1,maxNumSamples:20},
 {id:'alphafold3',name:'AlphaFold 3',available:true,defaultNumSamples:5,maxNumSamples:20},
 {id:'alphafold2',name:'AlphaFold 2',available:true,defaultNumSamples:1,maxNumSamples:20},
 {id:'colabfold',name:'ColabFold',available:true,defaultNumSamples:5,maxNumSamples:5}
];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines,pipeline:{predictionMode:'local'}};
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'泛素示例',chains:[{id:'A',sequence:'MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG'}]};
 if(url.pathname==='/api/jobs'&&url.search==='')return jobs;
 if(url.pathname==='/api/jobs/jp-1')return jobs[0];
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
async function submitExpectError(page,text,fieldId){
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(t=>document.querySelector('#form-error').textContent.includes(t),text);
 return page.evaluate(fieldId=>{const f=document.querySelector('#'+fieldId);return {active:document.activeElement.id,invalid:f.getAttribute('aria-invalid'),describedby:f.getAttribute('aria-describedby'),error:document.querySelector('#form-error').textContent};},fieldId);
}
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname==='/api/jobs/jp-1/structure')return route.fulfill({contentType:'text/plain',body:read('1CRN.pdb')});
  if(url.pathname==='/api/jobs'&&req.method()==='POST'){
   postCount++;try{lastPayload=JSON.parse(req.postData()||'{}');}catch{}
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({id:'jp-2',name:'新任务',engine:lastPayload?.engine||'alphafold2',status:'queued',chains:lastPayload?.chains||[],result:null})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.locator('#new-job-button').click();
 await page.waitForSelector('#job-dialog[open]');
 await page.waitForFunction(()=>document.querySelector('#sequence-input').value.includes('MQIFVK'));
 await page.locator('[data-engine="alphafold3"]').click();
 await page.locator('#job-name').fill('参数校验');
 // 1. Duplicate seeds are rejected before any request, focusing the seeds field.
 await page.locator('#job-seeds').fill('1, 2, 2');
 let r=await submitExpectError(page,'随机种子不能重复','job-seeds');
 assert.equal(r.active,'job-seeds');assert.equal(r.invalid,'true');assert.ok((r.describedby||'').split(/\s+/).includes('form-error'));
 assert.equal(postCount,0);
 checks.push('duplicate seeds are rejected client-side and focus the seeds field');
 // 2. More than 20 seeds are rejected with the count named.
 await page.locator('#job-seeds').fill(Array.from({length:21},(_,i)=>String(i+1)).join(','));
 r=await submitExpectError(page,'随机种子最多 20 个','job-seeds');
 assert.equal(r.active,'job-seeds');assert.ok(r.error.includes('当前为 21 个'),r.error);assert.equal(postCount,0);
 checks.push('more than 20 seeds are rejected with the count named');
 await page.locator('#job-seeds').fill('1, 2');
 // 3. Out-of-range sample count focuses the samples field.
 await page.locator('#job-samples').fill('21');
 r=await submitExpectError(page,'每种子采样数需为 1–20 的整数','job-samples');
 assert.equal(r.active,'job-samples');assert.equal(r.invalid,'true');assert.equal(postCount,0);
 await page.locator('#job-samples').fill('0');
 r=await submitExpectError(page,'每种子采样数需为 1–20 的整数','job-samples');
 assert.equal(r.active,'job-samples');assert.equal(postCount,0);
 checks.push('out-of-range sample counts are rejected and focus the sample field');
 // Editing clears the invalid marker.
 await page.locator('#job-samples').dispatchEvent('input');
 await page.waitForFunction(()=>document.querySelector('#form-error').textContent==='');
 assert.equal(await page.locator('#job-samples').getAttribute('aria-invalid'),null);
 // 4. Out-of-range Recycles focuses the Recycles field.
 await page.locator('#job-samples').fill('5');
 await page.locator('#job-recycles').fill('51');
 r=await submitExpectError(page,'Recycles 需为 1–50 的整数','job-recycles');
 assert.equal(r.active,'job-recycles');assert.equal(r.invalid,'true');assert.equal(postCount,0);
 await page.locator('#job-recycles').fill('3');
 checks.push('out-of-range Recycles values are rejected and focus the Recycles field');
 // 5. ColabFold caps samples at its engine maximum (5).
 await page.locator('[data-engine="colabfold"]').click();
 await page.locator('#job-samples').fill('6');
 r=await submitExpectError(page,'每种子采样数需为 1–5 的整数','job-samples');
 assert.equal(r.active,'job-samples');assert.equal(postCount,0);
 checks.push('the sample cap follows the selected engine (ColabFold 1-5)');
 // 6. AlphaFold 2 monomer requires one sample per seed; a multimer may use more.
 await page.locator('[data-engine="alphafold2"]').click();
 await page.locator('#job-samples').fill('5');
 r=await submitExpectError(page,'AlphaFold 2 单体预测每次只生成 1 个模型','job-samples');
 assert.equal(r.active,'job-samples');assert.equal(postCount,0);
 await page.locator('#sequence-input').fill('>Chain_A\nMQIFVKTLTGK\n>Chain_B\nMQIFVKTLTGK');
 await page.locator('#job-samples').dispatchEvent('input');
 await page.locator('#submit-job-button').click();
 await page.waitForFunction(()=>!document.querySelector('#job-dialog').open);
 assert.equal(postCount,1);
 assert.equal(lastPayload.numSamples,5);assert.equal(lastPayload.chains.length,2);assert.equal(lastPayload.engine,'alphafold2');
 checks.push('AlphaFold 2 monomer rejects more than one sample, while a multimer submits with the same settings');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
