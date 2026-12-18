/* UI contract fixtures only: synthetic PAE matrices and two published
   AlphaFold DB PAE files whose rigid-unit partition was computed with the
   NetworkX routine Phenix calls (reference values recorded below); no
   production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts'),core=require('../web/domains-core.js');
let server,browser;const checks=[],errors=[];
const pad=(n,w)=>String(n).padStart(w);
const trace=(count,chain='A')=>Array.from({length:count},(_,i)=>`ATOM  ${pad(i+1,5)}  CA  ALA ${chain}${pad(i+1,4)}    ${(i*3.8).toFixed(3).padStart(8)}  0.000    0.000  1.00 90.00           C  \n`).join('')+'END\n';
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const afdb=name=>JSON.parse(read(name))[0].predicted_aligned_error;
// Two blocks of 12 residues, 4 A apart in PAE. Each block is 2 A inside, so
// its 132 edges outweigh the 142 between the blocks at every cutoff tried here
// (NetworkX agrees): they stay apart. PAE(0,1)=2 and PAE(1,0)=9: the lower value
// counts. Cell (11,12) is missing in one direction.
// 24 residues in two blocks of 12; PAE is 2 inside a block, 4 between blocks.
const two=Array.from({length:24},(_,i)=>Array.from({length:24},(_,j)=>i===j?0:i<12&&j<12||i>=12&&j>=12?2:4));
two[0][1]=2;two[1][0]=9;two[11][12]=null;
const residuesOf=n=>Array.from({length:n},(_,i)=>({aa:'A',chain:'A',residueNumber:i+1}));
const ubq=afdb('P0CG47_pae.json'),cam=afdb('P0DP23_pae.json');
const mkJob=(id,result,chains)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},...result}});
const ids=['dm-two','dm-ubq','dm-cam','dm-none','dm-bad'],allJobs=[
 mkJob('dm-two',{pae:two,maxPae:9,residues:residuesOf(24)},['A']),
 mkJob('dm-ubq',{pae:ubq,maxPae:31.75,residues:residuesOf(229)},['A']),
 mkJob('dm-cam',{pae:cam,maxPae:31.75,residues:residuesOf(149)},['A']),
 mkJob('dm-none',{paeArtifact:{status:'available',rows:4,cols:4,axisKind:'token'},residues:residuesOf(4)},['A']),
 mkJob('dm-bad',{pae:two,maxPae:9,residues:residuesOf(23)},['A'])],byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'dm-two/structure':trace(24),'dm-ubq/structure':read('P0CG47.pdb'),'dm-cam/structure':trace(149)};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return allJobs;
 if(byId[url.pathname.split('/')[3]])return byId[url.pathname.split('/')[3]];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const text=async locator=>locator.textContent();
// Each group as its runs: a run of three or more residues as [first, last].
const ranges=groups=>groups.map(g=>{const out=[];let s=0;for(let k=1;k<=g.length;k++){if(k<g.length&&g[k]===g[k-1]+1)continue;out.push(...(k-s>2?[[g[s]+1,g[k-1]+1]]:g.slice(s,k).map(i=>i+1)));s=k;}return out.length===1?out[0]:out;});
const settled=page=>page.waitForFunction(()=>{const card=document.querySelector('#domains-list, #domains-error');return Boolean(card);},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
const stat=async(page,name)=>text(page.locator(`#domains-card [data-stat="${name}"] b`));
const rowsOf=page=>page.locator('#domains-list tr[data-unit]').allTextContents();
const painted=page=>page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({chain:'A'}).filter(a=>a.style?.cartoon?.color&&a.style.cartoon.color!=='spectrum').map(a=>`${a.resi}:${a.style.cartoon.color}`).filter((v,i,l)=>l.indexOf(v)===i));
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===5);

 // 1. Pure core.
 const group=(matrix,cutoff)=>ranges(core.communities(matrix,{cutoff}));
 assert.deepEqual(group(two,5),[[1,12],[13,24]]);
 assert.deepEqual(group(two,8),[[1,12],[13,24]]); // denser confidence inside a block wins over many weaker links
 assert.deepEqual(group(two,3),[[1,12],[13,24]]);
 // Lower of the two directions; a missing direction leaves no edge; a pair at the cutoff is not an edge.
 assert.deepEqual(group([[0,5,20],[5,0,5],[20,4.9,0]],5),[[2,3],1]); // 1-2 is 5 both ways: no edge; 2-3 is 4.9 one way: joined
 assert.deepEqual(group([[0,2],[null,0]],5),[1,2]);
 assert.deepEqual(group([[0,5,20],[4.9,0,20],[20,20,0]],5),[[1,2],3]);
 assert.deepEqual(core.communities([[0]]),[[0]]);
 assert.deepEqual(core.communities(Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>i===j?0:null))),[[0],[1],[2]]);
 assert.throws(()=>core.communities([[0,1],[1,0,1]]),/方阵/);
 assert.throws(()=>core.communities([[]]),/方阵/);
 // 6001 residues cannot be built here; the guard is checked on the symbol.
 assert.equal(core.MAX_TOKENS,6000);
 checks.push('pure core: two rigid blocks at 5, 3 and 8 A; lower direction counts, missing cell and at-cutoff pair give no edge; non-square refused');
 // Polyubiquitin B (P0CG47): three units and a three-residue tail. NetworkX reference at the three cutoffs.
 assert.deepEqual(group(ubq,5),[[75,150],[151,226],[1,74],[227,229]]);
 assert.deepEqual(group(ubq,8),[[150,229],[74,149],[1,73]]);
 assert.deepEqual(group(ubq,3),[[150,226],[74,149],[1,73],[227,229]]);
 // Calmodulin (P0DP23): N-lobe, C-lobe, the flexible linker (80-81) and the N-terminal tail.
 assert.deepEqual(group(cam,5),[[5,79],[82,149],[1,4],[80,81]]);
 assert.deepEqual(group(cam,8),[[5,79],[80,149],[1,4]]);
 assert.deepEqual(group(cam,3),[[5,76],[82,149],[77,81],[1,4]]);
 const big=Array.from({length:700},(_,i)=>Array.from({length:700},(_,j)=>i===j?0:1)); // 244,650 pairs, under the cap
 assert.equal(core.communities(big).length,1);
 checks.push('pure core: AlphaFold DB polyubiquitin-B and calmodolin PAE give the units NetworkX greedy modularity finds, at 3, 5 and 8 A');

 // 2. Idle card after the PAE panel.
 await mount(page,'dm-two');
 assert.equal(await page.locator('#domains-card').count(),1);
 assert.equal(await page.locator('#domains-list').count(),0);
 const order=await page.evaluate(()=>['pae-panel','domains-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[0]<order[1],`card order ${order}`);
 assert.equal(await page.locator('#domains-cutoff').inputValue(),'5');
 checks.push('card shown for completed structures with an aligned PAE matrix, idle until requested, placed after the PAE panel');

 // 3. Two blocks: stats, rows, painting.
 await page.click('#domains-run');await settled(page);
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest'),await stat(page,'small')],['2','12','0']);
 let rows=await rowsOf(page);
 assert.equal(rows.length,2);assert.match(rows[0],/A 1–12/);assert.match(rows[0],/12/);assert.match(rows[1],/A 13–24/);
 assert.doesNotMatch(await text(page.locator('#domains-card')),/(undefined|NaN|null)/);
 await page.waitForFunction(()=>state.domainsPainted===24,null,{timeout:8000});
 let colors=await painted(page);
 assert.equal(colors.length,24);assert.equal(colors[0].split(':')[1],'#338ced');assert.equal(colors[12].split(':')[1],'#e76624');
 await page.click('#light-view');await page.waitForFunction(()=>state.light&&state.viewer.getModelList()[0].selectedAtoms({chain:'A',resi:1})[0].style?.cartoon?.color==='#257de0',null,{timeout:8000});
 colors=await painted(page);assert.equal(colors.length,24);assert.equal(colors[12].split(':')[1],'#f47230');
 await page.locator('#domains-card').screenshot({path:path.join(artifacts,'domains-card.png')});
 checks.push('two blocks: 2 units of 12 residues listed as A 1-12 / A 13-24 and painted in two colors in the viewer');
 await page.selectOption('#domains-cutoff','8');await settled(page);await page.waitForFunction(()=>state.domainsPainted===24,null,{timeout:8000});
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest')],['2','12']);
 checks.push('raising the cutoff to 8 A recomputes and still finds the two blocks');

 // 4. Published PAE.
 await mount(page,'dm-ubq');await page.click('#domains-run');await settled(page);
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest'),await stat(page,'small')],['3','76','3']);
 rows=await rowsOf(page);
 assert.equal(rows.length,4);assert.match(rows[0],/A 75–150/);assert.match(rows[3],/A 227–229/);
 assert.doesNotMatch(await text(page.locator('#domains-card')),/(undefined|NaN|null)/);
 await page.waitForFunction(()=>state.domainsPainted===226,null,{timeout:8000});
 assert.equal((await painted(page)).length,226);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await page.locator('#domains-card').screenshot({path:path.join(artifacts,'domains-card-ubq.png')});
 checks.push('polyubiquitin-B: 3 units of 76, 76 and 74 residues plus a 3-residue tail kept out of the painting');
 // 5. Clicking a unit focuses the camera on it (Mol*/ChimeraX "focus on selection"); the same row restores the view.
 await page.waitForFunction(()=>state.viewer&&state.viewer.getView().some((v,i,a)=>i&&v!==a[0]),null,{timeout:8000});
 const whole=await page.evaluate(()=>state.viewer.getView());
 const unitRows=page.locator('#domains-list tr[data-unit]');
 await unitRows.first().click();
 await page.waitForFunction(()=>state.domainsFocus===0,null,{timeout:8000});
 const zoomed=await page.evaluate(()=>state.viewer.getView());
 assert.notDeepEqual(zoomed.map(v=>+v.toFixed(4)),whole.map(v=>+v.toFixed(4)),'camera moved');
 assert.equal(await unitRows.first().getAttribute('aria-current'),'true');
 assert.equal(await unitRows.nth(1).getAttribute('aria-current'),null);
 assert.match(await unitRows.first().getAttribute('title'),/再次点击|恢复/);
 await unitRows.nth(1).click();
 await page.waitForFunction(()=>state.domainsFocus===1,null,{timeout:8000});
 assert.equal(await unitRows.first().getAttribute('aria-current'),null);assert.equal(await unitRows.nth(1).getAttribute('aria-current'),'true');
 await unitRows.nth(1).click();
 await page.waitForFunction(()=>state.domainsFocus===null,null,{timeout:8000});
 assert.deepEqual((await page.evaluate(()=>state.viewer.getView())).map(v=>+v.toFixed(5)),whole.map(v=>+v.toFixed(5)),'the view before focusing is restored exactly');
 assert.equal(await unitRows.nth(1).getAttribute('aria-current'),null);
 // A small unit is not painted but can still be focused.
 await unitRows.nth(3).click();
 await page.waitForFunction(()=>state.domainsFocus===3,null,{timeout:8000});
 // Enter and Space on a focused row do the same, without scrolling the page.
 await unitRows.first().focus();await page.keyboard.press('Space');
 await page.waitForFunction(()=>state.domainsFocus===0,null,{timeout:8000});
 const scroll=await page.evaluate(()=>window.scrollY);await page.keyboard.press('Enter');
 await page.waitForFunction(()=>state.domainsFocus===null,null,{timeout:8000});
 assert.equal(await page.evaluate(()=>window.scrollY),scroll);
 checks.push('unit row click focuses the 3D view on that unit and marks the row; clicking it again (or Enter / Space on the row) restores the previous view');
 await mount(page,'dm-cam');await page.click('#domains-run');await settled(page);
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest'),await stat(page,'small')],['2','75','6']);
 assert.match((await rowsOf(page)).join(' '),/A 5–79.*A 82–149.*A 1–4.*A 80–81/);
 checks.push('calmodulin: N-lobe 5-79 and C-lobe 82-149, linker 80-81 and tail 1-4 reported as loose residues');
 await page.selectOption('#domains-cutoff','8');await page.waitForFunction(()=>document.querySelector('#domains-card [data-stat="small"] b')?.textContent==='4',null,{timeout:8000});
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest'),await stat(page,'small')],['2','75','4']);
 assert.match((await rowsOf(page)).join(' '),/A 5–79.*A 80–149.*A 1–4/);
 await page.selectOption('#domains-cutoff','3');await page.waitForFunction(()=>document.querySelector('#domains-card [data-stat="small"] b')?.textContent==='9',null,{timeout:8000});
 assert.deepEqual([await stat(page,'units'),await stat(page,'largest'),await stat(page,'small')],['2','72','9']);
 await page.waitForFunction(()=>state.domainsPainted===140,null,{timeout:8000});
 checks.push('cutoff 8 A gives up the linker to the C-lobe (now 80-149, 4 loose); 3 A loosens 77-81 (9 loose) and only the two units are painted');

 // 5. No inline PAE, or a matrix that is not row-for-residue: no card.
 await mount(page,'dm-none');assert.equal(await page.locator('#domains-card').count(),0);
 await mount(page,'dm-bad');assert.equal(await page.locator('#domains-card').count(),0);
 checks.push('a token-axis PAE artifact or a misaligned matrix hides the card');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.filter(c=>c).length,pageErrors:errors,pureAnchors:22}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{await browser?.close();await new Promise(r=>server?server.close(r):r());}
})();
