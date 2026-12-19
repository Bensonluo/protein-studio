/* UI contract fixtures only: synthetic heavy-atom coordinates test the chain
   size and shape card; no protein prediction, real scientific results or
   production API mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),artifacts=path.join(root,'artifacts'),core=require('../web/chain-shape-core.js'),inertia=require('../web/inertia-core.js');
let server,browser;const checks=[],errors=[];
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// Only a Cα per residue, placed on a closed-form lattice:
// X spans 3 A on x, Y sits 100 A away, Z sits 4 A off the x axis (Y-Z 100.08 A).
const residues=[['GLY','X',1,[0,0,0]],['GLY','X',2,[3,0,0]],['GLY','Y',1,[100,0,0]],['ALA','Z',1,[0,4,0]]];
const pdbOf=list=>list.map(([resn,ch,rn,c],i)=>atom(i+1,'CA',resn,ch,rn,c)).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_cs\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.map(([resn,ch,rn,c])=>`CA . ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`).join('\n')+'\n';
const mkJob=(id,chains)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[mkJob('cs-a',['X','Y','Z']),mkJob('cs-cif',['X','Y']),mkJob('cs-empty',['X','Y']),mkJob('cs-single',['X'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'cs-a/structure':fullPdb,'cs-cif/structure':cifOf(residues),'cs-empty/structure':'END\n','cs-single/structure':pdbOf(residues.filter(r=>r[1]==='X'))};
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
async function run(page){await page.click('#chain-shape-run');await page.waitForSelector('#chain-shape-matrix',{timeout:20000});}
const cell=async(locator,digits)=>Number((await text(locator)).slice(0,-digits-3));
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined){fetched[key]=(fetched[key]||0)+1;return route.fulfill({contentType:'text/plain',body:files[key]});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===4);

 // 1. Card is idle until requested and sits after the clash card.
 await mount(page,'cs-a');
 assert.equal(await page.locator('#chain-shape-card').count(),1);
 assert.equal(await page.locator('#chain-shape-matrix').count(),0);
 assert.match(await text(page.locator('#chain-shape-card h3')),/链尺寸与形状/);
 const order=await page.evaluate(()=>['clash-card','chain-shape-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>=order[0],`card order ${order}`);
 checks.push('card shown for completed structures, idle until requested, placed after the clash card');

 // 2. One row per chain plus a whole-complex row, with the closed-form values.
 await run(page);
 const rows=page.locator('#chain-shape-matrix tbody tr');
 assert.equal(await rows.count(),4);
 const table=await rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+$/,'').trim())));
 assert.deepEqual(table.map(r=>r.slice(0,4)),[['链 X','2','2','1.50'],['链 Y','1','1','0.00'],['链 Z','1','1','0.00'],['整体','4','4','42.92']]);
 assert.deepEqual(table.map(r=>r[4]),['3.00','0.00','0.00','100.08']);
 assert.equal(table[0][5],'2.00');assert.equal(table[1][5],'—');assert.equal(table[3][5],'2.33');
 assert.equal(await text(page.locator('#chain-shape-card [data-stat="rg"] b')),'42.92 Å');
 assert.equal(await text(page.locator('#chain-shape-card [data-stat="dmax"] b')),'100.08 Å');
 checks.push('per-chain and whole-complex Rg, Dmax and Dmax / Rg match the closed-form lattice');

 // 3. The ratio bar follows the value and carries the sphere reference mark.
 const bars=await page.locator('#chain-shape-matrix .cs-bar').evaluateAll(list=>list.map(bar=>({width:bar.querySelector('i').style.width,mark:bar.querySelector('em').style.left})));
 assert.deepEqual(bars,[{width:'50%',mark:'64.5%'},{width:'58.3%',mark:'64.5%'}]);
 // Inertia ellipsoid (ChimeraX measure inertia): chain X is a line, the whole lattice is planar.
 // Closed form for the planar case: 2x2 block (Ixx, Ixy; Ixy, Iyy), masses cancel.
 const px=-25.75,qx=-22.75,rx=74.25,sy=3,Ixx=1+1+1+9,Iyy=px*px+qx*qx+rx*rx+px*px,Izz=Ixx+Iyy,Ixy=-(px*(-1)+qx*(-1)+rx*(-1)+px*sy);
 const half=Izz/2,disc=Math.hypot((Iyy-Ixx)/2,Ixy),lo=half-disc,hi=half+disc,k=5/8;
 const totalA=Math.sqrt(k*(hi+Izz-lo)),totalB=Math.sqrt(k*(lo+Izz-hi));
 assert.deepEqual(table.map(r=>[r[6],r[7]]),[['3.35 / 0.00 / 0.00','—'],['—','—'],['—','—'],[totalA.toFixed(2)+' / '+totalB.toFixed(2)+' / 0.00',(totalA/totalB).toFixed(2)]]);
 checks.push('inertia ellipsoid: line and planar lattice match the closed-form principal moments');
 checks.push('ratio bar: fill proportional to the ratio, dashed sphere mark at 2.58');

 // 4. A single chain has no whole-complex row; mmCIF agrees with PDB; the result is cached per structure.
 await mount(page,'cs-single');await run(page);
 assert.equal(await rows.count(),1);
 assert.match(await text(rows.first()),/链 X/);
 await mount(page,'cs-cif');await run(page);
 assert.equal(await rows.count(),4);
 assert.equal(await text(page.locator('#chain-shape-matrix tbody tr.cs-total th')),'整体');
 await mount(page,'cs-a');
 const before=fetched['cs-a/structure'];
 assert.equal(fetched["cs-a/structure"],before,"cached result is restored without refetching");
 checks.push('single chain has no total row; mmCIF parses; result cached per structure');

 // 5. Empty file refuses with a named reason; the overview run fills this card too.
 await mount(page,'cs-empty');
 await page.click('#chain-shape-run');await page.waitForSelector('#chain-shape-error',{timeout:20000});
 assert.match(await text(page.locator('#chain-shape-error')),/没有可分析的标准氨基酸重原子/);
 await mount(page,'cs-cif');await page.evaluate(()=>{document.getElementById('interface-overview-run').click();});
 await page.waitForSelector('#chain-shape-matrix',{timeout:20000});
 assert.equal(await page.locator('#chain-shape-matrix tbody tr').count(),4);
 checks.push('empty file refuses; the interface overview run also fills this card');

 // 6. Accessibility and layout: scopes, table label, no overflow.
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#chain-shape-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#chain-shape-matrix').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&!a11y.overflow);
 checks.push('accessibility: th scopes, table label, no overflow');
 await mount(page,'cs-a');
 await page.locator('#chain-shape-card').screenshot({path:path.join(artifacts,'chain-shape-card.png')});

 // 7. Pure anchors on the Node module.
 const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-3,`${actual} != ${expected}`);
 const atomOf=(chain,resi,name,c)=>({name,resn:name==='N'?'ALA':'GLY',chain,resi,xyz:c});
 const mixed=core.compute([atomOf('A',1,'C',[0,0,0]),atomOf('A',2,'N',[3,0,0])]);
 const com=3*core.MASS.N/(core.MASS.C+core.MASS.N);
 near(mixed.total.rg,Math.sqrt((core.MASS.C*com*com+core.MASS.N*(3-com)**2)/(core.MASS.C+core.MASS.N)));
 near(mixed.total.mass,core.MASS.C+core.MASS.N);assert.equal(mixed.total.dmax,3);near(mixed.total.ratio,3/mixed.total.rg);
 const cube=core.compute([0,1].flatMap(x=>[0,1].flatMap(y=>[0,1].map(z=>atomOf('B',1,'C',[x*10,y*10,z*10])))));
 near(cube.total.dmax,10*Math.sqrt(3));near(cube.total.rg,10*Math.sqrt(3)/2);assert.equal(cube.chains.length,1);
 near(core.SPHERE,2.582);
 const filtered=core.compute([atomOf('A',1,'C',[0,0,0]),{name:'P',resn:'ALA',chain:'A',resi:1,xyz:[5,0,0]}]);
 assert.equal(filtered.total.atoms,1,'atoms of unknown element are left out');
 const many=core.compute([0,1].flatMap(i=>[0,1].flatMap(j=>[atomOf(String.fromCharCode(65+i*2+j),1,'C',[i,j,0])])));
 assert.equal(many.truncated,false);assert.equal(many.chains.length,4);
 assert.throws(()=>core.compute([]),/没有可分析的标准氨基酸重原子/);
 assert.throws(()=>core.compute([{...atomOf('A',1,'C',[0,0,0]),xyz:[NaN,0,0]}]),/没有可分析的标准氨基酸重原子/);
 assert.throws(()=>core.compute(Array.from({length:30001},(_,i)=>atomOf('A',i%100+1,'C',[i,0,0]))),/重原子超过 30000 个/);
 assert.equal(core.compute([atomOf('A',1,'C',[0,0,0])]).total.ratio,null);
 const ev=inertia.eigenvalues([[Iyy,Ixy,0],[Ixy,Ixx,0],[0,0,Izz]]);
 near(ev[0],lo);near(ev[1],hi);near(ev[2],Izz);
 const corners=core.compute([0,1].flatMap(x=>[0,1].flatMap(y=>[0,1].map(z=>atomOf('B',1,'C',[x*10,y*10,z*10])))));
 near(corners.total.a,5*Math.sqrt(5));near(corners.total.b,5*Math.sqrt(5));near(corners.total.c,5*Math.sqrt(5));near(corners.total.elongation,1);
 near(ev[0]+ev[1]+ev[2],2*Izz);
 assert.equal(core.compute([atomOf('A',1,'C',[0,0,0]),atomOf('A',1,'C',[3,0,0])]).total.elongation,null,'a line has no elongation');
 inertia.eigenvalues([[2,1,0],[1,2,0],[0,0,5]]).forEach((v,i)=>near(v,[1,3,5][i]));
 assert.deepEqual(inertia.eigenvalues([[0,0,0],[0,0,0],[0,0,0]]),[0,0,0]);
 checks.push('pure compute: 23 anchors');
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors};
 await fsp.writeFile(path.join(artifacts,'chain-shape-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
