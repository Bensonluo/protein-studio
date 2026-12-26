/* The 研究与依据 page lists the upstream sources of the project. Fifty-two
   cards in two columns made a 5400 px page with no way to reach one
   project. They are now grouped by project with a row of filter buttons
   and a keyword box, in three columns; the same grouping a curated list
   uses (section per topic, table of contents, search). UI contract only;
   the page reads the repository's sources.json. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),view=require('../web/sources-view.js');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,name),'utf8');
const sources=JSON.parse(read('sources.json')).sources;
const jobs=[{id:'sv-job',name:'sv-job',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:'/api/jobs/sv-job/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const files={'sv-job/structure':read('fixtures/1CRN.pdb')};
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
const cards=page=>page.locator('.source-card');
const shownGroups=page=>page.evaluate(()=>[...document.querySelectorAll('.source-section')].filter(s=>s.querySelector('.source-slot:not([hidden])')).map(s=>s.dataset.group));
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
(async()=>{
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.route('**/sources.json',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({schema_version:1,sources})}));
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await page.evaluate(()=>{state.view='sources';renderMain();});
 await page.waitForSelector('.source-group',{timeout:15000});

 // 1. Pure: every source of sources.json falls in a project group.
 const counts={};sources.forEach(item=>{const g=view.groupOf(item.id,item.title||'');counts[g]=(counts[g]||0)+1;});
 assert.deepEqual(counts,{'AlphaFold 2':5,'AlphaFold 3':14,'ColabFold':6,'nf-core/proteinfold':3,'Nextflow':2,'其他预测模型':4,'MMseqs2':3,'NVIDIA MSA-Search NIM':2,'可视化工具':6,'参考结构':3,'部署与运行':4});
 assert.equal(view.filterSources(sources,{group:'',query:''}).length,52);
 assert.equal(view.filterSources(sources,{group:'AlphaFold 3',query:''}).length,14);
 assert.equal(view.filterSources(sources,{group:'',query:'LICENSE'}).length,view.filterSources(sources,{group:'',query:'license'}).length); // case-insensitive
 assert.equal(sources.length,52);
 checks.push('52 sources grouped into 11 projects; none left ungrouped');

 // 2. Filter buttons and three columns.
 assert.equal(await page.locator('.source-group').count(),12); // 全部 + 11 groups
 assert.equal(await cards(page).count(),52);
 assert.match(await page.locator('.source-group[data-group=""]').textContent(),/全部/);
 const lefts=await page.evaluate(()=>[...new Set([...document.querySelectorAll('.source-section[data-group="AlphaFold 3"] .source-card')].map(e=>Math.round(e.getBoundingClientRect().left)))]);
 assert.equal(lefts.length,3,'columns '+JSON.stringify(lefts));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight>4200),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 checks.push('all 52 cards in three columns; page under 4200 px; no horizontal overflow');

 // 3. One project button shows only that project; the keyword box narrows within it.
 await page.click('.source-group[data-group="AlphaFold 3"]');
 assert.deepEqual(await shownGroups(page),['AlphaFold 3']);
 assert.equal(await cards(page).locator('visible=true').count(),14);
 assert.equal(await page.locator('.source-group[data-group="AlphaFold 3"]').getAttribute('aria-pressed'),'true');
 await page.fill('#source-search','licen');
 assert.equal(await page.locator('.source-section[data-group="AlphaFold 3"] .source-card:visible').count(),view.filterSources(sources,{group:'AlphaFold 3',query:'licen'}).length);
 assert.ok(view.filterSources(sources,{group:'AlphaFold 3',query:'licen'}).length<14); // field names are not searched: every item has a code_license field
 assert.equal(view.filterSources(sources,{group:'',query:'code_license'}).length,0);
 await page.click('.source-group[data-group=""]');
 const hits=view.filterSources(sources,{group:'',query:'licen'}).length;
 assert.equal(await page.locator('.source-card:visible').count(),hits);
 assert.equal(await page.locator('#source-search').inputValue(),'licen'); // the query survives the re-render
 checks.push('project button and keyword box filter together ('+hits+' cards for "licen" in all groups)');

 // 3b. Every visible card is an actual match (slots follow DOM group order, not file order),
 // and sections without matches collapse instead of leaving empty headings behind.
 const shownTitles=await page.evaluate(()=>[...document.querySelectorAll('.source-slot:not([hidden]) .source-card h3')].map(e=>e.textContent).sort());
 const expectedTitles=view.filterSources(sources,{group:'',query:'licen'}).map(i=>i.title).sort();
 assert.deepEqual(shownTitles,expectedTitles);
 const shownSections=await page.evaluate(()=>[...document.querySelectorAll('.source-section:not([hidden])')].map(s=>({group:s.dataset.group,count:Number(s.querySelector('h3 span').textContent),cards:s.querySelectorAll('.source-slot:not([hidden])').length})));
 assert.equal(shownSections.reduce((n,s)=>n+s.cards,0),hits);
 assert.ok(shownSections.every(s=>s.count===s.cards&&s.cards>0),JSON.stringify(shownSections));
 checks.push('visible cards match the query by identity and empty sections collapse while searching');

 // 3c. Space-separated terms combine with AND, the same convention as the job search.
 await page.fill('#source-search','alphafold licen');await page.waitForTimeout(150);
 const both=view.filterSources(sources,{group:'',query:'alphafold'}).filter(i=>view.filterSources([i],{group:'',query:'licen'}).length===1).length;
 assert.ok(both>0&&both<hits);
 assert.equal(await page.locator('.source-card:visible').count(),both);
 await page.fill('#source-search','licen zzz-no-such-source');await page.waitForTimeout(150);
 assert.equal(await page.locator('.source-card:visible').count(),0);
 await page.fill('#source-search','');
 checks.push('keyword terms combine with AND ('+both+' cards for "alphafold licen")');
 // Facet counts follow the keyword: each group shows how many of its cards
 // match the keyword. The expected grouping comes from the unfiltered page.
 await page.fill('#source-search','');await page.waitForTimeout(150);
 const groupTitles=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.source-section[data-group]')].map(section=>[section.dataset.group,[...section.querySelectorAll('.source-card h3')].map(h=>h.textContent)])));
 const matchedTitles=new Set(view.filterSources(sources,{group:'',query:'alphafold'}).map(i=>i.title));
 await page.fill('#source-search','alphafold');await page.waitForTimeout(150);
 const chips=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.source-group')].map(button=>[button.dataset.group,Number(button.querySelector('span').textContent)])));
 assert.equal(chips[''],matchedTitles.size);
 for(const [group,titles] of Object.entries(groupTitles)){
  const expected=titles.filter(title=>matchedTitles.has(title)).length;
  assert.equal(chips[group],expected,group);
 }
 checks.push('project chips show how many cards match the keyword ('+Object.values(chips).filter(n=>n===0).length+' groups at zero for "alphafold")');
 await page.locator('#page-title').click();await page.keyboard.press('/');await page.waitForTimeout(120);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'source-search');
 await page.keyboard.type('alphafold');await page.waitForTimeout(150);
 assert.ok(await page.locator('.source-card:visible').count()<52);
 await page.keyboard.press('Escape');await page.waitForTimeout(150);
 assert.equal(await page.locator('#source-search').inputValue(),'');
 assert.equal(await page.locator('.source-card:visible').count(),52);
 checks.push('/ focuses the keyword box on the sources page and Escape clears it and restores every card');
 // 4. No match and a narrow window.
 await page.fill('#source-search','zzzz-no-such-source');
 assert.equal(await page.locator('.source-card:visible').count(),0);
 assert.match(await page.locator('#sources-list').textContent(),/没有匹配的来源/);
 await page.locator('.source-group[data-group="AlphaFold 2"]').click();
 assert.equal(await page.locator('.source-card:visible').count(),0);
 await page.locator('[data-source-clear]').click();await page.waitForTimeout(150);
 assert.equal(await page.locator('.source-card:visible').count(),52);
 assert.equal(await page.locator('#source-search').inputValue(),'');
 assert.equal(await page.locator('.source-group[aria-pressed="true"]').getAttribute('data-group'),'');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'source-search');
 await page.fill('#source-search','');
 // 3c. Keyboard focus stays on the pressed project chip after the re-render,
 // and the visible count is announced through a polite status region.
 const statusText=()=>page.locator('#sources-filter-status').textContent();
 assert.equal(await page.locator('#sources-filter-status').getAttribute('role'),'status');
 assert.equal(await page.locator('#sources-filter-status').getAttribute('aria-live'),'polite');
 assert.equal(await statusText(),'显示 '+sources.length+' 条来源');
 await page.locator('.source-group[data-group="AlphaFold 2"]').focus();
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.activeElement?.matches('.source-group[data-group="AlphaFold 2"]'));
 assert.deepEqual(await shownGroups(page),['AlphaFold 2']);
 assert.equal(await statusText(),'显示 '+view.filterSources(sources,{group:'AlphaFold 2',query:''}).length+' 条来源');
 await page.fill('#source-search','cli');
 assert.equal(await statusText(),'显示 '+view.filterSources(sources,{group:'AlphaFold 2',query:'cli'}).length+' 条来源');
 await page.fill('#source-search','');
 await page.click('.source-group[data-group=""]');
 assert.equal(await statusText(),'显示 '+sources.length+' 条来源');
 checks.push('keyboard focus stays on the selected project chip and a polite status region announces the visible count');
 const columnCount=()=>page.evaluate(()=>new Set([...document.querySelectorAll('.source-section[data-group="AlphaFold 3"] .source-card')].map(e=>Math.round(e.getBoundingClientRect().left))).size);
 await page.setViewportSize({width:1100,height:1000});assert.equal(await columnCount(),2);
 await page.setViewportSize({width:900,height:1000});
 assert.equal(await columnCount(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 checks.push('the empty result offers a clear action that resets keyword and project and focuses the keyword box');
 checks.push('empty result message; two columns at 1100 px, one at 900 px');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,pureAnchors:4}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
