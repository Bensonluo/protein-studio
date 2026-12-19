/* Wide blocks on the secondary pages must take the full width of their
   layout. On 批次管线 the target table sat in the column beside the import
   form (about 815 px of a 1140 px layout) with empty space to its left, and
   a banner above the page repeated the page's own description. UI contract
   fixtures only. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const projectRoot=path.resolve(__dirname,'..'),artifacts=path.join(projectRoot,'artifacts');
let server,browser;const checks=[],errors=[];
// Ratchet: lower this number when text colours are darkened; never raise it.
const LOW_CONTRAST_BASELINE=273;
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const jobs=[{id:'pl-job',name:'pl-job',engine:'reference',status:'completed',updatedAt:1,chains:[{id:'A',sequence:'AAAA'}],result:{structureUrl:'/api/jobs/pl-job/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues:[]}}];
const files={'pl-job/structure':read('1CRN.pdb')};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return jobs;
 if(jobs[0].id===url.pathname.split('/')[3])return jobs[0];
 const campaign={id:'pl-campaign',name:'布局契约夹具',engine:'reference',status:'completed',totalItems:2,counts:{delivered:2},settings:{seeds:[1],numSamples:1,numRecycles:3}};
 if(url.pathname==='/api/campaigns')return [campaign];
 if(url.pathname.startsWith('/api/campaigns/'))return {data:[],items:[],events:[]};
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 // Cluster content is what makes the ledger tables render; without it the legibility
 // ratchet below never sees this page's text.
 const clusterNode={id:'pl-node',name:'布局夹具节点',location:'aliyun',status:'offline',engine:'reference',demo:true,loaded:true,draining:false,devices:[],gpuGroups:[[]],modelInitCount:1,modelLoads:0,processedTargets:0,restartCount:0,runtimeVersion:'fixture-v1',settings:{numRecycles:3,numSamples:1},lastHeartbeat:1,maxResidues:5000,mode:'fixture'};
 const clusterBatch={id:'pl-batch',nodeId:'pl-node',location:'aliyun',status:'finished',total:2,completed:2,remaining:0,createdAt:'2026-10-22T22:51:50Z',gpuGroup:[],members:[]};
 const clusterTransfer={id:'pl-transfer',nodeId:'pl-node',batchId:'pl-batch',itemId:'pl-item',direction:'upload',bytes:12254,sha256:'ab',status:'accepted',createdAt:'2026-10-22T22:51:51Z'};
 const clusterEvents=[{id:1,timestamp:'2026-10-22T22:51:51Z',type:'validating',message:'输出包校验通过',itemId:'pl-item',nodeId:'pl-node',batchId:'pl-batch',origin:'worker'},{id:2,timestamp:'2026-10-22T22:51:55Z',type:'delivered',message:'结果包已接收',itemId:'pl-item',nodeId:'pl-node',batchId:'pl-batch',origin:'worker'}];
 if(url.pathname==='/api/cluster')return {nodes:[clusterNode],batches:[clusterBatch],transfers:[clusterTransfer],events:clusterEvents};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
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
 await page.evaluate(()=>{state.view='campaigns';renderMain();});
 await page.waitForSelector('.batch-items',{timeout:15000});
 // 1. The target table spans the layout; the monitor stays in the right column.
 // 1. The target table spans the layout; the monitor stacks in the right column.
 const boxes=await page.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {left:Math.round(b.left),width:Math.round(b.width),top:Math.round(b.top),bottom:Math.round(b.bottom)};};
  const side=[...document.querySelectorAll('.batch-side > *')].map(e=>{const b=e.getBoundingClientRect();return {cls:e.className,top:Math.round(b.top),bottom:Math.round(b.bottom),left:Math.round(b.left)};});
  return {layout:r('.batch-layout'),form:r('.batch-ingest'),items:r('.batch-items'),side,sideBox:r('.batch-side')};});
 assert.equal(boxes.items.width,boxes.layout.width,'items '+JSON.stringify(boxes.items)+' layout '+JSON.stringify(boxes.layout));
 assert.equal(boxes.sideBox.left,boxes.form.left+boxes.form.width+20);
 assert.ok(boxes.items.top>=boxes.sideBox.bottom-1&&boxes.items.top>=boxes.form.bottom-1);
 // The panels beside the form must not be pushed below it by the row the form occupies.
 assert.equal(boxes.side[0].cls,'toolbar batch-selector');
 assert.ok(boxes.side[1].top-boxes.side[0].bottom<=40,'gap '+JSON.stringify(boxes.side));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('the target table spans the batch layout ('+boxes.items.width+' px) below the monitor');
 // 2. No banner repeats the page description above the content.
 assert.equal(await page.locator('.batch-intro').count(),0);
 checks.push('no banner above the batch pipeline content');
 await page.evaluate(()=>{state.view='databases';renderMain();});
 await page.waitForSelector('.database-explainer',{timeout:15000});
 // 3. The database page starts with its three-step explainer, no banner above it.
 assert.equal(await page.locator('.batch-intro').count(),0);
 assert.equal(await page.locator('.database-explainer > div').count(),3);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('no banner above the database explainer');
 await page.evaluate(()=>{state.view='storage';renderMain();});
 await page.waitForSelector('.storage-layout',{timeout:15000});
 // 4. The storage page opens on its controls and live state, no banner above them.
 assert.equal(await page.locator('.storage-intro').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 checks.push('no banner above the storage controls');
 // 5. No decorative English eyebrows: small Latin-only labels (all caps, or
 // letter-spaced) outside tables. Chinese headings carry the meaning.
 const latin=[];
 for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);
  await page.waitForTimeout(300);
  const found=await page.evaluate(()=>[...document.querySelectorAll('main *, aside *, nav *')].filter(e=>e.children.length===0&&!e.closest('table,dialog,script,style')).map(e=>({t:(e.textContent||'').trim(),fs:parseFloat(getComputedStyle(e).fontSize),ls:parseFloat(getComputedStyle(e).letterSpacing)||0,c:String(e.className).slice(0,30)})).filter(x=>x.t&&x.t.length<=40&&x.fs<=9.5&&!/[\u3400-\u9fff]/.test(x.t)&&/[A-Za-z]{3,}/.test(x.t)&&(x.ls>=1||(x.t===x.t.toUpperCase()&&/[A-Z]{5,}/.test(x.t)))).map(x=>x.c+' :: '+x.t));
  for(const f of new Set(found))latin.push(view+': '+f);
 }
 assert.deepEqual(latin,[],'English eyebrows:\n'+latin.join('\n'));
 checks.push('no English eyebrow labels across 9 views');
 // 6. The task-count badge stays readable when its item is the active page.
 const lum=c=>c.match(/\d+(\.\d+)?/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const badge=async view=>{await page.evaluate(v=>{state.view=v;renderMain();},view);await page.waitForTimeout(200);return page.evaluate(()=>{const n=document.querySelector('#nav-job-count'),cs=getComputedStyle(n);return {fg:cs.color,bg:cs.backgroundColor};});};
 const contrast=({fg,bg})=>{const [a,b]=[lum(fg),lum(bg)].sort((x,y)=>y-x);return (a+.05)/(b+.05);};
 const idle=await badge('studio'),active=await badge('jobs');
 assert.ok(contrast(idle)>=3,'idle '+JSON.stringify(idle)+' '+contrast(idle).toFixed(1));
 assert.ok(contrast(active)>=3,'active '+JSON.stringify(active)+' '+contrast(active).toFixed(1));
 checks.push('task-count badge contrast on idle ('+contrast(idle).toFixed(1)+':1) and active ('+contrast(active).toFixed(1)+':1) nav items');
 // 7. Legibility ratchet: small text (<=12.5px) on a solid light background
 // must reach WCAG AA 4.5:1. The count of failing nodes may not grow.
 const low=[];
 for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(300);
  const found=await page.evaluate(view=>{
   const lum=([r,g,b])=>[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
   const lum1=h=>{const m=h.match(/[\d.]+/g).map(Number).slice(0,3);return lum(m);};
   const out=[];
   for(const e of document.querySelectorAll('main *, aside *, header *, footer *')){
    if(e.children.length||!(e.textContent||'').trim()||!e.getBoundingClientRect().width)continue;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0||parseFloat(cs.fontSize)>12.5)continue;
    const alpha=c=>{const m=c.match(/[\d.]+/g).map(Number);return m[3]??1;};
    let a=e,bg=null;while(a){const c=getComputedStyle(a);if(c.backgroundImage!=='none'){bg=null;break;}if(alpha(c.backgroundColor)>.99){bg=c.backgroundColor;break;}if(alpha(c.backgroundColor)>.05){bg=null;break;}a=a.parentElement;}
    if(!bg)continue;
    const L1=lum1(cs.color),L2=lum1(bg);if(L2<.35)continue; // dark surfaces are audited separately
    const ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    if(ratio<4.5)out.push(view+' '+String(e.className).slice(0,30)+' '+cs.color+' on '+bg+' '+ratio.toFixed(1)+' '+(e.textContent||'').trim().slice(0,16));
   }
   return out;},view);
  low.push(...found);
 }
 assert.ok(low.length<=LOW_CONTRAST_BASELINE,low.length+' low-contrast nodes (baseline '+LOW_CONTRAST_BASELINE+'):\n'+low.slice(0,25).join('\n'));
 checks.push('low-contrast small text nodes at most '+LOW_CONTRAST_BASELINE+' (now '+low.length+')');
 {
  // The ratchet only protects text that actually rendered: prove the cluster ledger is on the page.
  await page.evaluate(async()=>{state.view='cluster';renderMain();});
  await page.waitForTimeout(400);
  const rendered=await page.evaluate(()=>({nodes:document.querySelectorAll('main .cluster-node').length,rows:document.querySelectorAll('main .cluster-table tr').length,events:document.querySelectorAll('main .cluster-events li, main .cluster-events p').length}));
  assert.ok(rendered.nodes>=1,'cluster fixture renders a node card');
  assert.ok(rendered.rows>=2,'cluster fixture renders ledger rows, got '+rendered.rows);
  assert.ok(rendered.events>=1,'cluster fixture renders events, got '+rendered.events);
  checks.push('cluster fixture renders node card, ledger rows and events');
 }
 await page.screenshot({path:path.join(artifacts,'pages_layout.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,pureAnchors:0}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
