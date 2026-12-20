/* Copy FASTA from the residue sequence panel. Expects one record per chain,
   grouped in chain order, with the job name in the header. Clipboard is
   intercepted in the page; UI contract fixtures only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[
 {aa:'A',chain:'A',index:0,residueNumber:1,plddt:91},{aa:'M',chain:'B',index:1,residueNumber:1,plddt:88},
 {aa:'C',chain:'A',index:2,residueNumber:2,plddt:84},{aa:'G',chain:'B',index:3,residueNumber:2,plddt:80}
];
const job={id:'sc-job',name:'双链夹具',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AC'},{id:'B',sequence:'MG'}],result:{structureUrl:'/api/jobs/sc-job/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}};
const files={'sc-job/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [job];
 if(url.pathname==='/api/jobs/sc-job')return job;
 if(url.pathname==='/api/campaigns'||url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
fs.mkdirSync(artifacts,{recursive:true});
server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.__copied=[];window.__clipFail=false;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.__clipFail)throw new Error('denied');window.__copied.push(text);}}});
 });
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('.sequence-panel #sequence-copy');
 const expected='>双链夹具 chain A\nAC\n>双链夹具 chain B\nMG';
 // 1. The control sits in the sequence panel heading and reads as a plain action.
 assert.equal(await page.locator('.sequence-panel .panel-heading #sequence-copy').count(),1);
 assert.equal((await page.locator('#sequence-copy').textContent()).trim(),'复制 FASTA');
 checks.push('sequence panel heading offers 复制 FASTA');
 // 1b. The adjacent download action saves the same FASTA as a .fasta file named after the job.
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#sequence-download').click()]);
 assert.equal(download.suggestedFilename(),'sc-job.fasta');
 const stream=await download.createReadStream();const chunks=[];for await(const chunk of stream)chunks.push(chunk);
 assert.equal(Buffer.concat(chunks).toString('utf8'),expected+'\n');
 assert.equal((await page.locator('#sequence-download').textContent()).trim(),'下载 FASTA');
 assert.match(await page.locator('#toast-container .toast').last().textContent(),/已下载 FASTA 文件/);
 checks.push('download saves per-chain FASTA named after the job');
 // 2. Copy writes one FASTA record per chain (interleaved residues stay grouped by chain).
 await page.locator('#sequence-copy').click();
 await page.waitForFunction(()=>window.__copied.length===1);
 assert.deepEqual(await page.evaluate(()=>window.__copied),[expected]);
 assert.equal((await page.locator('#sequence-copy').textContent()).trim(),'已复制');
 assert.equal((await page.locator('#sequence-copy-status').textContent()).trim(),'序列已复制为 FASTA');
 const toast=await page.locator('#toast-container .toast').last().textContent();
 assert.match(toast,/已复制 FASTA 序列/);
 checks.push('copy writes grouped per-chain FASTA and confirms');
 // 3. Feedback returns to the idle label and clears the status text.
 await page.waitForFunction(()=>document.querySelector('#sequence-copy').textContent.trim()==='复制 FASTA',{timeout:4000});
 assert.equal((await page.locator('#sequence-copy-status').textContent()).trim(),'');
 checks.push('copy feedback resets to idle');
 // 4. When the async Clipboard API rejects, the selection-based fallback still copies.
 await page.evaluate(()=>{window.__clipFail=true;window.__fallback=null;const original=document.execCommand.bind(document);window.__execOriginal=original;document.execCommand=cmd=>{if(cmd==='copy'){const a=document.activeElement;window.__fallback=a&&a.value;return true;}return original(cmd);};});
 await page.locator('#sequence-copy').click();
 await page.waitForFunction(()=>window.__fallback!==null);
 assert.equal(await page.evaluate(()=>window.__fallback),expected);
 assert.equal((await page.locator('#sequence-copy').textContent()).trim(),'已复制');
 checks.push('fallback copy path produces the same FASTA');
 // 5. When both paths fail the user is told instead of seeing a false confirmation.
 await page.evaluate(()=>{document.execCommand=()=>false;window.__copied=[];});
 await page.waitForFunction(()=>document.querySelector('#sequence-copy').textContent.trim()==='复制 FASTA',{timeout:4000});
 await page.locator('#sequence-copy').click();
 await page.waitForFunction(()=>[...document.querySelectorAll('#toast-container .toast')].some(t=>t.textContent.includes('复制失败')));
 assert.equal((await page.locator('#sequence-copy').textContent()).trim(),'复制 FASTA');
 checks.push('failed copy reports an error toast and keeps the idle label');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors}));
}catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
