/* Toast / status message accessibility: confirmations announce politely and
   auto-dismiss (paused while hovered), errors use role=alert and persist
   until dismissed, every toast has a labelled close button, and the stack is
   capped. Fixture server only; no backend. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[{id:'js-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:2,chains:[{id:'A',sequence:'A'}],result:{structureUrl:'/api/jobs/js-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(url.pathname==='/api/jobs/js-1')return jobs[0];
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
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(payload(new URL(route.request().url())))}));
 await page.goto(`http://127.0.0.1:${server.address().port}/#jobs`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#job-search');
 // 1. Containers: a named notification region plus a persistent polite status region.
 assert.equal(await page.locator('#toast-container').getAttribute('role'),'region');
 assert.equal(await page.locator('#toast-container').getAttribute('aria-label'),'通知');
 assert.equal(await page.locator('#toast-status').getAttribute('role'),'status');
 assert.equal(await page.locator('#toast-status').getAttribute('aria-live'),'polite');
 assert.equal(await page.locator('#toast-status').getAttribute('aria-atomic'),'true');
 assert.equal(await page.locator('#toast-container').getAttribute('aria-live'),null);
 checks.push('notification region and persistent polite status region are present');
 // 2. Confirmation: announces through the status region, has a labelled close button, no alert role.
 await page.evaluate(()=>toast('已保存配置'));await page.waitForTimeout(120);
 assert.equal(await page.locator('#toast-status').textContent(),'已保存配置');
 const info=await page.evaluate(()=>{const el=document.querySelector('#toast-container .toast');const b=el.querySelector('.toast-close');const r=b.getBoundingClientRect();return {role:el.getAttribute('role'),label:b.getAttribute('aria-label'),glyphHidden:b.querySelector('span')?.getAttribute('aria-hidden'),w:r.width,h:r.height};});
 assert.deepEqual(info,{role:null,label:'关闭提示',glyphHidden:'true',w:info.w,h:info.h});
 assert.ok(info.w>=24&&info.h>=24,'close button target '+info.w+'x'+info.h);
 checks.push('confirmation announces politely and carries a 24px labelled close button');
 // 3. Timer pause + persistence: an info toast hovered stays, an unhovered info toast and a persistent error are compared after 6s.
 await page.evaluate(()=>{document.querySelector('#toast-container').innerHTML='';toast('悬停中的提示');toast('即将消失的提示');toast('无法保存：网络中断',true);});
 await page.waitForTimeout(100);
 const boxes=await page.evaluate(()=>[...document.querySelectorAll('#toast-container .toast')].map(e=>({t:e.textContent,x:e.getBoundingClientRect().left+10,y:e.getBoundingClientRect().top+10})));
 const hovered=boxes.find(b=>b.t.includes('悬停中的提示'));
 await page.mouse.move(hovered.x,hovered.y);
 const alertRole=await page.evaluate(()=>document.querySelector('#toast-container .toast.error')?.getAttribute('role'));
 assert.equal(alertRole,'alert');
 await page.waitForTimeout(6200);
 const left=await page.evaluate(()=>[...document.querySelectorAll('#toast-container .toast')].map(e=>({t:e.querySelector('.toast-message').textContent,error:e.classList.contains('error')})));
 assert.ok(!left.some(t=>t.t==='即将消失的提示'),'unhovered confirmation should auto-dismiss');
 assert.ok(left.some(t=>t.t==='悬停中的提示'),'hovered confirmation should stay while hovered');
 assert.ok(left.some(t=>t.t==='无法保存：网络中断'&&t.error),'error toast must persist until dismissed');
 checks.push('confirmations auto-dismiss after 5.5s, pause on hover; errors use role=alert and persist');
 // 4. Moving the pointer away restarts the hovered toast timer; clicking close dismisses the error.
 await page.mouse.move(5,5);await page.waitForTimeout(6100);
 const afterLeave=await page.evaluate(()=>[...document.querySelectorAll('#toast-container .toast')].map(e=>e.querySelector('.toast-message').textContent));
 assert.deepEqual(afterLeave,['无法保存：网络中断']);
 await page.locator('#toast-container .toast.error .toast-close').click();
 assert.equal(await page.locator('#toast-container .toast').count(),0);
 checks.push('leaving a hovered toast resumes dismissal and the close button removes an error');
 // 5. The stack is capped at four toasts.
 await page.evaluate(()=>{for(let i=1;i<=6;i++)toast('提示 '+i,true);});
 assert.equal(await page.locator('#toast-container .toast').count(),4);
 const messages=await page.evaluate(()=>[...document.querySelectorAll('#toast-container .toast-message')].map(e=>e.textContent));
 assert.deepEqual(messages,['提示 3','提示 4','提示 5','提示 6']);
 checks.push('the toast stack is capped at four, dropping the oldest');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
