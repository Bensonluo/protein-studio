/* Keyboard navigation (G then 1-9 view switch, ? help) and visible shortcut
   badges on every sidebar item. Fixture server only; no backend. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91},{aa:'C',chain:'A',index:1,residueNumber:2,plddt:84}];
const job={id:'ns-job',name:'快捷键夹具',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AC'}],result:{structureUrl:'/api/jobs/ns-job/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}};
const files={'ns-job/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [job];
 if(url.pathname==='/api/jobs/ns-job')return job;
 if(url.pathname==='/api/examples/ubiquitin-afdb')return {name:'泛素示例',chains:[{id:'A',sequence:'MQ'}]};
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
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/#studio`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('.sequence-panel');
 // 1. Every sidebar item shows its own two-digit shortcut badge, hidden from the accessible name.
 const badges=await page.evaluate(()=>[...document.querySelectorAll('.nav-item')].map(el=>({view:el.dataset.view,shortcut:el.querySelector('.nav-shortcut')?.textContent||'',hidden:el.querySelector('.nav-shortcut')?.getAttribute('aria-hidden')==='true',label:el.getAttribute('aria-label')})));
 assert.deepEqual(badges.map(b=>b.shortcut),['01','02','03','04','05','06','07','08','09']);
 assert.ok(badges.every(b=>b.hidden&&!b.label.includes(b.shortcut)),'badges hidden and not part of the label');
 checks.push('all 9 sidebar items carry an aria-hidden 01-09 shortcut badge');
 // 2. G then 2 jumps to jobs and updates the active nav + hash.
 await page.keyboard.press('g');await page.keyboard.press('2');
 await page.waitForFunction(()=>location.hash==='#jobs');
 assert.equal(await page.locator('.nav-item.active').getAttribute('data-view'),'jobs');
 checks.push('G then 2 navigates to jobs');
 // 3. G then 8 jumps to sources; G then 1 returns to studio.
 await page.keyboard.press('g');await page.keyboard.press('8');
 await page.waitForFunction(()=>location.hash==='#sources');
 assert.equal(await page.locator('.nav-item.active').getAttribute('data-view'),'sources');
 await page.keyboard.press('g');await page.keyboard.press('1');
 await page.waitForFunction(()=>location.hash==='#studio');
 checks.push('G then 8/1 switch between sources and studio');
 // 4. Single keys inside a text field never navigate.
 await page.keyboard.press('g');await page.keyboard.press('2');await page.waitForFunction(()=>location.hash==='#jobs');
 await page.locator('#job-search').click();await page.keyboard.type('g8');
 await page.waitForFunction(()=>location.hash==='#jobs?q=g8');
 assert.equal(await page.inputValue('#job-search'),'g8');
 assert.equal(await page.evaluate(()=>location.hash),'#jobs?q=g8');
 await page.locator('#job-search').fill('');
 checks.push('g + digit typed in a search field stays text');
 // 5. A pending G expires after 1.5s.
 await page.locator('#job-search').blur();
 await page.keyboard.press('g');await page.waitForTimeout(1700);await page.keyboard.press('8');
 assert.equal(await page.evaluate(()=>location.hash),'#jobs');
 checks.push('pending G expires after 1.5s');
 // 6. Modifier chords are ignored.
 await page.keyboard.down('Control');await page.keyboard.press('g');await page.keyboard.up('Control');await page.keyboard.press('8');
 assert.equal(await page.evaluate(()=>location.hash),'#jobs');
 checks.push('Ctrl+G is ignored');
 // 7. ? opens the help dialog (with shortcut copy); Escape closes it.
 await page.keyboard.press('?');
 await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===true);
 assert.match(await page.locator('#help-dialog').textContent(),/键盘导航/);
 assert.match(await page.locator('#help-dialog').textContent(),/按 \/ 定位到当前页的搜索框/);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===false);
 checks.push('? opens the help dialog and Escape closes it');
 // 8. ? inside an input is plain text, not the dialog.
 await page.locator('#job-search').click();await page.keyboard.type('?');
 assert.equal(await page.inputValue('#job-search'),'?');
 assert.equal(await page.evaluate(()=>document.querySelector('#help-dialog')?.open),false);
 checks.push('? in a search field does not open help');
 // 9. / from another view navigates to jobs and focuses the search field.
 await page.locator('#job-search').fill('');await page.locator('#job-search').blur();
 await page.keyboard.press('g');await page.keyboard.press('1');await page.waitForFunction(()=>location.hash==='#studio');
 await page.keyboard.press('/');
 await page.waitForFunction(()=>location.hash==='#jobs');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'job-search');
 checks.push('/ jumps to the jobs view and focuses the task search');
 // 10. / typed inside the search field stays text; / while a dialog is open is ignored.
 await page.keyboard.type('/');await page.waitForTimeout(120);
 assert.equal(await page.inputValue('#job-search'),'/');
 await page.locator('#job-search').fill('');await page.locator('#job-search').blur();
 await page.keyboard.press('?');await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===true);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===false);
 checks.push('/ in a search field stays text and does not pull focus while help is open');
 // 11. N opens the new-prediction dialog; N typed in a field stays text and N is ignored while a dialog is open.
 await page.locator('#job-search').fill('');await page.locator('#job-search').blur();
 await page.keyboard.press('g');await page.keyboard.press('1');await page.waitForFunction(()=>location.hash==='#studio');
 await page.keyboard.press('n');
 await page.waitForFunction(()=>document.querySelector('#job-dialog')?.open===true);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.querySelector('#job-dialog')?.open===false);
 checks.push('N opens the new-prediction dialog and Escape closes it');
 await page.keyboard.press('g');await page.keyboard.press('2');await page.waitForFunction(()=>location.hash==='#jobs');
 await page.locator('#job-search').click();await page.keyboard.type('n');
 assert.equal(await page.inputValue('#job-search'),'n');
 assert.equal(await page.evaluate(()=>document.querySelector('#job-dialog')?.open),false);
 await page.locator('#job-search').fill('');await page.locator('#job-search').blur();
 await page.keyboard.press('?');await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===true);
 assert.match(await page.locator('#help-dialog').textContent(),/N/);
 await page.keyboard.press('n');await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>document.querySelector('#job-dialog')?.open),false);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#help-dialog')?.open===false);
 checks.push('N typed in a field stays text and is ignored while the help dialog is open');
 assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(artifacts,'nav_shortcuts.png')});
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
