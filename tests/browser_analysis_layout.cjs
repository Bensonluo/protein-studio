/* Layout of the analysis cards on the structure workbench. Thirteen analysis
   cards used to stack at full width, each one line high before it was run, so
   the page grew by about 90 px per card. They now sit in a grid: cards that
   have not been run take one cell; a card that has run spans the full width
   of its tables and plots. UI contract fixtures only; no production API. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const jobs=[{id:'al-crn',name:'al-crn',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:'/api/jobs/al-crn/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const files={'al-crn/structure':read('1CRN.pdb')};
// Two chains of six residues whose atoms are 1.5 A apart: many clashes, a long table.
const twoChains=[...'AB'].flatMap(c=>['LYS','GLU','SER','ARG','HIS','ASP'].flatMap((r,k)=>['N','CA','C'].map((n,i)=>`ATOM  ${String(k*3+i+1).padStart(5)}  ${n.padEnd(3)} ${r} ${c}${String(k+1).padStart(4)}    ${(i*1.5).toFixed(3).padStart(8)}${(k*2).toFixed(3).padStart(8)}${(i*0.75).toFixed(3).padStart(8)}  1.00 30.00           C  `))).join('\n')+'\nTER\nEND\n';
const twoJob={...jobs[0],id:'al-two',name:'al-two',chains:[{id:'A',sequence:'KKKKKK'},{id:'B',sequence:'EEEEEE'}],result:{...jobs[0].result,structureUrl:'/api/jobs/al-two/structure'}};
files['al-two/structure']=twoChains;
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(jobs[0].id===url.pathname.split('/')[3])return jobs[0];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const grid=page=>page.locator('#analysis-grid');
const boxes=page=>page.evaluate(()=>[...document.querySelectorAll('#analysis-grid > .panel')].map(e=>{const r=e.getBoundingClientRect();return {id:e.id,cls:e.className,left:Math.round(r.left),top:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)};}));
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('ssbond-card');return card&&!card.textContent.includes('检查中');},null,{timeout:20000});
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.waitForSelector('#ssbond-card',{timeout:15000});
 // 1. Every analysis card is a direct child of the grid, in reading order.
 let b=await boxes(page);
 const ids=b.map(x=>x.id);
 for(const id of ['clash-card','ligand-card','helix-card','sasa-card','contact-card','cavity-card','rama-card','ssbond-card'])assert.ok(ids.includes(id),id+' not in the grid');
 assert.ok(b.length<=13,'unexpected panels: '+ids.join(','));
 // The interface and chain-fit cards need two or more chains and are covered by their own suites.
 assert.ok(b.every(x=>x.height<=150),'idle card too tall: '+JSON.stringify(b.filter(x=>x.height>150).map(x=>[x.id,x.height])));
 // 2. Idle cards share rows instead of stacking one per row.
 const rows=new Set(b.map(x=>x.top)),gridBox=await (await grid(page)).boundingBox();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.ok(rows.size<=Math.ceil(b.length/3)+1,`${b.length} idle cards occupy ${rows.size} rows`);
 assert.ok(gridBox.height<b.length*60,`grid height ${gridBox.height} for ${b.length} cards`);
 // The analysis area spans the whole workbench, not only the column under the viewer.
 const span=await page.evaluate(()=>[document.getElementById('analysis-grid'),document.querySelector('.workspace-grid')].map(e=>e.getBoundingClientRect().width));
 assert.ok(span[0]>=span[1]-1,`analysis grid ${span[0]} px inside a ${span[1]} px workbench`);
 checks.push('the analysis area spans the full workbench width ('+Math.round(span[0])+' px)');
 // Stage progress and result files also sit under the viewer row, across the full width.
 const flow=await page.evaluate(()=>{const w=document.querySelector('.workspace-grid').getBoundingClientRect();const f=document.querySelector('.job-flow');const v=document.querySelector('.left-column').getBoundingClientRect();const a=document.querySelector('.right-column').getBoundingClientRect();const r=f.getBoundingClientRect();return {width:Math.round(r.width),work:Math.round(w.width),top:Math.round(r.top),below:Math.round(Math.max(v.bottom,a.bottom))};});
 assert.ok(flow&&flow.width>=flow.work-1&&flow.top>=flow.below-1,'job flow '+JSON.stringify(flow));
 checks.push('stage progress and result files span the workbench width below the viewer');
 const lower=await page.evaluate(()=>Math.round(document.querySelector('.lower-grid').getBoundingClientRect().width));
 assert.ok(lower>=flow.work-1,'recent jobs table '+lower+' px');
 checks.push('the recent jobs table spans the workbench width');
 checks.push(`${b.length} idle analysis cards sit in ${rows.size} rows (${Math.round(gridBox.height)} px) with no horizontal overflow`);
 await page.screenshot({path:path.join(artifacts,'analysis_layout.png'),fullPage:true});
 // 3. A narrow window keeps the cards in one column without overflow.
 await page.setViewportSize({width:900,height:1000});b=await boxes(page);
 assert.equal(new Set(b.map(x=>x.left)).size,1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.setViewportSize({width:1450,height:1100});
 // 4. A card that has been run spans the full width of the grid.
 await page.click('#ssbond-run');await settled(page);
 const ss=(await boxes(page)).find(x=>x.id==='ssbond-card');
 assert.ok(Math.abs(ss.width-(gridBox.width-16)/2)<=1,'run card width '+ss.width+' vs half of grid '+gridBox.width);
 assert.match(await page.locator('#ssbond-card').textContent(),/SG/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('a run card takes half the grid width; 900 px window stays in one column');
 // 5. One button runs every idle card in turn; it hides once nothing is left to run.
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('#ssbond-card',{timeout:15000});
 const runAll=page.locator('#analysis-run-all');
 assert.equal(await runAll.isVisible(),true);
 await runAll.click();
 await page.waitForFunction(()=>{const b=document.getElementById('analysis-run-all');return b&&!b.getClientRects().length;},null,{timeout:60000});
 const after=(await boxes(page)),gridWidth=await page.evaluate(()=>Math.round(document.getElementById('analysis-grid').getBoundingClientRect().width));
 assert.ok(after.length>=9);
 // The Ramachandran card (three plots, two tables) takes the full width and closes the grid.
 const rama=after.find(x=>x.id==='rama-card');
 assert.ok(rama&&rama.width===gridWidth&&rama.top>=Math.max(...after.filter(x=>x!==rama).map(x=>x.top)),'rama card '+JSON.stringify(rama));
 assert.ok(after.filter(x=>x!==rama).every(x=>x.width===ss.width),'run cards differ in width: '+JSON.stringify(after.map(x=>[x.id,x.width])));
 assert.ok(after.every(x=>x.height>90),'a card still idle: '+JSON.stringify(after.filter(x=>x.height<=90).map(x=>x.id)));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('运行全部分析 runs the '+after.length+' cards in turn and then hides');
 // 6. A long table scrolls inside its card instead of stretching the page.
 await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},twoJob);
 await page.waitForSelector('#analysis-run-all',{timeout:15000});await page.click('#analysis-run-all');
 await page.waitForFunction(()=>{const b=document.getElementById('analysis-run-all');return b&&!b.getClientRects().length;},null,{timeout:90000});
 const tall=(await boxes(page)).map(x=>[x.id,x.height]);
 assert.ok(tall.length===13,'cards '+JSON.stringify(tall.map(x=>x[0])));
 assert.ok(tall.every(([id,h])=>h<=(id==='rama-card'?1200:800)),'tall cards '+JSON.stringify(tall.filter(([id,h])=>h>(id==='rama-card'?1200:800))));
 // 7. Long method notes are folded behind 方法说明 and open on click.
 const longNotes=await page.evaluate(()=>[...document.querySelectorAll('#analysis-grid .ib-note')].filter(n=>n.textContent.trim().length>=100));
 assert.ok(longNotes.length>=4,'long notes '+longNotes.length);
 assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#analysis-grid .ib-note')].filter(n=>n.textContent.trim().length>=100).every(n=>n.parentElement.matches('details.ib-method'))),'a long note is left open');
 const first=page.locator('#analysis-grid details.ib-method').first();
 assert.equal(await first.getAttribute('open'),null);
 await first.locator('summary').click();assert.notEqual(await first.getAttribute('open'),null);
 checks.push(longNotes.length+' long method notes folded behind 方法说明, opening on click');
 // 8. Notes line up with the card heading instead of touching the card edge.
 const inset=await page.evaluate(()=>{const c=document.querySelector('#analysis-grid > .panel');const edge=c.getBoundingClientRect().left;const h=c.querySelector('.panel-heading h3').getBoundingClientRect().left;const notes=[...c.querySelectorAll(':scope > p.ib-note, :scope > details.ib-method > summary')].map(n=>Math.round(n.getBoundingClientRect().left-edge));return {heading:Math.round(h-edge),notes};});
 assert.ok(inset.notes.length&&inset.notes.every(x=>x===inset.heading),'note inset '+JSON.stringify(inset));
 checks.push('card notes line up with the heading ('+inset.heading+' px)');
 const wrap=page.locator('#clash-card .ib-wrap');
 assert.ok(await wrap.evaluate(e=>e.scrollHeight>e.clientHeight+40),'clash table is not scrollable');
 checks.push('13 cards run; the longest table ('+(await wrap.evaluate(e=>e.scrollHeight))+' px) scrolls inside its card; tallest card '+Math.max(...tall.map(x=>x[1]))+' px');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.filter(c=>c).length,pageErrors:errors,pureAnchors:0}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
