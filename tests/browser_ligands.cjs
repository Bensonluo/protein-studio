/* UI contract fixtures only: synthetic coordinates test the ligands card;
   no protein prediction, real scientific results or production API
   mutation. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
const pad=(v,w)=>String(v).padStart(w),fix=v=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c,element,het)=>`${het?'HETATM':'ATOM  '}${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn.padEnd(3)} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${(element||name[0]).padEnd(2)}  `;
// Protein: ALA A1 (N at the origin, CA at 1.46), ALA A2 far away, GLU B1.
// LIG A100: C1 4.00 A from N of A1 (on the default cutoff, inclusive) and
// 2.54 A from its CA; C2 touches nothing; one hydrogen is ignored.
// Water near A1 is not a ligand. MG B5 sits 1.00 A from OE1 of B1.
// SO4 A300 has no protein around it.
const lines=[
 atom(1,'N','ALA','A',1,[0,0,0]),atom(2,'CA','ALA','A',1,[1.46,0,0]),atom(3,'CA','ALA','A',2,[10,0,0]),
 atom(4,'OE1','GLU','B',1,[50,0,0]),
 atom(5,'C1','LIG','A',100,[4,0,0],'C',true),atom(6,'C2','LIG','A',100,[20,0,0],'C',true),atom(7,'H1','LIG','A',100,[4.5,0,0],'H',true),
 atom(8,'O','HOH','A',200,[1,0,0],'O',true),atom(9,'MG','MG','B',5,[49,0,0],'MG',true),atom(10,'O1','SO4','A',300,[0,0,80],'O',true)];
const pdb=lines.join('\n')+'\nEND\n', proteinOnly=[lines[0],lines[1],lines[2],lines[3]].join('\n')+'\nEND\n';
const cifOf=list=>'data_lg\nloop_\n_atom_site.group_PDB\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.type_symbol\n_atom_site.pdbx_PDB_model_num\n'+list.map(l=>{const name=l.substr(12,4).trim(),resn=l.substr(17,3).trim(),ch=l[21],rn=+l.substr(22,4),el=l.substr(76,2).trim(),xyz=[+l.substr(30,8),+l.substr(38,8),+l.substr(46,8)];return `${l.startsWith('HETATM')?'HETATM':'ATOM'} ${name} . ${resn} ${ch} ${rn} ${xyz.map(v=>v.toFixed(3)).join(' ')} ${el} 1`;}).join('\n')+'\n';
const mkJob=(id,ids)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:ids.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}});
const allJobs=[mkJob('lg-a',['A','B']),mkJob('lg-cif',['A','B']),mkJob('lg-none',['A','B']),mkJob('lg-empty',['A','B']),mkJob('lg-single',['A'])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
const files={'lg-a/structure':pdb,'lg-cif/structure':cifOf(lines),'lg-none/structure':proteinOnly,'lg-empty/structure':'END\n','lg-single/structure':pdb};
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
const settled=page=>page.waitForFunction(()=>{const card=document.getElementById('ligand-card');return card&&!card.textContent.includes('计算中');},null,{timeout:20000});
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#ligand-run');await settled(page);}
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i).sort(),count:state.ligandLines}));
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

 // 1. Card is idle until requested, with the range control, after the chain-fit card.
 await mount(page,'lg-a');
 assert.equal(await page.locator('#ligand-card').count(),1);
 assert.equal(await page.locator('#ligand-matrix').count(),0);
 assert.equal(await page.locator('#ligand-cutoff').inputValue(),'4.0');
 assert.match(await text(page.locator('#ligand-card h3')),/配体与结合残基/);
 const order=await page.evaluate(()=>['chain-fit-card','ligand-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order[1]>order[0],`card order ${order}`);
 await mount(page,'lg-single');
 assert.equal(await page.locator('#ligand-card').count(),1,'single-chain structures can carry ligands too');
 checks.push('card shown for completed structures, idle until requested, range control at 4.0');

 // 2. Ligands with their binding residues; water and hydrogens stay out.
 await mount(page,'lg-a');await run(page);
 const rows=page.locator('#ligand-matrix tbody tr[data-ligand]');
 assert.equal(await rows.count(),3);
 const table=await rows.evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
 assert.deepEqual(table,[['LIG','A100','2','1','2.54','ALA A1'],['MG','B5','1','1','1.00','GLU B1'],['SO4','A300','1','0','—','—']]);
 assert.equal(await text(page.locator('#ligand-card [data-stat="ligands"] b')),'3');
 assert.equal(await text(page.locator('#ligand-card [data-stat="bound"] b')),'2');
 checks.push('three ligands listed with atoms, binding residues and nearest distance; water and hydrogens ignored');

 // 3. Row click highlights the ligand in orange and its residues in green; clear removes them.
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows.first().click();
 await page.waitForFunction(()=>state.ligandLines===1,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,['A:1','A:100']);
 assert.equal(await rows.first().getAttribute('aria-current'),'true');
 await page.locator('#ligand-matrix tbody tr[data-ligand]').nth(2).click();
 await page.waitForFunction(()=>state.ligandLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,['A:300']);
 await page.click('#ligand-clear');
 await page.waitForFunction(()=>state.ligandLines===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 checks.push('row click highlights ligand and pocket residues in the 3D viewer; clear button removes them');

 // 4. The range control recomputes; out-of-range input is reset.
 await page.fill('#ligand-cutoff','2.6');await page.locator('#ligand-cutoff').press('Tab');await settled(page);
 const counts=()=>rows.evaluateAll(trs=>trs.map(tr=>tr.children[3].textContent));
 assert.match(await text(rows.first()),/LIG/,'2.6 A keeps LIG on A1 only');
 assert.deepEqual(await counts(),['1','1','0']);
 await page.fill('#ligand-cutoff','2.5');await page.locator('#ligand-cutoff').press('Tab');await settled(page);
 assert.deepEqual(await counts(),['1','0','0'],'at 2.5 A the 2.54 A contact is gone');
 checks.push('range control recomputes the pocket; invalid values are reset');

 assert.equal(await page.locator('#ligand-cutoff').inputValue(),'2.5');
 // 5. Protein-only structures say so; mmCIF agrees with PDB; empty file refuses.
 await mount(page,'lg-none');await run(page);
 assert.match(await text(page.locator('#ligand-card')),/没有配体/);
 assert.equal(await rows.count(),0);
 // The range set above persists while the page is open; put it back to 4.0 first.
 await mount(page,'lg-cif');await page.fill('#ligand-cutoff','4.0');await page.locator('#ligand-cutoff').press('Tab');await run(page);
 assert.deepEqual(await page.locator('#ligand-matrix tbody tr[data-ligand]').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.trim()))),table);
 assert.equal(await rows.count(),3);
 assert.match(await text(rows.nth(1)),/GLU B1/);
 await mount(page,'lg-empty');await page.click('#ligand-run');await settled(page);
 assert.match(await text(page.locator('#ligand-error')),/没有可分析的/);
 checks.push('protein-only structure reports no ligands; mmCIF parses; empty file refuses');

 // 6. Accessibility and layout: scopes, table label, no overflow.
 await mount(page,'lg-a');
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#ligand-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#ligand-matrix').getAttribute('aria-label'),input:document.querySelector('#ligand-cutoff').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&a11y.input&&!a11y.overflow);
 checks.push('accessibility: th scopes, table and input labels, no overflow');
 await page.locator('#ligand-card').screenshot({path:path.join(artifacts,'ligand-card.png')});

 // 7. Pure anchors on the browser module.
 const pure=await page.evaluate(()=>{
  const api=window.FoldspaceLigand,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const at=(resn,chain,resi,xyz,name)=>({name:name||(resn==='HOH'?'O':'C1'),resn,chain,resi,xyz});
  const base=[at('ALA','A',1,[0,0,0]),at('LIG','A',9,[4,0,0])];
  chk('4.0 A is inclusive',api.compute(base).rows[0].residues===1);
  chk('a tighter cutoff drops the contact',api.compute(base,{cutoff:3.9}).rows[0].residues===0&&api.compute(base,{cutoff:3.9}).rows[0].nearest===null);
  chk('invalid cutoffs fall back to 4.0',api.compute(base,{cutoff:-1}).cutoff===4&&api.compute(base,{cutoff:'x'}).cutoff===4);
  const nucleic=api.compute([at('ALA','A',1,[0,0,0]),at('DA','D',3,[3,0,0])]);
  chk('nucleotides are ligands: protein-DNA contacts are listed',nucleic.rows[0].resn==='DA'&&nucleic.rows[0].contacts[0].chain==='A');
  chk('water names are never ligands',['HOH','WAT','DOD'].every(w=>api.compute([at('ALA','A',1,[0,0,0]),at(w,'A',7,[1,0,0])]).total===0));
  const many=api.compute(Array.from({length:205},(_,i)=>at('X'+i,'A',500+i,[0,0,40+i])));
  chk('more than 200 ligands are capped and flagged',many.rows.length===200&&many.truncated===true&&many.total===205);
  const parsed=api.parseAtoms('ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 90.00           N\nATOM      2 CA  ALA A   1       1.000   0.000   0.000  1.00 90.00           C\nEND\n','pdb');
  chk('parser keeps heavy atoms',parsed.length===2&&parsed[1].name==='CA');
  const plain='ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 90.00           N';
  const second=plain.slice(0,11)+'2'+plain.slice(12,30)+'    5.000'+plain.slice(38);
  const alt=api.parseAtoms(plain+'\n'+second.slice(0,16)+'B'+second.slice(17)+'\n','pdb');
  chk('alternate location B is ignored',alt.length===1);
  const hydro=api.parseAtoms('HETATM    1  H1  LIG A 100       1.000   0.000   0.000  1.00 90.00           H\nHETATM    2  C1  LIG A 100       2.000   0.000   0.000  1.00 90.00           C\n','pdb');
  chk('ligand hydrogens are dropped',hydro.length===1&&hydro[0].name==='C1');
  let thrown='';try{api.compute([]);}catch(error){thrown=error.message;}
  chk('empty input is refused',thrown==='结构中没有可分析的重原子（空文件或非蛋白链）',thrown);
  return {ok,fail};
 });
 assert.deepEqual(pure.fail,[],'pure anchors');
 checks.push(`pure compute: ${pure.ok.length} anchors`);
 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'ligand-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
