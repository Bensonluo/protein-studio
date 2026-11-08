/* UI contract fixtures only: synthetic PAE matrix values test the color-scale
   selector; no protein prediction, real scientific results or production API
   mutation. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
const jid='b'.repeat(32),base=`/api/jobs/${jid}`;
let browser,server;
// 3x3 synthetic matrix on a fixed 24 A color max: v=0 -> reliability 1,
// v=24 -> reliability 0, v=12 -> midpoint, one null -> missing gray.
// Pixel probes use (x, y) canvas coordinates: matrix[y][x].
const matrix=[[0,12,24],[null,6,18],[3,9,24]];
const result={pae:matrix,maxPae:24,structureUrl:base+'/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[{aa:'A',chain:'A',residueNumber:1},{aa:'C',chain:'A',residueNumber:2},{aa:'D',chain:'A',residueNumber:3}]};
// The API serves this same completed job everywhere, so initialize()'s
// job-pick path and the 2.5s workspace poll converge on identical state.
const scaleJob={id:jid,name:'Scale fixture',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'ACD'}],result};
const structPdb='ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  \nEND\n';
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return [scaleJob];if(url.pathname===`/api/jobs/${jid}`)return scaleJob;
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
async function mount(page){await page.evaluate(job=>{state.selectedId=job.id;state.modelIndex=0;state.job=job;state.view='studio';renderMain();},scaleJob);}
async function pixels(page,points){return page.locator('#pae-canvas').evaluate((el,pts)=>{const c=el.getContext('2d');return pts.map(([x,y])=>Array.from(c.getImageData(x,y,1,1).data));},points);}
(async()=>{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname.endsWith('/structure'))return route.fulfill({contentType:'text/plain',body:structPdb});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await mount(page);
 // Inline matrices auto-load the preview on mount (pae-viewer line ~184),
 // so no idle button click - just wait for the painted canvas.
 await page.waitForFunction(()=>document.querySelector('#pae-canvas')&&document.querySelector('#pae-canvas').width===3);
 // 1. Default scale stays the tool's own green ramp, pixel-identical:
 // v=0 (dark 28,83,65), v=24 (light 236,240,197), v=12 midpoint
 // (132,162,131), null missing gray.
 assert.equal(await page.locator('#pae-scale').count(),1);
 assert.deepEqual(await page.locator('#pae-scale').evaluateAll(els=>[...els[0].options].map(o=>o.value)),['green','bwr','blues','viridis','greys']);
 assert.equal(await page.locator('#pae-scale').inputValue(),'green');
 assert.deepEqual(await pixels(page,[[0,0],[2,0],[1,0],[0,1]]),[[28,83,65,255],[236,240,197,255],[132,162,131,255],[196,201,198,255]]);
 checks.push('Default color scale is the existing green ramp (dark=confident): v=0 dark, v=max light, v=mid interpolated, null stays missing gray - pixels unchanged');
 // 2. LIVIA bwr: blue=confident, red=uncertain, white midpoint.
 await page.selectOption('#pae-scale','bwr');
 assert.deepEqual(await pixels(page,[[0,0],[1,0],[2,0],[0,1]]),[[0,0,255,255],[255,255,255,255],[255,0,0,255],[196,201,198,255]]);
 const legendBwr=await page.locator('.pae-gradient').evaluate(el=>el.style.background);
 assert.match(legendBwr,/linear-gradient\(90deg, ?rgb\(0, ?0, ?255\)/);
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.paeScale')),'bwr');
 checks.push('bwr scale maps reliability like LIVIA _mapBwr (blue=0 A, white=mid, red=max PAE) and the legend gradient re-renders blue-first');
 // 3. Alternative palettes hit their anchor colors (matplotlib Blues via
 // LIVIA anchors; Viridis and Grays endpoints).
 await page.selectOption('#pae-scale','blues');
 assert.deepEqual(await pixels(page,[[0,0],[1,0],[2,0]]),[[8,48,107,255],[107,174,214,255],[247,251,255,255]]);
 await page.selectOption('#pae-scale','viridis');
 assert.deepEqual(await pixels(page,[[0,0],[2,0]]),[[68,1,84,255],[253,231,37,255]]);
 await page.selectOption('#pae-scale','greys');
 assert.deepEqual(await pixels(page,[[0,0],[2,0]]),[[0,0,0,255],[255,255,255,255]]);
 checks.push('blues/viridis/greys scales hit their documented anchor colors at the reliability endpoints (dark=confident throughout)');
 // 4. LIS view keeps its own remembered scale, independent from the PAE view.
 await page.locator('[data-pae-mode="lis"]').click();
 assert.equal(await page.locator('#pae-scale').inputValue(),'green');
 assert.deepEqual(await pixels(page,[[0,0],[1,1],[2,0],[1,0]]),[[28,83,65,255],[132,162,131,255],[196,201,198,255],[236,240,197,255]]);
 await page.selectOption('#pae-scale','blues');
 assert.deepEqual(await pixels(page,[[0,0],[1,1],[2,0]]),[[8,48,107,255],[107,174,214,255],[196,201,198,255]]);
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.lisScale')),'blues');
 assert.equal(await page.evaluate(()=>localStorage.getItem('foldspace.paeScale')),'greys');
 checks.push('LIS conf view has its own remembered scale: still green after the PAE view switched, conf cells recolor under blues while PAE>12 A cells stay excluded gray');
 // 5. Switching back to the PAE view restores its remembered scale.
 await page.locator('[data-pae-mode="pae"]').click();
 assert.equal(await page.locator('#pae-scale').inputValue(),'greys');
 assert.deepEqual(await pixels(page,[[0,0],[2,0]]),[[0,0,0,255],[255,255,255,255]]);
 checks.push('Mode switches re-sync the selector to that view\'s remembered scale and repaint (greys restored on the PAE view)');
 // 6. Selections survive a full panel remount (localStorage, LIVIA pattern).
 await mount(page);
 await page.waitForFunction(()=>document.querySelector('#pae-canvas').width===3);
 assert.equal(await page.locator('#pae-scale').inputValue(),'greys');
 assert.deepEqual(await pixels(page,[[0,0]]),[[0,0,0,255]]);
 await page.locator('[data-pae-mode="lis"]').click();
 assert.equal(await page.locator('#pae-scale').inputValue(),'blues');
 checks.push('Scale choices persist per view kind across remounts via localStorage (foldspace.paeScale/lisScale keys)');
 // 7. Unknown stored values fall back to green without errors. Scales load
 // once per page (LIVIA pattern), so this reloads after corrupting the key.
 await page.evaluate(()=>{localStorage.setItem('foldspace.paeScale','nonexistent');});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);
 await mount(page);
 await page.waitForFunction(()=>document.querySelector('#pae-canvas')&&document.querySelector('#pae-canvas').width===3);
 assert.equal(await page.locator('#pae-scale').inputValue(),'green');
 assert.deepEqual(await pixels(page,[[0,0]]),[[28,83,65,255]]);
 assert.equal(await page.locator('.pae-gradient').evaluate(el=>el.style.background),'');
 checks.push('Unknown localStorage scale names fall back to the default green ramp (legend returns to the stylesheet gradient)');
 await page.screenshot({path:path.join(artifacts,'pae-scales-browser-contract.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 const report={status:'passed',scope:'Browser API contract fixtures with a synthetic PAE matrix; color-scale selector contract only.',count:checks.length,checks,errors};await fsp.writeFile(path.join(artifacts,'pae-scales-browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
