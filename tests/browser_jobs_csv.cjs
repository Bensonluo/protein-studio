/* Jobs CSV export: the filtered list downloads as RFC 4180 CSV with a UTF-8
   BOM, CRLF rows, quoted fields, and formula-injection protection on text
   cells, while numeric columns stay exact. Fixture server only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const jobs=[
 {id:'csv-1',name:'=cmd|\'/C calc\'!A0',engine:'reference',status:'completed',createdAt:'2026-03-01T10:00:00Z',startedAt:'2026-03-01T10:00:30Z',finishedAt:'2026-03-01T11:00:00Z',updatedAt:'2026-03-01T11:00:00Z',chains:[{id:'A',sequence:'MQ'}],result:{structureUrl:'/api/jobs/csv-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[],meanPlddt:88.44,sequenceLength:229}},
 {id:'csv-2',name:'"Alpha", 夹具\n第二行',engine:'reference',status:'failed',createdAt:'2026-02-01T08:30:00Z',updatedAt:'2026-02-01T09:00:00Z',chains:[{id:'A',sequence:'AC'}],result:null},
 {id:'csv-3',name:'  +1+1 前导空格',engine:'reference',status:'running',createdAt:'2026-01-15T00:00:00Z',updatedAt:'2026-01-16T00:00:00Z',chains:[{id:'A',sequence:'A'}],result:null}
];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 for(const j of jobs)if(url.pathname==='/api/jobs/'+j.id)return j;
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
 await page.waitForFunction(()=>document.querySelectorAll('#jobs-table-container tbody tr[data-job-id]').length===3);
 const grab=async()=>{const pending=page.waitForEvent('download');await page.locator('#export-jobs-csv').click();const download=await pending;const chunks=[];for await(const c of await download.createReadStream())chunks.push(c);return {name:download.suggestedFilename(),bytes:Buffer.concat(chunks)};};
 // 1. Export all jobs: filename, UTF-8 BOM, CRLF rows, 11 columns per row.
 const all=await grab();
 assert.equal(all.name,'foldspace-filtered-jobs.csv');
 assert.deepEqual([...all.bytes.subarray(0,3)],[0xef,0xbb,0xbf]);
 const text=all.bytes.subarray(3).toString('utf8');
 assert.ok(text.endsWith('\r\n'));
 // Header + one row per job; the quoted newline inside csv-2 stays inside its quoted field.
 assert.equal((text.match(/\r\n/g)||[]).length,4,'row breaks '+JSON.stringify(text));
 assert.ok(text.startsWith('"任务 ID","任务名称","模型 / 来源","状态","平均 pLDDT","序列长度","创建时间","开始时间","结束时间","更新时间","用时（秒）"\r\n'));
 checks.push('CSV export downloads foldspace-filtered-jobs.csv with a UTF-8 BOM, CRLF rows and a Chinese header');
 // 2. Formula triggers in text cells are neutralised with a leading apostrophe; numeric cells stay exact.
 assert.ok(text.includes('"\'=cmd|\'/C calc\'!A0"'),'formula prefix missing: '+text);
 assert.ok(text.includes('"\'  +1+1 前导空格"'),'leading-space formula prefix missing: '+text);
 assert.ok(text.includes('"已完成",88.44,229,"2026-03-01T10:00:00Z","2026-03-01T10:00:30Z","2026-03-01T11:00:00Z","2026-03-01T11:00:00Z",3570'),'numeric columns altered: '+text);
 checks.push('formula-like text cells are prefixed with an apostrophe while pLDDT and length stay exact');
 // 3. Commas, quotes and newlines are quoted per RFC 4180.
 assert.ok(text.includes('""Alpha"", 夹具\n第二行"'),'embedded quote/newline not escaped: '+text);
 checks.push('commas, double quotes and newlines inside names are RFC 4180 quoted');
 // 3b. Start, end and the time taken travel with each row; a task still running
 // and one that left no stamps have them empty (MLflow leaves duration empty
 // for a run in progress). The list shows the time taken on the status label.
 assert.ok(text.includes('"2026-03-01T10:00:00Z","2026-03-01T10:00:30Z","2026-03-01T11:00:00Z","2026-03-01T11:00:00Z",3570'),'start, end and duration altered: '+text);
 assert.ok(text.includes('"失败",,2,"2026-02-01T08:30:00Z","","","2026-02-01T09:00:00Z",'),'a task without stamps should have empty start, end and duration: '+text);
 assert.ok(text.includes('"运行中",,1,"2026-01-15T00:00:00Z","","","2026-01-16T00:00:00Z",'),'a running task should have an empty duration: '+text);
 const titles=await page.evaluate(()=>[...document.querySelectorAll('#jobs-table-container tbody tr[data-job-id] .status-pill')].map(el=>el.getAttribute('title')||''));
 assert.deepEqual(titles,['用时 59 分 30 秒','',''],'status labels');
 checks.push('CSV rows carry start, end and time taken, empty for a running task, and the list states the time taken on the status label');
 // 4. The export follows the active search filter (only the matching row is written).
 await page.locator('#job-search').fill('Alpha');await page.waitForTimeout(200);
 const filtered=await grab();
 const filteredText=filtered.bytes.subarray(3).toString('utf8');
 assert.equal((filteredText.match(/\r\n/g)||[]).length,2,'filtered rows '+JSON.stringify(filteredText));
 assert.ok(filteredText.includes('Alpha')&&!filteredText.includes('cmd|'));
 checks.push('CSV export contains only the rows matching the current filter');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,detail:checks}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
