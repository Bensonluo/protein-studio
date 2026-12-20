/* Interface metrics CSV export: text identity columns (job name, job id,
   chain names) get the same formula-injection guard as the jobs CSV
   (CWE-1236), while numeric and range columns stay exact and unchanged for
   ordinary values. Fixture server only; no GPU, engine or user data. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts');
const checks=[],errors=[];let server,browser;
const atom=(serial,resn,chain,resi,x,y,z,b)=>`ATOM  ${String(serial).padStart(5)}  CA  ${String(resn).padEnd(3)} ${chain}${String(resi).padStart(4)}    ${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}  1.00${b.toFixed(2).padStart(6)}           C`;
const pdb=[...Array(6)].map((_,i)=>atom(i+1,'ALA','A',i+1,1+i*1.2,2,3,88-i*3)).join('\n')+'\nEND\n';
const jobs=[
  {id:'job-x',name:'=cmd|\'/C calc\'!A0',engine:'reference',status:'completed',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFG'},{id:'B',sequence:'ACDE'}],result:{sequenceLength:6,meanPlddt:80.2}},
  {id:'job-comma',name:'"Alpha", 夹具',engine:'reference',status:'completed',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFG'},{id:'B',sequence:'ACDE'}],result:{sequenceLength:6,meanPlddt:80.2}},
];
const detailFor=job=>({...job,result:{structureUrl:`/api/jobs/${job.id}/structure`,structureFormat:'pdb',sequenceLength:6,meanPlddt:80.2,
  interfacePae:[{a:'A',b:'B',mean:3.2}],ipSae:[{a:'A',b:'B',value:0.85}],
  interfaceScores:[{a:'A',b:'B',lis:0.83,clis:0.79,ilis:0.81,lia:24,clia:18,ilia:20.78,ilisa:16.85,pdockq:0.52,pdockq2:0.61,lir:[4,2],clir:[3,1],lirRanges:[[[1,4]],[[6,7]]],clirRanges:[[[1,2]],[[6,6]]],lipLddt:[84.5,71.0],clipLddt:[88.0,80.5],lipdockq:0.44,lipdockq2:0.52,lipdockqn:18,actifptm:0.83}],
  plddt:[],residues:[...Array(6)].map((_,i)=>({aa:'A',chain:'A',residueNumber:i+1})).concat([...Array(4)].map((_,i)=>({aa:'A',chain:'B',residueNumber:i+1}))),provenance:{mode:'reference'},rankedModels:[],artifacts:[]}});
const json=(data,status=200)=>({status,contentType:'application/json',body:JSON.stringify(data)});
async function exportCsv(page,id){
  await page.goto(`http://127.0.0.1:${server.address().port}/#job/${id}`);
  await page.waitForSelector('#export-interface-csv',{timeout:15000});
  const pending=page.waitForEvent('download');
  await page.locator('#export-interface-csv').click();
  const download=await pending;
  const chunks=[];for await(const c of await download.createReadStream())chunks.push(c);
  return Buffer.concat(chunks).toString('utf8').replace(/^\ufeff/,'');
}
(async()=>{
  await fs.mkdir(out,{recursive:true});
  server=http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(root,'web',pathname==='/'?'index.html':pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep))throw Error();const bytes=await fs.readFile(file);res.writeHead(200,{'Cache-Control':'no-store','Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1536,height:1080}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{const u=new URL(route.request().url());let payload;
    if(u.pathname==='/api/health')payload=json({status:'ok'});
    else if(u.pathname==='/api/system')payload=json({engines:[{id:'reference',available:true}],pipeline:{predictionMode:'local'}});
    else if(u.pathname==='/api/jobs')payload=json(jobs);
    else if(/^\/api\/jobs\/[^/]+\/structure$/.test(u.pathname))payload={status:200,contentType:'text/plain',body:pdb};
    else if(u.pathname.startsWith('/api/jobs/')){const job=jobs.find(j=>j.id===u.pathname.split('/')[3]);payload=job?json(detailFor(job)):json(null,404);}
    else if(u.pathname==='/api/campaigns'||u.pathname==='/api/databases')payload=json([]);
    else if(u.pathname==='/api/pipeline/config')payload=json({capabilities:[],prepWorkers:1,gpuWorkers:1});
    else if(u.pathname==='/api/cluster')payload=json({nodes:[],batches:[],transfers:[],events:[]});
    else throw Error('Unmocked API '+u.pathname);
    await route.fulfill(payload);
  });
  // 1. A formula-trigger job name is neutralised with a leading apostrophe inside quotes;
  //    id, chain names and every numeric column stay exact.
  const formulaCsv=await exportCsv(page,'job-x');
  const lines=formulaCsv.trim().split(/\r?\n/);
  assert.equal(lines.length,2,'expected header + one row');
  assert.match(lines[0],/^name,job_id,chain_a,chain_b,mean_pae_int,ipSAE,actifpTM,/);
  assert.ok(lines[1].startsWith('"\'=cmd|\'/C calc\'!A0",job-x,A,B,3.2,0.85,0.83,'),'formula guard/columns: '+lines[1]);
  assert.match(lines[1],/,84\.5,71,88,80\.5,18,0\.44,0\.52,0\.52,0\.61$/);
  checks.push('formula-like job name in the interface CSV is prefixed with an apostrophe while numeric columns stay exact');
  // 2. Ordinary text still uses minimal quoting: a comma forces quotes, plain chain names stay unquoted.
  const commaCsv=await exportCsv(page,'job-comma');
  const commaLines=commaCsv.trim().split(/\r?\n/);
  assert.ok(commaLines[1].startsWith('"""Alpha"", 夹具",job-comma,A,B,3.2,'),'comma/quote name: '+commaLines[1]);
  assert.match(commaLines[1],/,4,2,3,1,2–5,7–8,2–3,7,84\.5,71,88,80\.5,18,0\.44,0\.52,0\.52,0\.61$/);
  checks.push('commas and quotes in an ordinary job name are CSV-escaped while normal rows keep their exact format');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'passed',checks,count:checks.length,errors,note:'Mocked API; validates CSV escaping only.'}));
})().catch(e=>{console.error(e);console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors}));process.exitCode=1;}).finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));});
