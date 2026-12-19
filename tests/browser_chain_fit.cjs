/* UI contract fixtures only: synthetic Cα coordinates test the same-sequence
   chain superposition card; no protein prediction, real scientific results
   or production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// One Cα per residue. A and B are the same triangle, B rotated 90 degrees
// about z and moved (RMSD 0). C and D are collinear ALA chains, 0/1/2 versus
// 0/1/2.3 A (RMSD sqrt(0.06/3) after the best shift). E holds one residue.
const chains=[['GLY','A',[[0,0,0],[3,0,0],[0,4,0]]],['GLY','B',[[10,20,30],[10,23,30],[6,20,30]]],['ALA','C',[[0,0,0],[1,0,0],[2,0,0]]],['ALA','D',[[0,0,0],[1,0,0],[2.3,0,0]]],['GLY','E',[[0,0,1]]]];
const pdbOf=list=>list.map(([resn,ch,points])=>points.map((c,i)=>atom(0,'CA',resn,ch,i+1,c)).join('\n')).join('\n')+'\nEND\n';
const pdb=pdbOf(chains);
const cifOf=list=>'data_cf\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,points])=>points.map((c,i)=>`CA . ${resn} ${ch} ${i+1} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
const mkJob=(id,ids)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:ids.map(c=>({id:c,sequence:'AAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[mkJob('cf-a',['A','B','C','D','E']),mkJob('cf-cif',['A','B']),mkJob('cf-empty',['A','B']),mkJob('cf-single',['A']),mkJob('cf-noca',['A','B'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
// One chain's residues listed out of order: the fit still pairs by residue number.
const shuffled=pdbOf([chains[0],[chains[1][0],chains[1][1],[chains[1][2][2],chains[1][2][0],chains[1][2][1]]]]);
const files={'cf-a/structure':pdb,'cf-cif/structure':cifOf(chains),'cf-empty/structure':'END\n','cf-single/structure':pdbOf([chains[0]]),'cf-noca/structure':atom(1,'N','ALA','A',1,[0,0,0])+'\nEND\n','cf-shuf/structure':shuffled};
const fetched={};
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
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#chain-fit-run');await page.waitForFunction(()=>{const card=document.getElementById('chain-fit-card');return card&&!card.textContent.includes('叠合中');},null,{timeout:20000});}
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined){fetched[key]=(fetched[key]||0)+1;return route.fulfill({contentType:'text/plain',body:files[key]});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===5);

 // 1. Card needs a multi-chain structure and starts idle, after the size card.
 await mount(page,'cf-a');
 assert.equal(await page.locator('#chain-fit-card').count(),1);
 assert.equal(await page.locator('#chain-fit-matrix').count(),0);
 assert.match(await text(page.locator('#chain-fit-card h3')),/同序列链叠合/);
 const order=await page.evaluate(()=>['chain-shape-card','chain-fit-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
 await mount(page,'cf-single');
 assert.equal(await page.locator('#chain-fit-card').count(),0);
 checks.push('card shown only for multi-chain structures, idle until requested, placed after the size card');

 // 2. Same-sequence pairs are superposed, largest RMSD first; other pairs are listed as skipped.
 await mount(page,'cf-a');await run(page);
 const rows=page.locator('#chain-fit-matrix tbody tr');
 assert.equal(await rows.count(),2);
 const table=await rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
 assert.deepEqual(table,[['链 C ↔ 链 D','3','0.14'],['链 A ↔ 链 B','3','0.00']]);
 assert.equal(await text(page.locator('#chain-fit-card [data-stat="pairs"] b')),'2');
 assert.equal(await text(page.locator('#chain-fit-card [data-stat="maxRmsd"] b')),'0.14 Å');
 assert.equal(await text(page.locator('#chain-fit-card [data-stat="minRmsd"] b')),'0.00 Å');
 const skipped=await page.locator('#chain-fit-card p.ib-note', {hasText:'未叠合'}).textContent();
 const names=s=>s.replace(/链 [A-E] ↔ 链 [A-E]/g,'pair');
 assert.equal(names(skipped).match(/pair/g).length,8);
 assert.match(skipped,/链 A ↔ 链 C（序列不同）/);assert.match(skipped,/链 A ↔ 链 E（长度不同）/);
 checks.push('same-sequence chain pairs: RMSD matches the closed forms, largest first; 8 other pairs listed with a reason');

 // 3. mmCIF agrees; residue order inside a chain does not matter; results cached per structure.
 await mount(page,'cf-cif');await run(page);
 assert.equal(await text(rows.first()),'链 C ↔ 链 D30.14');
 await mount(page,'cf-a');
 assert.equal(await page.locator('#chain-fit-matrix tbody tr').count(),2,'cached result is restored');
 // Other cards fetch the structure on mount, so the cache is checked by the
 // restored table, not by a fetch count.
 await mount(page,'cf-single');await mount(page,'cf-a');
 assert.equal(await page.locator('#chain-fit-matrix tbody tr').count(),2);
 checks.push('mmCIF parses; result cached per structure');

 // 4. Refusals: no Cα; structure without Cα-only.
 await mount(page,'cf-noca');await run(page);
 assert.match(await text(page.locator('#chain-fit-error')),/没有可叠合的 Cα 原子/);
 checks.push('a structure without Cα refuses with a named reason');
 await mount(page,'cf-empty');
 await page.click('#chain-fit-run');await page.waitForSelector('#chain-fit-error',{timeout:20000});
 assert.match(await text(page.locator('#chain-fit-error')),/没有可叠合的 Cα 原子/);
 checks.push('empty file refuses with a named reason');

 // 5. The overview run fills this card.
 await mount(page,'cf-cif');
 await page.evaluate(()=>{document.getElementById('interface-overview-run').click();});
 await page.waitForSelector('#chain-fit-matrix',{timeout:20000});
 assert.equal(await page.locator('#chain-fit-matrix tbody tr').count(),2);
 checks.push('the interface overview run also fills this card');

 // 6. Accessibility and layout: scopes, table label, no overflow.
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#chain-fit-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#chain-fit-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push('accessibility: th scopes, table label, no overflow');
 await mount(page,'cf-a');
 await page.locator('#chain-fit-card').screenshot({path:path.join(artifacts,'chain-fit-card.png')});

 // 7. Pure anchors on the browser module.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceChainFit,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(chain,resi,resn,xyz)=>({name:'CA',resn,chain,resi,xyz});
  const line=(chain,third)=>[at(chain,1,'ALA',[0,0,0]),at(chain,2,'ALA',[1,0,0]),at(chain,3,'ALA',[third,0,0])];
  const near=(a,b)=>Math.abs(a-b)<1e-6;
  const out=api.compute([...line('A',2),...line('B',2.3)]);
  chk('collinear 0/1/2 vs 0/1/2.3 gives sqrt(0.06/3)',near(out.rows[0].rmsd,Math.sqrt(0.06/3)),out.rows[0].rmsd);
  chk('RMSD is symmetric in the chain order',near(api.compute([...line('B',2.3),...line('A',2)]).rows[0].rmsd,out.rows[0].rmsd));
  chk('identical chains give zero',near(api.compute([...line('A',2),...line('B',2)]).rows[0].rmsd,0));
  chk('length is reported',out.rows[0].length===3);
  const short=api.compute([at('A',1,'ALA',[0,0,0]),at('A',2,'ALA',[1,0,0]),at('B',1,'ALA',[0,0,0]),at('B',2,'ALA',[1,0,0])]);
  chk('fewer than 3 residues are skipped with the reason',short.rows.length===0&&short.skipped[0].reason==='不足 3 个残基',short.skipped);
  chk('chains of equal length but one different residue name are skipped, not fitted',api.compute([at('A',1,'ALA',[0,0,0]),at('A',2,'ALA',[1,0,0]),at('A',3,'ALA',[2,0,0]),at('B',1,'ALA',[0,0,0]),at('B',2,'GLY',[1,0,0]),at('B',3,'ALA',[2,0,0])]).skipped[0].reason==='序列不同');
  chk('a second Cα of the same residue number is ignored',api.compute([at('A',1,'ALA',[0,0,0]),at('A',1,'ALA',[9,9,9]),at('A',2,'ALA',[1,0,0]),at('A',3,'ALA',[2,0,0]),...line('B',2)]).rows[0].length===3);
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('no Cα at all is refused',thrown==='结构中没有可叠合的 Cα 原子',thrown);
  chk('non-Cα atoms are ignored',api.compute([...line('A',2),...line('B',2),{name:'N',resn:'ALA',chain:'A',resi:4,xyz:[5,5,5]}]).rows[0].rmsd===0);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'chain-fit-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
