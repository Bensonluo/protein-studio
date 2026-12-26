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
const LOW_CONTRAST_BASELINE=0;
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
 const low=[],dark=[];
 for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(300);
  const found=await page.evaluate(view=>{
   const lum=([r,g,b])=>[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
   const lum1=h=>{const m=h.match(/[\d.]+/g).map(Number).slice(0,3);return lum(m);};
   const out={light:[],dark:[]};
   for(const e of document.querySelectorAll('main *, aside *, header *, footer *')){
    if(e.children.length||!(e.textContent||'').trim()||!e.getBoundingClientRect().width)continue;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0||parseFloat(cs.fontSize)>12.5)continue;
    const alpha=c=>{const m=c.match(/[\d.]+/g).map(Number);return m[3]??1;};
    let a=e,bg=null;while(a){const c=getComputedStyle(a);if(alpha(c.backgroundColor)>.99){bg=c.backgroundColor;break;}if(c.backgroundImage!=='none'&&alpha(c.backgroundColor)>.5){bg=c.backgroundColor;break;}if(alpha(c.backgroundColor)>.05){bg=null;break;}a=a.parentElement;}
    if(!bg)continue;
    const L1=lum1(cs.color),L2=lum1(bg);
    const ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    if(ratio<4.5)out[L2<.35?'dark':'light'].push(view+' '+String(e.className).slice(0,30)+' '+cs.color+' on '+bg+' '+ratio.toFixed(1)+' '+(e.textContent||'').trim().slice(0,16));
   }
   return out;},view);
  low.push(...found.light);dark.push(...found.dark);
 }
 assert.ok(low.length<=LOW_CONTRAST_BASELINE,low.length+' low-contrast nodes on light surfaces (baseline '+LOW_CONTRAST_BASELINE+'):\n'+low.slice(0,25).join('\n'));
 assert.ok(dark.length<=0,dark.length+' low-contrast nodes on dark surfaces (baseline 0):\n'+dark.slice(0,25).join('\n'));
 checks.push('low-contrast small text nodes: light at most '+LOW_CONTRAST_BASELINE+' (now '+low.length+'), dark at most 0 (now '+dark.length+')');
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
 // 8. Type floor: no rendered text below 10px on any view (Material 3 Label
 // Small is 11px; 10px is the data-dense floor). Guards the 7-9px micro type.
 const tiny=[];
 for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(250);
  const found=await page.evaluate(view=>{
   const out=[];
   for(const e of document.querySelectorAll('main *, aside *, header *, footer *')){
    if(e.children.length||!(e.textContent||'').trim()||!e.getBoundingClientRect().width||e.closest('svg'))continue;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
    const fs=parseFloat(cs.fontSize);if(fs>=10)continue;
    out.push(view+' '+fs.toFixed(1)+'px '+String(e.className).slice(0,30)+' '+e.tagName+' '+(e.textContent||'').trim().slice(0,16));
   }
   return out;},view);
  tiny.push(...found);
 }
 assert.deepEqual(tiny,[],'text below 10px:\n'+tiny.join('\n'));
 checks.push('no rendered text below 10px across 9 views');
 // 8b. Control labels: buttons, links, field labels and disclosure summaries
 // read at 11px (Material 3 Label Small floor). Table headers, cells and
 // monospace data keep the 10px data-dense floor from check 8.
 const smallControl=[];
 for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(250);
  const found=await page.evaluate(view=>{
   const out=[];
   for(const e of document.querySelectorAll('button,a,label,summary,legend')){
    if(e.closest('svg'))continue;if(!(e.textContent||'').trim()||!e.getBoundingClientRect().width)continue;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
    const fs=parseFloat(cs.fontSize);if(fs>=11)continue;
    out.push(view+' '+fs.toFixed(1)+'px '+e.tagName+'.'+String(e.className).slice(0,30)+' '+(e.textContent||'').trim().slice(0,16));
   }
   return out;},view);
  smallControl.push(...found);
 }
 assert.deepEqual(smallControl,[],'control labels below 11px:\n'+smallControl.join('\n'));
 checks.push('control labels render at 11px or more across 9 views');
 // 9. Keyboard focus ring: every Tab stop on a light or dark surface shows a
 // ring of at least 3:1 against the surface the ring is drawn on (WCAG 1.4.11).
 // A ring painted on the wrapping field by :focus-within counts for its input.
 const clum=cs=>cs.match(/\d+(\.\d+)?/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const ringFail=[],ringSeen=new Set();
 for(const view of ['studio','cluster','campaigns','storage','databases']){
  await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(300);
  await page.evaluate(()=>document.body.focus());
  for(let i=0;i<160;i++){
   await page.keyboard.press('Tab');
   const r=await page.evaluate(()=>{
    const e=document.activeElement;if(!e||e===document.body)return null;
    const alpha=c=>{const m=c.match(/[\d.]+/g).map(Number);return m[3]??1;};
    const bgOf=el=>{let a=el;while(a){const c=getComputedStyle(a);if(alpha(c.backgroundColor)>.99)return c.backgroundColor;if(c.backgroundImage!=='none'&&alpha(c.backgroundColor)>.5)return c.backgroundColor;a=a.parentElement;}return 'rgb(255, 255, 255)';};
    const cs=getComputedStyle(e);const off=parseFloat(cs.outlineOffset)||0;
    let ring={style:cs.outlineStyle,width:cs.outlineWidth,color:cs.outlineColor,bg:off>0?bgOf(e.parentElement||e):bgOf(e)};
    if(ring.style==='none'||parseFloat(ring.width)<2){const p=e.parentElement?getComputedStyle(e.parentElement):null;if(p&&p.outlineStyle!=='none'&&parseFloat(p.outlineWidth)>=2)ring={style:p.outlineStyle,width:p.outlineWidth,color:p.outlineColor,bg:bgOf(e.parentElement.parentElement||e.parentElement)};}
    return {key:e.tagName+'.'+String(e.className).slice(0,30)+'#'+e.id,ring};
   });
   if(!r||ringSeen.has(r.key))continue;ringSeen.add(r.key);
   const ring=r.ring;
   if(ring.style==='none'||parseFloat(ring.width)<2){ringFail.push(r.key+' no focus ring');continue;}
   const a=clum(ring.color),b=clum(ring.bg);const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   if(ratio<3)ringFail.push(r.key+' ring '+ring.color+' on '+ring.bg+' '+ratio.toFixed(1)+':1');
  }
 }
 assert.ok(ringSeen.size>=30,'focus sweep visited '+ringSeen.size+' stops');
 assert.deepEqual(ringFail,[],'focus rings below 3:1:\n'+ringFail.join('\n'));
 checks.push('Tab stops with a >=3:1 focus ring across 5 views ('+ringSeen.size+' stops visited)');
 // 10. Skip link (WCAG 2.4.1): first Tab stop, visible only when focused,
 // Enter moves focus into <main> without changing the route.
 // The sweep above switched views in place, so put the address back on the structure page, as the sidebar would.
 await page.evaluate(()=>{state.view='studio';state.job=state.jobs[0];history.replaceState(null,'','#studio');renderMain();});
 await page.reload();await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===1);await page.waitForTimeout(200);
 const firstFocusable=await page.evaluate(()=>{const f=document.querySelector('body a[href],body button,body input,body select,body textarea,body [tabindex]:not([tabindex="-1"])');return f?f.className:null;});
 assert.equal(firstFocusable,'skip-link','first focusable element is the skip link');
 const offscreen=await page.evaluate(()=>{const r=document.querySelector('.skip-link').getBoundingClientRect();return r.bottom<=0||r.top>=innerHeight;});
 assert.ok(offscreen,'skip link is off-screen before focus');
 await page.keyboard.press('Tab');await page.waitForTimeout(250);
 const focusedSkip=await page.evaluate(()=>{const e=document.activeElement;const r=e.getBoundingClientRect();return {cls:e.className,visible:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth};});
 assert.equal(focusedSkip.cls,'skip-link','first Tab lands on the skip link');
 assert.ok(focusedSkip.visible,'skip link is visible when focused');
 await page.keyboard.press('Enter');
 await page.waitForTimeout(150);
 const afterSkip=await page.evaluate(()=>({id:document.activeElement.id,hash:location.hash,view:state.view}));
 assert.equal(afterSkip.id,'content','Enter moves focus to main');
 assert.equal(afterSkip.view,'studio','route unchanged: '+JSON.stringify(afterSkip));
 await page.keyboard.press('Tab');
 const insideMain=await page.evaluate(()=>document.querySelector('#content').contains(document.activeElement));
 assert.ok(insideMain,'next Tab lands inside main');
 checks.push('skip link is first Tab stop, visible on focus, and moves focus into main');
 // 11. Reduced motion: with prefers-reduced-motion the cluster flow animation
 // and transitions collapse to near-zero instead of running forever.
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{state.view='cluster';renderMain();});await page.waitForTimeout(300);
 const motion=await page.evaluate(()=>{
  const out=[];
  for(const e of document.querySelectorAll('main *, aside *')){const cs=getComputedStyle(e);if(cs.animationName!=='none'&&parseFloat(cs.animationDuration)>0.01)out.push('animation '+cs.animationName+' '+cs.animationDuration);if(cs.transitionDuration.split(',').some(v=>parseFloat(v)>0.01))out.push('transition '+cs.transitionDuration);}
  return out;
 });
 await page.emulateMedia({reducedMotion:'no-preference'});
 assert.deepEqual(motion,[],'motion still running under reduced motion:\n'+motion.slice(0,10).join('\n'));
 checks.push('reduced motion stops animations and transitions');
 // 12. Target size (WCAG 2.5.8): every visible control outside running text
 // is at least 24x24, or passes the spacing exception (a 24px circle centred
 // on it does not touch another target). Native checkboxes wrapped in a
 // <label> count as the label's hit area and are skipped.
 {
  const targetFail=[],targetCount=[];
  for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
   await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(300);
   const res=await page.evaluate(()=>{
    const tg=[...document.querySelectorAll('button,a[href],input,select,textarea,summary,[role=button]')].filter(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&cs.visibility!=='hidden'&&cs.display!=='none';}).map(e=>{const r=e.getBoundingClientRect();return {e,r,cx:r.x+r.width/2,cy:r.y+r.height/2,w:r.width,h:r.height};});
    const eff=tg.filter(t=>{if(t.e.tagName==='INPUT'&&['checkbox','radio'].includes(t.e.type)&&t.e.closest('label'))return false;if(t.e.tagName==='A'&&getComputedStyle(t.e).display==='inline'&&t.e.closest('p,li,td,dd,span'))return false;return true;});
    const out=[];let seen=0;
    for(const t of eff){
     if(t.w>=24&&t.h>=24)continue;seen++;
     let bad=false;
     for(const o of eff){if(o===t||o.e.contains(t.e)||t.e.contains(o.e))continue;
      const px=Math.max(o.r.x,Math.min(t.cx,o.r.x+o.r.width)),py=Math.max(o.r.y,Math.min(t.cy,o.r.y+o.r.height));
      if(Math.hypot(px-t.cx,py-t.cy)<12||((o.w<24||o.h<24)&&Math.hypot(o.cx-t.cx,o.cy-t.cy)<24)){bad=true;break;}}
     if(bad)out.push(t.e.tagName+'.'+String(t.e.className).slice(0,26)+' "'+(t.e.textContent||'').trim().slice(0,12)+'" '+Math.round(t.w)+'x'+Math.round(t.h));
    }
    return {out,seen};});
   targetCount.push(view+':'+res.seen);targetFail.push(...res.out.map(t=>view+' '+t));
   }
  assert.deepEqual(targetFail,[],'targets under 24px that break the spacing exception:\n'+targetFail.join('\n'));
  checks.push('controls meet WCAG 2.5.8 24px size or spacing exception ('+targetCount.join(' ')+')');
 }
 // 13. Table semantics (WCAG 1.3.1 / 4.1.2): every table carries an accessible
 // name (aria-label or caption), every th declares its axis via scope, and
 // the decorative brand mark SVG is hidden from assistive tech.
 {
  const tableFail=[],tableCount=[];
  for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
   await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(250);
   const res=await page.evaluate(view=>{
    const out=[];let tables=0;
    for(const table of document.querySelectorAll('table')){
     tables++;
     if(!table.getAttribute('aria-label')&&!table.querySelector('caption'))out.push(view+' table without name');
     for(const th of table.querySelectorAll('th')){
      if(!['col','row'].includes(th.getAttribute('scope')))out.push(view+' th without scope: '+(th.textContent||'').trim().slice(0,12));
     }
    }
    for(const svg of document.querySelectorAll('.brand-mark svg')){
     if(svg.getAttribute('aria-hidden')!=='true')out.push(view+' brand-mark svg not aria-hidden');
    }
    return {out,tables};},view);
   tableCount.push(view+':'+res.tables);tableFail.push(...res.out);
  }
  assert.deepEqual(tableFail,[],'table/SVG semantics gaps:\n'+tableFail.join('\n'));
  checks.push('tables named and every th has scope; brand mark hidden ('+tableCount.join(' ')+')');
 }
 // 14. 3D viewport text alternative (WCAG 1.1.1) and toggle semantics
 // (WCAG 4.1.2): the viewer canvas carries role=img + aria-label, the display
 // mode group is labelled, style and rotation toggles expose aria-pressed,
 // and the decorative axis gizmo is hidden from assistive tech.
 {
  await page.evaluate(()=>{state.view='studio';state.job=state.jobs[0];renderMain();});await page.waitForTimeout(400);
  const res=await page.evaluate(()=>{
   const out=[];
   for(const img of document.querySelectorAll('[role="img"]')){if(!(img.getAttribute('aria-label')||'').trim())out.push('role=img without label');}
   for(const b of document.querySelectorAll('[data-style],#rotate-view')){if(!['true','false'].includes(b.getAttribute('aria-pressed')))out.push('toggle without aria-pressed: '+(b.textContent||'').trim());}
   for(const g of document.querySelectorAll('.viewer-toolbar .segmented')){if(g.getAttribute('role')!=='group'||!g.getAttribute('aria-label'))out.push('segmented without role=group label');}
   for(const a of document.querySelectorAll('.viewer-overlay-bottom .axis')){if(a.getAttribute('aria-hidden')!=='true')out.push('axis svg not aria-hidden');}
   const viewer=document.querySelector('#molecule-viewer[role="img"]');
   if(!viewer)out.push('viewer container has no role=img');
   else if(!/三维结构视图/.test(viewer.getAttribute('aria-label')||''))out.push('viewer label lacks description');
   return out;
  });
  assert.deepEqual(res,[],'viewer semantics gaps:\n'+res.join('\n'));
  checks.push('3D viewport has a text alternative; viewer toggles expose aria-pressed');
 }
 // 15. Document title tracks the active view and selected job (WCAG 2.4.2
 // Page Titled for client-side views): every view sets a unique, descriptive
 // document.title, the studio title names the selected job, and the trailing
 // heading dot is decorative and hidden from screen readers.
 {
  const titles=[],titleFail=[];
  for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
   await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(200);
   const res=await page.evaluate(()=>({title:document.title,viewTitle:views[state.view][0],jobName:state.job?.name||'',dot:document.querySelector('#page-title .heading-dot')?.getAttribute('aria-hidden')}));
   titles.push(res.title);
   if(!res.title.startsWith(res.viewTitle+' · '))titleFail.push(view+' title does not start with view name: '+res.title);
   if(!res.title.endsWith('Foldspace'))titleFail.push(view+' title does not end with Foldspace: '+res.title);
   if(view==='studio'&&res.jobName&&!res.title.includes(res.jobName.replace(/\s+/g,' ').trim().slice(0,36)))titleFail.push('studio title omits selected job name: '+res.title);
   if(res.dot!=='true')titleFail.push(view+' heading dot not aria-hidden');
  }
  if(new Set(titles).size!==9)titleFail.push('views do not have unique titles: '+titles.join(' | '));
  assert.deepEqual(titleFail,[],'document title gaps:\n'+titleFail.join('\n'));
  checks.push('document title tracks every view and the selected job ('+titles.length+' unique)');
 }
 // 16. Heading outline (WCAG 1.3.1 / 2.4.6): the effective accessible heading
 // level (aria-level when present, native tag level otherwise) never jumps by
 // more than one in document order, starts at level 1, and any aria-level is a
 // real override of the native level rather than redundant markup.
 {
  const outlineFail=[],outlineCount=[];
  for(const view of ['studio','jobs','campaigns','cluster','databases','pipeline','storage','sources','environment']){
   await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(250);
   const res=await page.evaluate(view=>{
    const out=[];let prev=0,count=0,overrides=0;
    for(const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6')){
     if(h.closest('dialog:not([open])'))continue;
     count++;
     const native=Number(h.tagName[1]);
     const aria=h.getAttribute('aria-level');
     const level=aria?Number(aria):native;
     if(aria){overrides++;if(!Number.isInteger(level)||level<1||level>=native)out.push(view+' redundant/invalid aria-level='+aria+' on h'+native);}
     if(level>prev+1)out.push(view+' heading jump '+prev+' -> '+level+' "'+(h.textContent||'').trim().slice(0,14)+'"');
     prev=level;
    }
    return {out,count,overrides};},view);
   outlineCount.push(view+':'+res.count+'/'+res.overrides);outlineFail.push(...res.out);
  }
  assert.deepEqual(outlineFail,[],'heading outline gaps:\n'+outlineFail.join('\n'));
  checks.push('heading outline never skips levels; aria-level overrides repair section headings ('+outlineCount.join(' ')+')');
 }
 // 17. Toggle state on the cluster location filter (WCAG 4.1.2): each button
 // in the location group exposes aria-pressed matching its active state, and
 // pressing another location moves the pressed state with it.
 {
  await page.evaluate(()=>{state.view='cluster';renderMain();});await page.waitForTimeout(700);
  const initial=await page.evaluate(()=>[...document.querySelectorAll('[data-cluster-location]')].map(b=>({loc:b.dataset.clusterLocation,active:b.classList.contains('active'),pressed:b.getAttribute('aria-pressed')})));
  const locFail=[];
  if(initial.length<3)locFail.push('cluster location group missing ('+initial.length+' buttons)');
  for(const b of initial){if(b.pressed!==String(b.active))locFail.push(b.loc+' aria-pressed='+b.pressed+' but active='+b.active);}
  const target=initial.find(b=>!b.active)?.loc||'local';
  await page.locator(`[data-cluster-location="${target}"]`).click();await page.waitForTimeout(400);
  const after=await page.evaluate(()=>[...document.querySelectorAll('[data-cluster-location]')].map(b=>({loc:b.dataset.clusterLocation,active:b.classList.contains('active'),pressed:b.getAttribute('aria-pressed')})));
  for(const b of after){if(b.pressed!==String(b.active))locFail.push('after click '+b.loc+' aria-pressed='+b.pressed+' but active='+b.active);}
  if(after.find(b=>b.loc===target)?.pressed!=='true')locFail.push('clicked location '+target+' not pressed');
  assert.deepEqual(locFail,[],'cluster filter toggle state gaps:\n'+locFail.join('\n'));
  checks.push('cluster location filter exposes aria-pressed and updates it on selection');
 }
 // 18. Keyboard access to overflowing scroll regions (WCAG 2.1.1 / 2.1.3):
 // at a narrow viewport every horizontally/vertically overflowing scroll
 // wrapper takes a tab stop, a region role and a non-empty label; wrappers
 // that do not overflow stay out of the tab order, and a wrapper that stops
 // overflowing after a resize gives its tab stop back.
 {
  const sel='.table-scroll,.storage-table-scroll,.cluster-table-wrap,.cluster-events,.chain-architecture-canvas,.cav-wrap,.ib-wrap,.ss-wrap,.rm-outliers,.dm-wrap,.sa-matrix-wrap,.io-structure,.sequence-container';
  const scrollFail=[],scrollSeen=[];
  await page.setViewportSize({width:390,height:844});
  for(const view of ['jobs','storage','campaigns','pipeline','cluster']){
   await page.evaluate(v=>{state.view=v;state.job=state.jobs[0];renderMain();},view);await page.waitForTimeout(350);
   const rows=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(el=>({cls:el.className,overflow:el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1,tab:el.getAttribute('tabindex'),role:el.getAttribute('role'),label:el.getAttribute('aria-label')||''})),sel);
   for(const r of rows){
    if(r.overflow){
     scrollSeen.push(view+':'+r.cls);
     if(r.tab!=='0')scrollFail.push(view+' '+r.cls+' overflows without tabindex=0');
     if(r.role!=='region')scrollFail.push(view+' '+r.cls+' overflows without role=region');
     if(!r.label.trim())scrollFail.push(view+' '+r.cls+' overflows without aria-label');
    }else{
     if(r.tab!==null)scrollFail.push(view+' '+r.cls+' does not overflow but has tabindex');
     if(r.role!==null)scrollFail.push(view+' '+r.cls+' does not overflow but has role '+r.role);
    }
   }
  }
  if(scrollSeen.length<2)scrollFail.push('expected several overflowing scroll regions at 390px, saw '+scrollSeen.length);
  await page.setViewportSize({width:1450,height:1100});
  await page.evaluate(()=>{state.view='jobs';state.job=state.jobs[0];renderMain();});await page.waitForTimeout(350);
  const wide=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(el=>({cls:el.className,overflow:el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1,tab:el.getAttribute('tabindex'),role:el.getAttribute('role')})),sel);
  for(const r of wide){if(!r.overflow&&(r.tab!==null||r.role!==null))scrollFail.push('after widening, '+r.cls+' still has tabindex/role');}
  assert.deepEqual(scrollFail,[],'scroll region keyboard access gaps:\n'+scrollFail.join('\n'));
  checks.push('overflowing scroll regions are keyboard-focusable labelled regions; non-overflowing ones stay inert ('+scrollSeen.length+' overflowing at 390px)');
 }
 await page.screenshot({path:path.join(artifacts,'pages_layout.png'),fullPage:true});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:errors,pureAnchors:0}));
 }catch(error){console.error(error);console.log(JSON.stringify({checks:checks.length,pageErrors:errors}));process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
