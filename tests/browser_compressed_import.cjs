/* UI contract fixtures only: synthetic PDB/CIF text, synthetic confidence JSON
   and synthetic .npz bytes are packed into hand-built zip archives and gzip
   streams in Node, then uploaded through the real import dialog; the posted
   /api/import payload is asserted. No protein prediction, real scientific
   results or production API mutation. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),zlib=require('node:zlib');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
const jid='e'.repeat(32);
const pdbText='ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  \nATOM      2  CA  GLY A   2       3.800   0.000   0.000  1.00 90.00           C  \nEND\n';
const cifText='data_test\nloop_\n_atom_site.group_PDB\n_atom_site.label_atom_id\nATOM CA\n#\n';
const scoresA='{"ptm":0.5,"iptm":0.7}',scoresB='{"ranking":1,"ptm":0.9}';
const npzBytes=Buffer.from(Array.from({length:1024},(_,i)=>i&0xff));
function crc32(buf){let c,crc=0xffffffff;for(let i=0;i<buf.length;i++){c=(crc^buf[i])&0xff;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return (crc^0xffffffff)>>>0;}
// Hand-built zip per the PKWARE APPNOTE layout: local file header (30 bytes +
// name), optional flag-bit-3 data descriptor (PK\x07\x08 + crc/csize/usize),
// central directory (46-byte entries carrying the true sizes) and the
// end-of-central-directory record.
function zipBytes(entries){
  const locals=[],centrals=[];let offset=0;
  for(const entry of entries){
    const name=Buffer.from(entry.name,'utf8');
    const stored=entry.method===0?entry.data:entry.method===8?zlib.deflateRawSync(entry.data):entry.data;
    const crc=crc32(entry.data),dd=Boolean(entry.descriptor),localOffset=offset;
    const lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(entry.flags||0,6);lh.writeUInt16LE(entry.method,8);
    lh.writeUInt32LE(dd?0:crc,14);lh.writeUInt32LE(dd?0:stored.length,18);lh.writeUInt32LE(dd?0:entry.data.length,22);
    lh.writeUInt16LE(name.length,26);lh.writeUInt16LE(0,28);
    locals.push(lh,name,stored);
    if(dd){const d=Buffer.alloc(12);d.writeUInt32LE(crc,0);d.writeUInt32LE(stored.length,4);d.writeUInt32LE(entry.data.length,8);locals.push(Buffer.from([0x50,0x4b,0x07,0x08]),d);}
    const ch=Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(entry.flags||0,8);ch.writeUInt16LE(entry.method,10);
    ch.writeUInt32LE(crc,16);ch.writeUInt32LE(stored.length,20);ch.writeUInt32LE(entry.data.length,24);
    ch.writeUInt16LE(name.length,28);ch.writeUInt32LE(localOffset,42);
    centrals.push(ch,name);
    offset+=30+name.length+stored.length+(dd?16:0);
  }
  const cd=Buffer.concat(centrals),eocd=Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(entries.length,8);eocd.writeUInt16LE(entries.length,10);
  eocd.writeUInt32LE(cd.length,12);eocd.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,cd,eocd]);
}
const residues=[{aa:'C',chain:'A',residueNumber:1},{aa:'D',chain:'A',residueNumber:2}];
const result={pae:[[0,3],[3,0]],maxPae:20,structureUrl:`/api/jobs/${jid}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues,interfaceScores:[]};
const importedJob={id:jid,name:'Imported fixture',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'CD'}],result};
let imports=[],browser,server;
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [importedJob];
 if(url.pathname===`/api/jobs/${jid}`)return importedJob;
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
async function pickStructure(page,file,expected){
 await page.setInputFiles('#structure-file',file);
 await page.waitForFunction(()=>document.querySelector('#import-dialog').open||[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.length>0));
 if(expected!==undefined)await page.waitForFunction(n=>document.querySelector('#import-filename')?.textContent===n||[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.length>0),expected);
}
async function submitImport(page){
 const posted=page.waitForResponse(response=>response.url().endsWith('/api/import')&&response.request().method()==='POST');
 await page.click('#confirm-import');
 const response=await posted;imports.push(JSON.parse(response.request().postData()));
 return imports[imports.length-1];
}
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname.endsWith('/structure'))return route.fulfill({contentType:'text/plain',body:pdbText});
  if(url.pathname==='/api/import')return route.fulfill({contentType:'application/json',body:JSON.stringify(importedJob)});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 // 1. STORE zip carrying model.cif + scores.json: structure slot receives the
 // inner .cif and the confidence JSON auto-pairs from the same archive.
 await pickStructure(page,{name:'af3.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.cif',data:Buffer.from(cifText,'utf8'),method:0},
  {name:'scores.json',data:Buffer.from(scoresA,'utf8'),method:0}])},'model.cif');
 assert.equal(await page.textContent('#import-filename'),'model.cif');
 assert.match(await page.textContent('#import-members')||'',/压缩包内 2 个文件：model\.cif、scores\.json/);
 let posted=await submitImport(page);
 assert.equal(posted.name,'model');assert.equal(posted.format,'mmcif');assert.equal(posted.structureText,cifText);
 assert.deepEqual(posted.confidence,{ptm:0.5,iptm:0.7});assert.equal(posted.confidenceBinary,undefined);
 checks.push('A STORE .zip drops in as one upload: the inner .cif fills the structure slot, scores.json auto-pairs as confidence, dialog names the inner file and its members');
 // 2. Deflate entries written with flag bit 3 (data descriptor): local sizes
 // are zero, so sizes must come from the central directory.
 await pickStructure(page,{name:'streamed.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.pdb',data:Buffer.from(pdbText,'utf8'),method:8,descriptor:true,flags:0x0008},
  {name:'confidence_0.json',data:Buffer.from(scoresB,'utf8'),method:8,descriptor:true,flags:0x0008}])},'model.pdb');
 assert.equal(await page.textContent('#import-filename'),'model.pdb');
 assert.equal(await page.textContent('#import-jobname'),'，任务名称：model');
 posted=await submitImport(page);
 assert.equal(posted.format,'pdb');assert.equal(posted.structureText,pdbText);
 assert.deepEqual(posted.confidence,{ranking:1,ptm:0.9});
 checks.push('Deflate entries with flag-bit-3 data descriptors decode correctly (sizes taken from the central directory, never the zeroed local fields)');
 // 3. Single-file gzip: transparent decompress, inner name drives the format.
 await pickStructure(page,{name:'model.pdb.gz',mimeType:'application/gzip',buffer:zlib.gzipSync(Buffer.from(pdbText,'utf8'))},'model.pdb');
 assert.equal(await page.textContent('#import-filename'),'model.pdb');
 posted=await submitImport(page);
 assert.equal(posted.name,'model');assert.equal(posted.format,'pdb');assert.equal(posted.structureText,pdbText);
 checks.push('A single-file .pdb.gz decompresses transparently and the inner filename picks pdb format');
 // 4. A gzipped confidence JSON through the confidence input.
 await pickStructure(page,{name:'plain.pdb',mimeType:'text/plain',buffer:Buffer.from(pdbText,'utf8')},'plain.pdb');
 await page.setInputFiles('#confidence-files',{name:'pae.json.gz',mimeType:'application/gzip',buffer:zlib.gzipSync(Buffer.from('{"ptm":0.82}','utf8'))});
 posted=await submitImport(page);
 assert.deepEqual(posted.confidence,{ptm:0.82});
 checks.push('A gzipped confidence JSON uploaded through the confidence input merges after decompression');
 // 5. A deflate .npz entry inside the zip rides through as confidenceBinary
 // with its bytes intact.
 await pickStructure(page,{name:'boltz.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.cif',data:Buffer.from(cifText,'utf8'),method:8},
  {name:'pae.npz',data:npzBytes,method:8}])},'model.cif');
 posted=await submitImport(page);
 assert.equal(posted.confidenceBinary.length,1);assert.equal(posted.confidenceBinary[0].name,'pae.npz');
 assert.deepEqual(Buffer.from(posted.confidenceBinary[0].data,'base64'),npzBytes);
 checks.push('A deflate .npz entry inside the zip uploads as confidenceBinary with the exact original bytes');
 // 6. Two structure entries refuse: ambiguity is never guessed.
 await pickStructure(page,{name:'two.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.cif',data:Buffer.from(cifText,'utf8'),method:0},
  {name:'model.pdb',data:Buffer.from(pdbText,'utf8'),method:0}])});
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('多个结构文件')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('A zip with two structure entries refuses with an error naming both files instead of guessing');
 // 7. A zip with no structure entry refuses honestly.
 await pickStructure(page,{name:'only.zip',mimeType:'application/zip',buffer:zipBytes([{name:'scores.json',data:Buffer.from(scoresA,'utf8'),method:0}])});
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('未找到结构文件')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('A zip without any .pdb/.cif/.mmcif entry refuses with a clear message');
 // 8. An encrypted candidate entry refuses.
 await pickStructure(page,{name:'locked.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.cif',data:Buffer.from(cifText,'utf8'),method:0,flags:0x0001}])});
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('加密')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('An encrypted zip entry (general-purpose flag bit 0) refuses instead of failing later');
 // 9. An unsupported compression method on a needed entry refuses.
 await pickStructure(page,{name:'bzip2.zip',mimeType:'application/zip',buffer:zipBytes([
  {name:'model.cif',data:Buffer.from(cifText,'utf8'),method:0},
  {name:'extra.json',data:Buffer.from('BZh9','utf8'),method:12}])});
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('不支持的压缩方式')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('A bzip2-compressed entry that would be imported refuses naming method 12');
 // 10. A gzip bomb inflating past the per-file cap refuses before submit.
 await pickStructure(page,{name:'bomb.pdb.gz',mimeType:'application/gzip',buffer:zlib.gzipSync(Buffer.alloc(11*1024*1024,0x41))});
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast.error')].some(e=>e.textContent.includes('解压后超过 10 MiB')));
 assert.equal(await page.evaluate(()=>document.querySelector('#import-dialog').open),false);
 checks.push('An 11 MiB-after-inflation gzip refuses at the decompressed-size cap before any request is sent');
 await page.screenshot({path:path.join(artifacts,'compressed-import-browser-contract.png'),fullPage:true});
 assert.equal(imports.length,5);
 assert.deepEqual(errors,[]);
 const report={status:'passed',scope:'Synthetic zip/gzip fixtures built byte-by-byte in Node and uploaded through the real import dialog; /api/import payload contract only.',count:checks.length,checks,errors};await fsp.writeFile(path.join(artifacts,'compressed-import-browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
