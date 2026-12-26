'use strict';

const icons = {
  molecule:'<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="m8 8 3 7m3 0 3-7M9 7h6"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  workflow:'<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M9 6h6a3 3 0 0 1 3 3v6M6 9v9h9"/>',
  book:'<path d="M12 5v15M3 4c4-1 6 0 9 1 3-1 5-2 9-1v15c-4-1-6 0-9 1-3-1-5-2-9-1V4Z"/>',
  server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
  chevrons:'<path d="m8 8 4-4 4 4m-8 8 4 4 4-4"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.8 8.4a2.4 2.4 0 0 1 4.6 1c0 1.6-2.4 2-2.4 3.6m0 3h.01"/>',
  upload:'<path d="M12 16V3m-4 4 4-4 4 4M4 15v5h16v-5"/>',plus:'<path d="M12 4v16M4 12h16"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',
  play:'<path d="m8 4 12 8-12 8V4Z"/>',pause:'<path d="M8 5v14M16 5v14"/>',download:'<path d="M12 3v13m-4-4 4 4 4-4M4 17v4h16v-4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4Zm12-12 4 4"/>',
  star:'<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z"/>',
  chain:'<path d="m9 15 6-6M8 12l-2 2a4 4 0 0 0 6 6l2-2m-2-12 2-2a4 4 0 0 1 6 6l-2 2"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  rotate:'<path d="M20 8a8 8 0 1 0 .5 7M20 3v5h-5"/>',camera:'<path d="M4 7h4l2-3h4l2 3h4v13H4V7Z"/><circle cx="12" cy="13" r="3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',chart:'<path d="M3 3v18h18M6 15l4-5 4 3 6-8"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  file:'<path d="M5 3h9l5 5v13H5V3Zm9 0v6h5M8 13h8M8 17h6"/>',code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
  sparkles:'<path d="m12 3 2 6 6 3-6 2-2 7-2-7-6-2 6-3 2-6ZM21 2v4m-2-2h4"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2"/>',trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',cpu:'<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v4m6-4v4M9 19v4m6-4v4M1 9h4m-4 6h4M19 9h4m-4 6h4"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.molecule}</svg>`;
const $ = selector => document.querySelector(selector);
const escapeHTML = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const JOBS_SORTS=['recent','status','confidence','name-asc','name-desc','created-desc','created-asc'];
// The list sort is a workspace preference: remember it across reloads, ignore
// corrupted or unknown stored values, and clear storage when back to default.
function readJobsSort() {try{const value=localStorage.getItem('foldspace.jobsSort');return JOBS_SORTS.includes(value)?value:'recent';}catch{return 'recent';}}
function saveJobsSort(value) {try{if(value&&value!=='recent')localStorage.setItem('foldspace.jobsSort',value);else localStorage.removeItem('foldspace.jobsSort');}catch{}}
const state = {view:'studio', jobs:[], selectedId:null, job:null, system:{engines:[]}, engines:[], example:null, selectedEngine:'reference', viewer:null, style:'cartoon', color:'confidence', spinning:false, light:false, selectedResidue:null, search:'', filter:'all', pending:false, autoSeeded:false, sources:[], error:null, engineDrafts:{}, parametersEngine:null, submitting:false, selectionRequest:0, modelIndex:0, modelJobId:null, jobsSort:readJobsSort(), lowConf:0, iface:false, contactLines:false, contactLineCount:0, polling:false, ifaceFocus:null, lirFillGaps:10, lirMinSeg:3, lirExportMode:'full', scoreMatrixLL:'ilis', scoreMatrixUR:'ilisa', lirCutoffPae:12, lirCutoffContact:8, lirCutoffActive:false, lirCutoffRows:null, lirCutoffJobId:null,importConfidenceFiles:null,dockqRefId:null,dockqRec:null,dockqLig:null,dockqResult:null};
let rowKeysBound=false;
const statusLabels = {completed:'已完成',running:'运行中',queued:'排队中',failed:'失败',cancelled:'已取消'};
const engineNames = {reference:'参考结构',alphafold2:'AlphaFold 2',alphafold3:'AlphaFold 3',colabfold:'ColabFold',import:'结构导入'};
const views = {studio:['结构工作台','结构工作台。','提交预测任务、导入结构，并在三维视图中查看模型与分析结果。'],jobs:['任务队列','任务队列。','查看预测任务的执行状态、参数与输出文件。'],pipeline:['预测管线','预测管线。','按阶段查看从输入校验到结果交付的处理流程。'],sources:['研究与依据','研究与依据。','列出各功能采用的实现及其文献与数据来源。'],environment:['运行环境','运行环境。','检查各计算引擎的可用状态，以及工作台与 GPU 预测环境的连接。']};
views.campaigns=['批次管线','批次管线。','跟踪批次任务的流式导入、分阶段执行、缓冲与逐项交付。'];
views.databases=['序列与模板库','序列与模板库。','检查序列库、模板库及索引的路径、版本与可读状态。'];
views.cluster=['混合云执行','混合云执行。','查看计算节点、执行中的批次与数据传输记录。'];
views.storage=['存储与缓存','存储与缓存。','查看准备缓存占用、受保护引用与可回收空间。'];

const appBasePath = document.querySelector('meta[name="protein-studio-base-path"]')?.content || '';
function appUrl(path) {
  if (typeof path !== 'string') throw new TypeError('Application URL must be a string');
  return appBasePath && (path.startsWith('/api/') || path.startsWith('/worker/') || path === '/sources.json') ? appBasePath + path : path;
}

const ETAG_CACHE_LIMIT=30,etagCache=new Map();
async function api(path, options={}) {
  // The server stamps each unchanged reply with the same ETag and answers a repeat
  // request with an empty 304 (the GitHub API's conditional requests), so the task
  // poll costs headers instead of the whole list while nothing moves.
  const url=appUrl(path),cacheable=!options.method&&!options.body&&options.cache!=='no-store',known=cacheable&&etagCache.get(url);
  const response = await fetch(url, {...options, headers:{'Content-Type':'application/json',...(known?{'If-None-Match':known.etag}:{}),...options.headers}});
  if(response.status===304&&known)return structuredClone(known.data);
  const data = await response.json().catch(() => ({}));
  const etag=cacheable&&response.ok&&response.headers.get('ETag');
  if(etag){etagCache.delete(url);etagCache.set(url,{etag,data});if(etagCache.size>ETAG_CACHE_LIMIT)etagCache.delete(etagCache.keys().next().value);}
  if (!response.ok) throw Object.assign(new Error(typeof data.error === 'string' ? data.error : data.message || `请求失败 (${response.status})`),{status:response.status});
  return data;
}
// Status messages (WCAG 4.1.3 / 2.2.1): confirmations announce through the
// persistent polite region and auto-dismiss after 5.5s with the timer paused
// on hover or focus; errors use role=alert and stay until dismissed, since an
// error that vanishes before it is read cannot be acted on. Every toast keeps
// a real close button and the stack is capped so it never grows without bound.
// The tab icon carries a dot while a task is running or queued, so a person in
// another tab sees that Foldspace is still working without switching back
// (Jupyter notebook marks a busy kernel the same way, and dropped the earlier
// "(Busy)" title prefix because short tabs cut it off).
let busyIcon=null,busyIconShown=null;
function showBusyIcon(busy){
  if(busy===busyIconShown)return;
  const link=$('#app-icon');if(!link||!link.href)return;
  busyIconShown=busy;
  if(!busy){link.href=link.dataset.idle||link.href;return;}
  const idle=link.dataset.idle||link.href;link.dataset.idle=idle;
  if(busyIcon){link.href=busyIcon;return;}
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const context=canvas.getContext('2d');const image=new Image();
  image.onload=()=>{try{
    context.drawImage(image,0,0,64,64);
    context.beginPath();context.arc(49,49,12,0,Math.PI*2);context.fillStyle='#c6ef86';context.fill();
    context.lineWidth=4;context.strokeStyle='#112630';context.stroke();
    busyIcon=canvas.toDataURL('image/png');if(busyIconShown)link.href=busyIcon;
  }catch{/* the plain icon stays when the image cannot be drawn */}};
  image.src=idle;
}
function documentTitle(title, jobName) {
  const shown=jobName?String(jobName).replace(/\s+/g,' ').trim().slice(0,36):'';
  return shown?`${title} · ${shown} · Foldspace`:`${title} · Foldspace`;
}
function toast(message, error=false, action=null) {
  const container=$('#toast-container');if(!container)return;
  const el=document.createElement('div');el.className=`toast${error?' error':''}`;
  if(error)el.setAttribute('role','alert');
  const text=document.createElement('span');text.className='toast-message';text.textContent=message;
  const close=document.createElement('button');close.type='button';close.className='toast-close';close.setAttribute('aria-label','关闭提示');
  const glyph=document.createElement('span');glyph.setAttribute('aria-hidden','true');glyph.textContent='×';close.append(glyph);
  // A toast with an action stays until it is dismissed (Carbon: an actionable
  // toast "should remain on screen until the user dismisses it").
  if(action){
    const button=document.createElement('button');button.type='button';button.className='toast-action';button.textContent=action.label;
    button.addEventListener('click',()=>{remove();action.run();});
    el.append(text,button,close);
  }else el.append(text,close);
  const remove=()=>{clearTimeout(timer);el.remove();};
  let timer=null;
  close.addEventListener('click',remove);
  close.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();remove();}});
  container.append(el);
  while(container.children.length>4)container.firstElementChild.remove();
  if(error){
    // role=alert announces on insertion; nothing else to schedule.
  }else{
    const status=$('#toast-status');
    if(status&&!action){status.textContent='';requestAnimationFrame(()=>{if(status.isConnected)status.textContent=message;});}
    const start=()=>{clearTimeout(timer);timer=setTimeout(remove,5500);};
    if(!action)start();
    el.addEventListener('pointerenter',()=>clearTimeout(timer));
    el.addEventListener('pointerleave',()=>{if(!el.contains(document.activeElement))start();});
    el.addEventListener('focusin',()=>clearTimeout(timer));
    el.addEventListener('focusout',()=>{if(!el.matches(':hover'))start();});
  }
}
function hydrateIcons(root=document) {root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));hydrateTables(root);normalizeHeadingLevels();hydrateScrollRegions(root);}
// Heading outline (WCAG 1.3.1 / 2.4.6): several views emit section headings as
// h3 straight under the page h1, skipping h2. The browser's accessible heading
// level is native unless aria-level overrides it, so cap any jump to +1 in
// document order without renaming tags (CSS depends on the element names).
function normalizeHeadingLevels() {
  let previous=0;
  for(const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6')){
    if(el.closest('dialog:not([open])'))continue;
    const native=Number(el.tagName[1]);
    const level=Math.max(1,Math.min(native,previous+1));
    if(level!==native)el.setAttribute('aria-level',String(level));
    else if(el.hasAttribute('aria-level'))el.removeAttribute('aria-level');
    previous=level;
  }
}
// Table semantics (WCAG 1.3.1 / 4.1.2): header cells declare their axis, and
// each table without a caption takes the name of the panel heading above it.
// Runs with icon hydration so every re-render path (views, dialogs, monitors)
// gets the same treatment.
function hydrateTables(root=document) {
  const tables=[...(root.matches?.('table')?[root]:[]),...root.querySelectorAll('table')];
  for(const table of tables){
    if(!table.hasAttribute('aria-label')&&!table.querySelector('caption')){
      const host=table.closest('section,.panel,.card,.dialog');
      const heading=host?.querySelector('h2,h3,h4');
      if(heading){const copy=heading.cloneNode(true);copy.querySelectorAll('.count-pill,.count,small,.badge').forEach(el=>el.remove());const label=copy.textContent.replace(/\s+/g,' ').trim();if(label)table.setAttribute('aria-label',label);}
    }
    const rows=[...table.rows];
    for(const th of table.querySelectorAll('th:not([scope])')){
      const row=th.parentElement;if(!row)continue;
      if(row.closest('thead')||row===rows[0])th.setAttribute('scope','col');
      else if(th.cellIndex===0&&row.querySelectorAll('th').length>=1&&row.querySelectorAll('td').length>0)th.setAttribute('scope','row');
      else th.setAttribute('scope','col');
    }
  }
}
// Keyboard access to scroll regions (WCAG 2.1.1 / 2.1.3): a horizontally or
// vertically overflowing wrapper cannot be scrolled by keyboard users unless
// it is focusable. Only overflowing wrappers take a tab stop, get a region
// role and a label so the stop is announced; non-overflowing ones stay inert.
const SCROLL_REGION_SELECTOR='.table-scroll,.storage-table-scroll,.cluster-table-wrap,.cluster-events,.chain-architecture-canvas,.cav-wrap,.ib-wrap,.ss-wrap,.rm-outliers,.dm-wrap,.sa-matrix-wrap,.io-structure,.sequence-container';
function scrollRegionLabel(el) {
  const own=el.getAttribute('data-scroll-label')||el.getAttribute('aria-label');
  if(own)return own;
  const table=el.querySelector('table[aria-label]');
  if(table){const label=table.getAttribute('aria-label').trim();if(label)return label+'（可滚动）';}
  const host=el.closest('section,.panel,.card');
  const heading=host?.querySelector('h2,h3,h4');
  if(heading){const copy=heading.cloneNode(true);copy.querySelectorAll('.count-pill,.count,small,.badge').forEach(n=>n.remove());const label=copy.textContent.replace(/\s+/g,' ').trim();if(label)return label+'（可滚动）';}
  return '可滚动内容';
}
function hydrateScrollRegions(root=document) {
  const candidates=[...(root.matches?.(SCROLL_REGION_SELECTOR)?[root]:[]),...root.querySelectorAll(SCROLL_REGION_SELECTOR)];
  for(const el of candidates){
    if(el.closest('dialog:not([open])'))continue;
    const overflows=el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1;
    if(overflows){
      if(el.getAttribute('tabindex')!=='0')el.setAttribute('tabindex','0');
      if(el.getAttribute('role')!=='region')el.setAttribute('role','region');
      const label=scrollRegionLabel(el);
      if(el.getAttribute('aria-label')!==label){el.setAttribute('aria-label',label);el.dataset.scrollAutoLabel='1';}
    }else{
      if(el.getAttribute('tabindex')==='0')el.removeAttribute('tabindex');
      if(el.getAttribute('role')==='region')el.removeAttribute('role');
      if(el.dataset.scrollAutoLabel){el.removeAttribute('aria-label');delete el.dataset.scrollAutoLabel;}
    }
  }
}
if(typeof window!=='undefined'){
  let resizeTimer=null;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>hydrateScrollRegions(document),120);},{passive:true});
}
// Analysis panels and feature modules inject tables straight into their host
// containers, so watch the DOM for newly added tables instead of relying on
// every module to call the hydrator. childList only, so attribute writes made
// here never re-trigger the observer.
if(typeof MutationObserver!=='undefined'&&document.body){
  const pendingTables=new Set();let scheduled=false;
  const hydratePending=()=>{scheduled=false;const roots=[...pendingTables];pendingTables.clear();for(const el of roots){if(el.isConnected)hydrateTables(el);}normalizeHeadingLevels();hydrateScrollRegions(document);};
  new MutationObserver(records=>{
    for(const r of records){for(const n of r.addedNodes){
      if(n.nodeType!==1)continue;
      if(n.tagName==='TABLE'||n.querySelector?.('table,h1,h2,h3,h4,h5,h6')){pendingTables.add(n.tagName==='TABLE'?n.parentElement||n:n);if(!scheduled){scheduled=true;requestAnimationFrame(hydratePending);}}
    }}
  }).observe(document.body,{childList:true,subtree:true});
}
function timeLabel(value) {if(!value)return '—';const d=new Date(typeof value==='number' && value<1e12?value*1000:value);return Number.isNaN(d.getTime())?'—':d.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});}
function statusPill(status, note='') {return `<span class="status-pill ${escapeHTML(status)}"${note?` title="${escapeHTML(note)}"`:''}><i></i>${statusLabels[status]||escapeHTML(status)}</span>`;}
// Seconds a finished task took; empty for a task that has not ended or left no stamps.
function jobDurationSeconds(job){
  if(!['completed','failed','cancelled'].includes(job.status))return NaN;
  const seconds=(timeMs(job.finishedAt)-(timeMs(job.startedAt)||timeMs(job.createdAt)))/1000;
  return seconds>=0?Math.round(seconds*10)/10:NaN;
}
function getResidues(result=state.job?.result) {return Array.isArray(result?.residues)?result.residues:[];}
function getPlddt(result=state.job?.result) {if(Array.isArray(result?.plddt)&&result.plddt.length&&result.plddt.some(Number.isFinite))return result.plddt;const rs=getResidues(result);return rs.length&&rs.some(r=>Number.isFinite(r.plddt))?rs.map(r=>r.plddt):[];}
function viewerModels(job=state.job) {const models=job?.result?.rankedModels||[];if(state.modelJobId!==job?.id){state.modelJobId=job?.id;state.modelIndex=0;}return models;}
function viewerModelInfo(job=state.job) {const models=viewerModels(job);const index=Number.isInteger(state.modelIndex)&&state.modelIndex>0&&state.modelIndex<models.length?state.modelIndex:0;const model=index>0?models[index]:null;const url=model?.structureUrl||job?.result?.structureUrl||`/api/jobs/${encodeURIComponent(job?.id)}/structure`;return {models,index,model,url,format:String(model?.structureFormat||job?.result?.structureFormat||job?.result?.format||'pdb').toLowerCase()};}
function renderViewerTabline(job) {
  if(job.status!=='completed')return '<span class="subtle">INTERACTIVE VIEW</span>';
  const {models,index,url}=viewerModelInfo(job);
  const download=`<a class="text-button" href="${escapeHTML(appUrl(url))}" download>${icon('download')} 下载结构</a>`;
  if(models.length<2)return download;
  const options=models.map((model,i)=>{const metrics=[];if(Number.isFinite(model.meanPlddt))metrics.push(`pLDDT ${model.meanPlddt.toFixed(1)}`);if(Number.isFinite(model.rankingScore))metrics.push(`排名分 ${model.rankingScore.toFixed(3)}`);const label=`排名 ${model.rank??i+1} · ${model.name||'sample-'+i}${metrics.length?' · '+metrics.join(' · '):''}`;return `<option value="${i}" ${i===index?'selected':''}>${escapeHTML(label)}</option>`;}).join('');
  return `<select class="color-select model-select" id="model-select" aria-label="切换排名模型">${options}</select><span class="subtle model-scope-note" title="其他排名的曲线与着色按结构文件 B 因子（pLDDT 惯例）导出；PAE 仍对应排名 1 主结果">${index>0?'正在查看其他排名 · 曲线/着色按此采样，PAE 仍为主结果':`${models.length} 个采样模型`}</span>`+download;
}
function switchViewerModel(index) {
  const models=viewerModels();
  if(!Number.isInteger(index)||models.length<2||index<0||index>=models.length||state.modelIndex===index)return;
  state.modelIndex=index;state.modelCurve=null;renderMain();
}
function mean(values) {const v=values.filter(Number.isFinite);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}
function confidenceColor(value) {return value>=90?'#65a5e8':value>=70?'#66d0d8':value>=50?'#e7ce68':'#e59263';}
function summaryMetric(label,value,unit,iconName,note='',accent=false) {return `<div class="summary-card ${accent?'accent':''}"><div class="summary-label">${icon(iconName)}${label}</div><div class="summary-value">${escapeHTML(value)}<small>${escapeHTML(unit)}</small></div>${note?`<span class="summary-note">${escapeHTML(note)}</span>`:''}</div>`;}

function renderMain() {
  window.stopPAEPanel?.();
  if(state.view!=='cluster'&&window.stopClusterRefresh)window.stopClusterRefresh();
  if(state.view!=='storage'&&window.stopStorageRefresh)window.stopStorageRefresh();
  const [title, heading, subtitle]=views[state.view];
  $('#breadcrumb-current').textContent=title;$('#page-title').innerHTML=escapeHTML(heading.slice(0,-1))+'<span class="heading-dot" aria-hidden="true">。</span>';$('#page-subtitle').textContent=subtitle;const pageEyebrow=document.querySelector('.page-heading .eyebrow');if(pageEyebrow)pageEyebrow.hidden=state.view!=='studio';
  document.title=documentTitle(title,state.view==='studio'?state.job?.name:undefined);
  $('#new-job-button').innerHTML=icon('plus')+(['campaigns','cluster'].includes(state.view)?'新建批次':'新建预测');
  document.querySelectorAll('.nav-item').forEach(el=>{const active=el.dataset.view===state.view;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  if (state.viewer) {try{state.viewer.spin(false);state.viewer.clear();}catch{}state.viewer=null;}
  const root=$('#view-container');
  if(state.view==='studio') root.innerHTML=renderStudio();
  if(state.view==='jobs') root.innerHTML=renderJobs();
  if(state.view==='pipeline') root.innerHTML=renderPipeline();
  if(state.view==='sources') root.innerHTML=renderSources();
  if(state.view==='environment') root.innerHTML=renderEnvironment();
  if(state.view==='campaigns'){root.innerHTML=renderCampaigns();window.restoreCampaignForm?.();}
  if(state.view==='databases') root.innerHTML=renderDatabases();
  if(state.view==='cluster') root.innerHTML=window.renderCluster?window.renderCluster():'<div class="panel empty-page">正在载入节点执行界面…</div>';
  if(state.view==='storage') root.innerHTML=window.renderStorage?window.renderStorage():'<div class="panel empty-page">正在载入缓存生命周期界面…</div>';
  hydrateIcons(root);bindViewEvents();
  if(state.view==='studio' && state.job?.status==='completed' && state.job?.result) {loadStructure();drawPAE();}
}

// The help opens at the section of the page being viewed, as a documentation
// site lands on the page of the feature you came from. The other sections stay.
function openHelp(){
  const dialog=$('#help-dialog');if(!dialog)return;
  dialog.querySelectorAll('.help-section').forEach(section=>section.classList.toggle('help-current',section.dataset.helpView===state.view));
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('.help-section.help-current')?.scrollIntoView({block:'start'});
}

function renderStudio() {
  const job=state.job, result=job?.result||{}, confidence=getPlddt(result), avg=result.meanPlddt ?? mean(confidence), residues=getResidues(result);
  const length=result.sequenceLength||residues.length||job?.chains?.reduce((n,c)=>n+(c.sequence?.length||0),0)||0;
  const chains=job?.chains?.length||new Set(residues.map(r=>r.chain)).size||0;
  const complete=state.jobs.filter(j=>j.status==='completed').length;
  // Interface-contact highlighting exists only on the primary model, whose
  // residue indices the backend contact ranges address.
  const ifaceData=viewerModelInfo(job).index===0&&Array.isArray(result.interfaceContacts)&&result.interfaceContacts.length>0;
  const lirData=viewerModelInfo(job).index===0&&Array.isArray(result.interfaceScores)&&result.interfaceScores.some(p=>p&&Array.isArray(p.lirRanges)&&Array.isArray(p.clirRanges));
  // LIVIA Cutoffs parity (dimer.html "PAE cutoff (Å) / Cβ cutoff (Å)" inputs):
  // a client-side recompute at user cutoffs is offered only when the inline PAE
  // matrix aligns 1:1 with the residues - token-axis artifacts never qualify.
  const cutoffsReady=lirData&&Array.isArray(result?.pae)&&result.pae.length===(Array.isArray(result?.residues)?result.residues.length:-1);
  // PAE-colored contact lines (ChimeraX alphafold contacts): drawn between
  // cross-chain residue pairs within 8 A, colored by that pair's PAE. Primary
  // model only - line indices address the top model's residues.
  const linesData=viewerModelInfo(job).index===0&&Array.isArray(result.interfaceLines)&&result.interfaceLines.length>0;
  const summary=`<div class="summary-grid">${summaryMetric('序列长度',length||'—','个残基','chain',`${chains} 条蛋白链`)}${summaryMetric('平均置信度',avg!=null?Number(avg).toFixed(1):'—',avg!=null?'pLDDT':'等待预测指标','target',avg>=90?'高置信度':'',true)}${summaryMetric('工作空间任务',String(state.jobs.length),'项实验','layers',`${complete} 个已完成`)}${summaryMetric('当前运行引擎',job?engineNames[job.engine]||job.engine:'就绪','','cpu',job?.engine==='reference'?'公开结果回放':'')}</div>`;
  if(!job) return summary+`<div class="panel empty-page"><div class="loader"></div><h2>${state.error?'暂时未连接到服务':'正在准备结构工作台'}</h2><p>${escapeHTML(state.error||'首次启动将载入有来源的公开结构，展示完整分析体验。')}</p><button class="button button-primary" data-new-job>新建预测</button></div>`;
  const name=escapeHTML(job.name), source=result.provenance||{};
  const step=taskStepper(job);const detail=`<div class="job-detail-bar"><div><strong>${name}</strong>${statusPill(job.status)}<span class="model-badge" style="margin-left:8px">${escapeHTML(engineNames[job.engine]||job.engine)}</span></div><div class="task-actions">${job.status==='running'||job.status==='queued'?`<button class="text-button" data-cancel="${job.id}">取消任务</button>`:''}${job.status==='failed'||job.status==='cancelled'?`<button class="text-button" data-retry="${job.id}">重新运行</button>`:''}${job.status!=='running'?`<button class="text-button" data-delete="${job.id}">删除任务</button>`:''}<button class="text-button" data-favorite-bar="${job.id}" aria-pressed="${job.favorite?'true':'false'}">${job.favorite?'取消收藏':'收藏任务'}</button>${canRefill(job)?`<button class="text-button" data-prefill="${job.id}" title="把这条任务的序列和参数填进新建预测表单，改完后另存为新任务">以此参数新建</button>`:''}<button class="text-button" data-rename="${job.id}">重命名</button><button class="text-button" id="copy-job-link" title="复制指向当前任务的链接（#job/<任务 ID>），打开后直接定位到该结构">复制链接</button>${step}<button class="text-button" id="export-job">导出任务 ${icon('download')}</button></div></div>`;
  if(job.resultAvailability?.status==='legacy-large-result')return summary+detail+window.renderResultAvailability(job);
  const viewerPanel=`<div class="panel viewer-panel"><div class="panel-heading"><h2>${icon('molecule')}三维结构<span class="structure-name">${name}</span></h2><div class="viewer-tabline">${renderViewerTabline(job)}</div></div><div class="viewer-container ${state.light?'light-viewer':''}" id="viewer-container"><div class="viewer-grid"></div><div id="molecule-viewer" class="viewer-canvas" role="img" aria-label="三维结构视图：${name}，${length} 个残基，${chains} 条链。可在下方残基序列列表中用键盘选择残基。"></div><div class="viewer-loading" id="viewer-loading">${job.status==='completed'?'<div class="loader"></div><span>构建三维视图</span>':`<div class="${job.status==='running'?'loader':''}"></div><span>${escapeHTML(job.error||statusLabels[job.status]||'等待计算结果')}</span>`}</div><div class="viewer-topline"><span class="viewer-badge"><i></i>${job.engine==='reference'?'公开参考结构':job.engine==='import'?'导入结构':'预测结构'}</span><span class="viewer-chip">${length} 个残基 · ${chains} 条链</span></div><div class="viewer-actions"><button class="viewer-action ${state.spinning?'active':''}" id="rotate-view" title="自动旋转" aria-label="自动旋转" aria-pressed="${state.spinning}">${icon('rotate')}</button><button class="viewer-action" id="reset-view" title="重置视角" aria-label="重置视角">${icon('target')}</button><button class="viewer-action" id="light-view" title="切换背景" aria-label="切换背景">${icon('sun')}</button><button class="viewer-action" id="snapshot-view" title="导出图片" aria-label="导出三维图片">${icon('camera')}</button><button class="viewer-action" id="fullscreen-view" title="全屏查看" aria-label="全屏查看">${icon('expand')}</button></div><div class="viewer-overlay-bottom"><svg class="axis" viewBox="0 0 40 40" aria-hidden="true"><path d="M13 27V6M13 27h23M13 27 3 36" stroke-width="1" stroke="#8aa6a7"/><text x="10" y="5" font-size="6" fill="#a2c4b1">Y</text><text x="35" y="25" font-size="6" fill="#adc391">X</text><text x="1" y="39" font-size="6" fill="#7fa1b9">Z</text></svg><span class="viewer-instructions">拖动旋转 · 滚轮缩放 · 点击残基</span></div></div><div class="viewer-toolbar"><div class="segmented" role="group" aria-label="分子显示方式"><button data-style="cartoon" class="${state.style==='cartoon'?'active':''}" aria-pressed="${state.style==='cartoon'}">Cartoon</button><button data-style="stick" class="${state.style==='stick'?'active':''}" aria-pressed="${state.style==='stick'}">Ball & stick</button><button data-style="surface" class="${state.style==='surface'?'active':''}" aria-pressed="${state.style==='surface'}">Surface</button></div><select class="color-select" id="color-mode" aria-label="结构着色"><option value="confidence" ${state.color==='confidence'?'selected':''}>${confidence.length?'按 pLDDT 着色':'按链着色'}</option><option value="spectrum" ${state.color==='spectrum'?'selected':''}>N → C 光谱</option><option value="chain" ${state.color==='chain'||(state.color==='interface'&&!ifaceData)||(state.color==='lir'&&!lirData)?'selected':''}>按链着色</option>${ifaceData?`<option value="interface" ${state.color==='interface'?'selected':''} title="界面着色（LIVIA Gray non-LIR 惯例）：非界面残基灰化、界面残基保持链色，界面即视觉焦点；ChimeraX interfaces 亦以浅灰剪影呈现非接触部分。仅依据后端已计算的高置信接触区间，前端不自行推距离；仅主模型可用，其余情况按链着色">界面着色</option>`:''}${lirData?`<option value="lir" ${state.color==='lir'?'selected':''} title="LIR/cLIR 着色（LIVIA gradient 惯例）：LIR 残基=链色浅色调、cLIR 接触残基=链色深色调、其余非 LIR 残基灰化——一图读出「可信界面在哪、其中真正接触在哪」（AFM-LIS/LIVIA，Kim &amp; Perrimon 2026；cLIS 接触以 Cα≤8 Å 代 Cβ 口径）。仅依据主模型 interfaceScores 的后端区间，前端不自行推距离；其余情况按链着色">LIR/cLIR 着色</option>`:''}</select><button class="text-button lowconf-toggle" id="lowconf-toggle" title="低置信区域显示（AF DB FAQ / PDBe-KB / PyMOL 惯例）：pLDDT<50 常为无结构带状、不应解读；PDBe-KB 查看器默认 <70 低不透明度；PyMOL 惯例隐藏 b<50。仅 Cartoon / Ball & stick 生效">低置信显示：${state.lowConf===1?'淡化 <70':state.lowConf===2?'隐藏 <50':'关'}</button>${ifaceData?`<button class="text-button" id="iface-toggle" title="界面接触残基高亮（PyMOL show sticks, byres … within N of 惯例：界面残基以强调色棍状显示）：高亮后端已计算的 PAE&lt;10 Å 且 Cα&lt;15 Å 高置信接触参与残基，前端不另行猜测距离。仅主模型、Cartoon / Ball & stick 生效">界面残基：${state.iface?'高亮':'关'}</button>`:''}${linesData?`<button class="text-button" id="contactlines-toggle" title="界面接触线（ChimeraX alphafold contacts 惯例：跨链 Cα&lt;8 Å 残基对之间画线，按该对较低方向 PAE 着色，0/5/10/15/20 Å 五档蓝→黄）：距离不过滤 PAE，PAE 着色传达置信；PAE 缺失的对不上色、不画；上限 2048 对。仅主模型、Cartoon / Ball & stick 生效">接触线：${state.contactLines?'显示':'关'}</button>`:''}${lirData?`<span class="lir-display-params" id="lir-display-params" style="display:inline-flex;gap:6px;align-items:center;font-size:12px;color:#7a8a7f" title="LIR 显示精修（LIVIA display options）：补隙 ≤N 桥接 LIR 段间 ≤N 个非 LIR 残基的断口（连续显示）；最短段 ≥N 剔除长度不足的孤立 LIR 碎片、段内 cLIR 一并剔除。仅影响 3D LIR/cLIR 着色与序列条双色条，分数与 CSV 区间保持原始口径"><label>补隙 ≤<input type="number" id="lir-fill-gaps" min="0" max="50" step="1" value="${clampLirParam(state.lirFillGaps,0,50,10)}" style="width:3.2em"></label><label>最短段 ≥<input type="number" id="lir-min-seg" min="1" max="50" step="1" value="${clampLirParam(state.lirMinSeg,1,50,3)}" style="width:3.2em"></label><button class="text-button" id="lir-apply">应用</button>${cutoffsReady?`<label title="PAE 截断（LIVIA Cutoffs 惯例，默认 12 Å）：小于该值的跨链 PAE 格计入 LIS 族与 LIR">截断 PAE &lt;<input type="number" id="lir-pae-cutoff" min="1" max="30" step="0.5" value="${state.lirCutoffPae}" style="width:3.2em"> Å</label><label title="接触距离（默认 Cα≤8 Å，LIVIA 原文 Cβ≤8 Å）：cLIS/cLIR 仅计入 Cα 距离不大于该值的格">接触 Cα ≤<input type="number" id="lir-contact-cutoff" min="1" max="20" step="0.5" value="${state.lirCutoffContact}" style="width:3.2em"> Å</label><button class="text-button" id="${state.lirCutoffActive?'lir-cutoff-reset':'lir-cutoff-apply'}" title="截断口径复算（LIVIA Cutoffs 惯例）：按内联 PAE 矩阵 + 结构 Cα 在前端以与后端相同公式复算 LIS 族指标与 LIR/cLIR 显示集（有向格置信 1−v/截断、双向均值、接触格限距）；仅影响 3D 着色/序列条/脚本导出与重算读数，存储分数与 CSV 保持 12/8 原始口径；需结构 Cα 与残基一一对齐，失败则保持默认口径">${state.lirCutoffActive?`恢复默认口径`:'按口径重算'}</button>`:''}<button class="text-button" id="lir-cxc" title="导出 ChimeraX 可视化脚本（LIVIA .cxc 惯例）：非 LIR 残基灰 #B0B0B0、LIR 链色浅色调、cLIR 链色深色调，与三维 LIR/cLIR 着色同色；残基号为 1 起结构序号；结构与脚本放同目录或改 open 行；补隙/最短段参数同样生效">.cxc ↧</button><button class="text-button" id="lir-pml" title="导出 PyMOL 可视化脚本（LIVIA .pml 惯例）：set_color 浮点色 + chain/resi 选区，非 LIR 全灰、LIR 浅色、cLIR 深色；残基号为 1 起结构序号；结构与脚本放同目录或改 load 行；补隙/最短段参数同样生效">.pml ↧</button><select id="lir-export-mode" aria-label="脚本导出范围" title="导出范围（LIVIA full/partial 变体）：全结构=脚本指向完整结构文件并显示全部 cartoon；仅 LIR=脚本指向裁剪结构（-lir 文件名）、只显示 LIR 段，需同时下载裁剪结构文件；补隙/最短段参数同样生效"><option value="full" ${state.lirExportMode!=='partial'?'selected':''}>全结构</option><option value="partial" ${state.lirExportMode==='partial'?'selected':''}>仅 LIR</option></select>${state.lirExportMode==='partial'?`<button class="text-button" id="lir-struct" title="下载裁剪结构（LIVIA partial 变体）：仅保留各链精修后 LIR 残基（cLIR 为其子集），无 LIR 的链整链不保留；残基号保持原序号，PDB/CIF 按当前结构格式">裁剪结构 ↧</button>`:''}</span>`:''}</div><div class="viewer-legend">${confidence.length?`<div class="legend-stops"><span><i style="background:#65a5e8"></i>≥90</span><span><i style="background:#66d0d8"></i>70–90</span><span><i style="background:#e7ce68"></i>50–70</span><span><i style="background:#e59263"></i>&lt;50</span><span>pLDDT</span><span title="缺失置信度或无法精确对应残基"><i style="background:#8e9ca6"></i>未匹配</span></div>`:'<span>颜色表示链或序列位置</span>'}<span class="viewer-origin">${safeSourceLink(source)}</span></div></div>`;
  const failure=job.status==='failed'?`<div class="error-banner job-failure" role="alert"><strong>任务失败：</strong><span title="${escapeHTML(job.error||'')}">${escapeHTML(job.error?jobFailureText(job):'引擎未返回错误详情，可重新运行或查看任务日志')}</span></div>`:'';
  return summary+detail+failure+(result.warnings?.length?`<div class="error-banner">${result.warnings.map(escapeHTML).join('<br>')}</div>`:'')+`<div class="workspace-grid"><div class="left-column">${viewerPanel}${renderSequence(job,result)}${renderSampleAgreementCard(job)}</div><aside class="right-column">${renderConfidence(result)}${renderChainConfidence(job,result)}${renderDockqCard(job,result)}${renderPAE(result)}${renderDomainsCard(job)}<div class="provenance-card"><div class="provenance-label">${icon('shield')}来源与可复现性</div><p>${escapeHTML(source.mode==='reference'?'已发布的公开结构及分析数据，用于体验工作流。提交新的真实预测需配置对应引擎。':source.mode==='import'?'已导入的结构文件。结构本身不会自动产生模型置信度。':'输入序列、参数、执行日志与结果随任务保存在本地。')}<br>${escapeHTML(source.sourceLabel||source.model||engineNames[job.engine]||'')}</p></div></aside><div class="job-flow">${renderStageProgress(job)}${renderResultArtifacts(job)}</div><div class="analysis-block"><div class="analysis-head"><h2>分析</h2><button type="button" class="text-button" id="analysis-run-all">运行全部分析</button></div><div class="analysis-grid" id="analysis-grid">${renderInterfaceOverviewCard(job)}${renderInterfaceBondsCard(job)}${renderInterfaceAreaCard(job)}${renderClashCard(job)}${renderChainShapeCard(job)}${renderChainFitCard(job)}${renderLigandsCard(job)}${renderHelixCard(job)}${renderSasaCard(job)}${renderContactCard(job)}${renderCavityCard(job)}${renderRamaCard(job)}${renderSsbondCard(job)}</div></div><div class="lower-grid">${renderJobsTable(state.jobs.slice(0,4),'最近任务',true)}</div>`;
}

function safeSourceLink(provenance) {const url=provenance.sourceUrl;return typeof url==='string'&&/^https?:\/\//.test(url)?`<a href="${escapeHTML(url)}" target="_blank" rel="noreferrer">${escapeHTML(provenance.sourceLabel||'原始来源')} ↗</a>`:escapeHTML(provenance.sourceLabel||'本地结果');}
const SCORE_MATRIX_METRICS=[
 {key:'ilis',label:'iLIS',get:p=>Number.isFinite(p.ilis)?p.ilis:null,tip:'iLIS=√(LIS×cLIS)（AFM-LIS/LIVIA，Kim & Perrimon 2026）'},
 {key:'lis',label:'LIS',get:p=>Number.isFinite(p.lis)?p.lis:null,tip:'LIS=PAE&lt;12 Å 格 conf=1−PAE/12 均值（双向平均）'},
 {key:'clis',label:'cLIS',get:p=>Number.isFinite(p.clis)?p.clis:null,tip:'cLIS=LIS 再限 Cα≤8 Å 接触格'},
 {key:'ipsae',label:'ipSAE',get:p=>Number.isFinite(p.ipsae)?p.ipsae:null,tip:'ipSAE=PAE&lt;10 Å 残基对 TM 式均值、两方向最大（Dunbrack 2025）'},
 {key:'actifptm',label:'actifpTM',get:p=>Number.isFinite(p.actifptm)?p.actifptm:null,tip:'actifpTM=仅计接触残基的 TM 变换（Varga et al. 2025）'},
 {key:'lipdockq',label:'LIpDockQ',get:p=>Number.isFinite(p.lipdockq)?p.lipdockq:null,tip:'LIpDockQ=pDockQ 公式仅计 cLIR 对（LIVIA 口径）'},
 {key:'lipdockq2',label:'LIpDockQ2',get:p=>Number.isFinite(p.lipdockq2)?p.lipdockq2:null,tip:'LIpDockQ2=pDockQ2 公式仅计 cLIR 对（LIVIA 口径）'},
 {key:'ilia',label:'iLIA',get:p=>Number.isFinite(p.ilia)?p.ilia:null,tip:'iLIA=√(LIA×cLIA)：LIA=双向 PAE≤12 Å 格计数和、cLIA 再限接触格（LIVIA 口径，界面面积量纲非 0-1 分数）',relative:true},
 {key:'ilisa',label:'iLISA',get:p=>Number.isFinite(p.ilisa)?p.ilisa:null,tip:'iLISA=iLIS×iLIA：置信按界面面积加权（LIVIA 口径，非亲和度量纲）',relative:true},
 {key:'pdockq',label:'pDockQ',get:p=>Number.isFinite(p.pdockq)?p.pdockq:null,tip:'pDockQ=界面残基 ⟨pLDDT⟩×log₁₀接触数 sigmoid（Bryant et al. 2022，纯几何界面、无 PAE）'},
 {key:'pdockq2',label:'pDockQ2',get:p=>Number.isFinite(p.pdockq2)?p.pdockq2:null,tip:'pDockQ2=逐方向接触格 pLDDT×PAE 衰减 sigmoid、两方向最大（Zhu et al. 2023，Cα 界面）'},
 {key:'lir',label:'LIR',get:p=>Array.isArray(p.lir)&&p.lir.every(Number.isFinite)?p.lir[0]+p.lir[1]:null,tip:'LIR 残基计数（两链合计；LIVIA 表 LIR(A/B) 合并口径）',relative:true},
 {key:'clir',label:'cLIR',get:p=>Array.isArray(p.clir)&&p.clir.every(Number.isFinite)?p.clir[0]+p.clir[1]:null,tip:'cLIR 接触残基计数（两链合计；Cα≤8 Å 接触且 PAE≤12 Å）',relative:true}];
function scoreMatrixGridHtml(job,result){
  // LIVIA universal Score Matrix convention: lower-left/upper-right triangles carry
  // independently selectable metrics (Oranges/Greens by value); the diagonal reuses the
  // per-chain intra-chain LIS series. LIVIA's default upper triangle is iLISA (interface
  // area composite) which this tool does not compute - ipSAE stands in and is labeled.
  const all=job?.chains||[],chains=all.slice(0,8),trunc=all.length>8;
  const defs=SCORE_MATRIX_METRICS,ll=defs.find(d=>d.key===state.scoreMatrixLL)||defs[0],ur=defs.find(d=>d.key===state.scoreMatrixUR)||defs[3];
  const iscores=Array.isArray(result?.interfaceScores)?result.interfaceScores.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.lis)&&Number.isFinite(p.clis)&&Number.isFinite(p.ilis)):[];
  const ipsae=Array.isArray(result?.ipSae)?result.ipSae.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.value)):[];
  const pair=(a,b)=>{const e=iscores.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));if(!e)return null;const s=ipsae.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));return {...e,ipsae:s?s.value:null};};
  const intra=intraChainLisSeries(result);
  const intraMean=chain=>{const s=intra?.series.find(x=>x.chain===chain);return s&&Number.isFinite(s.mean)?s.mean:null;};
  const id=(c,i)=>c.id||String.fromCharCode(65+i);
  const grid=chains.map((ci,i)=>chains.map((cj,j)=>{
    if(i===j)return {v:intraMean(id(chains[i],i)),def:null};
    const e=pair(id(chains[i],i),id(chains[j],j)),def=i>j?ll:ur;
    return {v:e?def.get(e):null,def};}));
  const vmax={};for(const row of grid)for(const c of row)if(c.def&&c.v!=null)vmax[c.def.key]=Math.max(vmax[c.def.key]||0,c.v);
  const cell=(i,j)=>{const a=id(chains[i],i),b=id(chains[j],j),c=grid[i][j],v=c.v;
    if(i===j){return `<div class="score-cell" data-cell="${i}-${j}" style="${v!=null?`background:rgba(122,150,170,${(0.12+0.7*Math.max(0,Math.min(1,v))).toFixed(2)})`:''}${v==null?';color:#8e9ca6':''}" title="链内 LIS · 链 ${escapeHTML(a)}：同链双向 PAE 均值 ≤12 Å 计 1−PAE/12，除以链长−1${v==null?'；无内联对齐 PAE 矩阵，不猜测':''}">${v!=null?v.toFixed(2):'—'}</div>`;}
    const def=c.def,tint=i>j?'226,135,67':'96,168,122';
    const alpha=v==null?null:(def.relative?(vmax[def.key]>0?0.12+0.7*v/vmax[def.key]:0):0.12+0.7*Math.max(0,Math.min(1,v)));
    return `<div class="score-cell" data-cell="${i}-${j}" style="${alpha!=null?`background:rgba(${tint},${alpha.toFixed(2)})`:''}${v==null?';color:#8e9ca6':''}" title="链 ${escapeHTML(a)}×${escapeHTML(b)} · ${def.label}（${i>j?'下':'上'}三角）：${v!=null?`${def.tip} · 值 ${def.relative?v.toFixed(1):v.toFixed(2)}`:'该链对无此分数，不猜测'}">${v!=null?(def.relative?v.toFixed(1):v.toFixed(2)):'—'}</div>`;};
  return `<div id="score-matrix-body">${`<div id="score-matrix-grid" style="display:grid;grid-template-columns:1.5em repeat(${chains.length},minmax(2.9em,1fr));gap:2px;font-size:11.5px;text-align:center"><div></div>${chains.map((c,i)=>`<div class="score-head" style="font-weight:600;color:#5f7a6e">${escapeHTML(id(c,i))}</div>`).join('')}${chains.map((c,i)=>`<div class="score-head" style="font-weight:600;color:#5f7a6e">${escapeHTML(id(c,i))}</div>${chains.map((_,j)=>cell(i,j)).join('')}`).join('')}</div>`}<div class="score-matrix-legend" style="margin-top:5px;font-size:11px;color:#7a8a7f">下三角 ${ll.label}（橙） · 上三角 ${ur.label}（绿） · 对角线 链内 LIS · 值越大越可信，缺失为 — 不猜测${(ll.relative||ur.relative)?' · 计数/面积量纲（iLIA/iLISA/LIR/cLIR）按矩阵内相对值着色':''}${trunc?` · 共 ${all.length} 链仅显示前 8`:''}</div></div>`;
}
function renderScoreMatrix(job,result){
  const defs=SCORE_MATRIX_METRICS;
  const opts=side=>defs.map(d=>`<option value="${d.key}" ${state['scoreMatrix'+side]===d.key?'selected':''}>${d.label}</option>`).join('');
  return `<div class="score-matrix" id="score-matrix" title="链对分数矩阵（LIVIA universal Score Matrix 惯例）：下/上三角独立选分数、橙/绿随值着色，对角线为逐链链内 LIS（#42 口径）；默认下三角 iLIS、上三角 iLISA（LIVIA 默认口径，iLISA=iLIS×iLIA 由后端按双向 PAE≤12 Å 格计数计算；面积量纲选项按矩阵内相对值着色）">${scoreMatrixGridHtml(job,result)}<div style="margin-top:6px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:12px"><label>下三角 <select id="score-matrix-ll" aria-label="下三角分数">${opts('LL')}</select></label><label>上三角 <select id="score-matrix-ur" aria-label="上三角分数">${opts('UR')}</select></label></div></div>`;
}
function renderChainConfidence(job,result) {
  // AF3 Server convention (EBI interpreting-results guide / AF3 output.md):
  // multichain predictions carry per-chain pTM and per-chain average interface
  // ipTM (chain_iptm). Averages can mask asymmetric interfaces, so the note
  // points at the PAE view instead of over-trusting the mean. Interface chips
  // add ⟨PAE⟩_int per chain pair (Zhu et al. 2023): the mean over inter-chain
  // residue pairs with both directed PAE blocks averaged.
  const chains=job?.chains||[], ptm=result?.chainPtm, iptm=result?.chainIptm;
  const iface=Array.isArray(result?.interfacePae)?result.interfacePae.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.mean)):[];
  const ipsae=Array.isArray(result?.ipSae)?result.ipSae.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.value)):[];
  const ipsaeOf=(a,b)=>ipsae.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
  const ipsaeBand=v=>v>=0.8?'high':v>=0.7?'mid':v>=0.6?'low':'poor';
  // iLIS (AFM-LIS / LIVIA, Kim & Perrimon 2026): local interface confidence
  // over confident cells only, contact-filtered; FPR-banded like LIVIA.
  const iscores=Array.isArray(result?.interfaceScores)?result.interfaceScores.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.lis)&&Number.isFinite(p.clis)&&Number.isFinite(p.ilis)):[];
  const ilisOf=(a,b)=>iscores.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
  const ilisBand=v=>v>=0.551?'high':v>=0.339?'mid':v>=0.223?'low':'poor';
  const pdockqBand=v=>v>=0.5?'high':v>=0.23?'mid':'low';
  const pdockq2Band=v=>v>=0.8?'high':v>=0.49?'mid':v>=0.23?'low':'poor';
  const contacts=Array.isArray(result?.interfaceContacts)?result.interfaceContacts.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.pairs)&&Array.isArray(p.resA)&&Array.isArray(p.resB)):[];
  const hasTable=chains.length>=2&&(Array.isArray(ptm)||Array.isArray(iptm));
  if(!hasTable&&!iface.length&&!contacts.length&&!iscores.length)return '';
  const matrix=chains.length>=2&&iscores.length?`<div style="margin-top:10px">${renderScoreMatrix(job,result)}</div>`:'';
  const rows=hasTable?chains.map((c,i)=>{const p=ptm?.[i],t=iptm?.[i],band=typeof campaignScoreBand==='function'?campaignScoreBand(t):null;
    return `<tr><td class="mono">${escapeHTML(c.id||String.fromCharCode(65+i))}</td><td>${Number.isFinite(p)?p.toFixed(2):'—'}</td><td>${band?`<span class="campaign-score-band ${band}">ipTM ${t.toFixed(2)}</span>`:Number.isFinite(t)?t.toFixed(2):'—'}</td></tr>`;}).join(''):'';
  const table=hasTable?`<div class="table-scroll"><table><thead><tr><th>链</th><th>pTM</th><th>平均界面 ipTM</th></tr></thead><tbody>${rows}</tbody></table></div>`:'';
  const fmtRanges=r=>Array.isArray(r)?r.filter(x=>Array.isArray(x)&&x.length===2&&Number.isInteger(x[0])&&Number.isInteger(x[1])).map(x=>x[0]===x[1]?`${x[0]+1}`:`${x[0]+1}–${x[1]+1}`).join(', '):'';
  const chips=iface.length?`<div class="pae-interface-chips">${iface.map(pair=>{const score=ipsaeOf(pair.a,pair.b),lscore=ilisOf(pair.a,pair.b);
    const tip=['⟨PAE⟩_int：链对间残基对的 PAE 双向块均值（Zhu et al. 2023 口径）；PAE 非对称，均值已抹平方向差异，具体方向以 PAE 矩阵为准',
      score?'；ipSAE：仅统计 PAE&lt;10 Å 残基对的 TM 式得分、取两方向最大（Dunbrack 2025 口径，AlphaFold DB 采用）；解读分带 ≥0.8 很高 / ≥0.7 较可信 / ≥0.6 谨慎 / &lt;0.6 不可靠（AFDB）':'',
      lscore?'；iLIS：conf=1−PAE/12 仅对 PAE&lt;12 Å 格取均值、双向平均，cLIS 再限 Cα≤8 Å 接触格，iLIS=√(LIS×cLIS)（AFM-LIS/LIVIA 口径，Kim &amp; Perrimon 2026；无接触即 0）；分带 ≥0.551/0.339/0.223 = 1%/5%/10% FPR（Y2H 基准）':'',
      lscore&&Array.isArray(lscore.lir)&&Array.isArray(lscore.lirRanges)?`；LIR/cLIR 残基：LIR=对侧链存在 PAE&lt;12 Å 格的残基，cLIR=其中再限 Cα≤8 Å 接触格（原文 Cβ≤8 Å，本工具单 Cα 存储、以 Cα 口径代替并如实标注；AFM-LIS/LIVIA 口径，Kim &amp; Perrimon 2026）；LIR ${escapeHTML(pair.a)} ${escapeHTML(fmtRanges(lscore.lirRanges[0])||'—')} · ${escapeHTML(pair.b)} ${escapeHTML(fmtRanges(lscore.lirRanges[1])||'—')}；cLIR ${escapeHTML(pair.a)} ${escapeHTML(fmtRanges(lscore.clirRanges&&lscore.clirRanges[0])||'—')} · ${escapeHTML(pair.b)} ${escapeHTML(fmtRanges(lscore.clirRanges&&lscore.clirRanges[1])||'—')}；残基号为 1 起结构序号${lscore.lirTruncated?'；区间超上限诚实截断':''}`:'',
      lscore&&Array.isArray(lscore.lipLddt)?`；LIpLDDT/cLIpLDDT：LIR/cLIR 残基的逐链平均 pLDDT（LIVIA CSV 口径）；按 AF DB 四带解读（≥90 / ≥70 / ≥50）；pLDDT 缺失则该集不猜均值（键缺席）`:'',
      lscore&&Number.isFinite(lscore.pdockq)?'；pDockQ：界面残基（Cα≤8 Å 接触参与、两链并集）⟨pLDDT⟩×log₁₀接触数过拟合 DockQ 的 sigmoid（Bryant et al. 2022）；Zhu et al. 2023 指出其在 AFM 多聚体上偏高——分带参考，非 DockQ 标定':'',
      lscore&&Number.isFinite(lscore.pdockq2)?'；pDockQ2：逐方向 ⟨接触格 pLDDT⟩×⟨1/(1+(PAE/10)²)⟩ 过 sigmoid、取两方向最大（Zhu et al. 2023）；接触距以 Cα 代 Cβ（其参考实现 pdockq2.py 同用 Cα）；DockQ 分级 ≥0.8 高 / ≥0.49 中 / ≥0.23 可接受':'',
      lscore&&(Number.isFinite(lscore.lipdockq)||Number.isFinite(lscore.lipdockq2))?'；LIpDockQ/LIpDockQ2：pDockQ/pDockQ2 公式仅计 cLIR 对——Cα≤8 Å 接触且 PAE&lt;12 Å 任一方向置信的格（LIVIA 口径，Kim &amp; Perrimon 2026），PAE 不支持的接触不再计入；N=cLIR 对数（每格一次），LIpDockQ 的 cLIpLDDT 按各链 cLIR 数加权；LIpDockQ2 取两方向均值；无 PAE 支持接触=0.0，缺 pLDDT 或无结构数据则键缺席':'',
      lscore&&Number.isFinite(lscore.actifptm)?'；actifpTM：actual interface pTM——仅计参与接触的残基（Varga et al. 2025, Bioinformatics 41(3):btaf107），此处按 LIVIA 近似实现：TM 变换 1/(1+PAE²/d0²)、d0 取全复合物长的 TM-score 公式，接触格计权、界面残基行均值取最大、两方向取最大（ipTM 同式）；0–1 TM 尺度、随 ipTM 量级解读；接触格无 PAE 则键缺席':''].join('');
    const spans=[`${escapeHTML(pair.a)}↔${escapeHTML(pair.b)} 界面 PAE ${pair.mean.toFixed(1)} Å`,
      score?` · <span class="ipsae-band ipsae-${ipsaeBand(score.value)}">ipSAE ${score.value.toFixed(2)}</span>`:'',
      lscore?` · <span class="ipsae-band ipsae-${ilisBand(lscore.ilis)}">iLIS ${lscore.ilis.toFixed(2)}</span>`:'',
      lscore&&Number.isFinite(lscore.pdockq)?` · <span class="ipsae-band ipsae-${pdockqBand(lscore.pdockq)}">pDockQ ${lscore.pdockq.toFixed(2)}</span>`:'',
      lscore&&Number.isFinite(lscore.pdockq2)?` · <span class="ipsae-band ipsae-${pdockq2Band(lscore.pdockq2)}">pDockQ2 ${lscore.pdockq2.toFixed(2)}</span>`:'',
      lscore&&Array.isArray(lscore.lir)&&lscore.lir.length===2&&Array.isArray(lscore.clir)&&lscore.clir.length===2?` · LIR ${lscore.lir[0]}+${lscore.lir[1]} · cLIR ${lscore.clir[0]}+${lscore.clir[1]}`:'',
      state.lirCutoffActive&&state.lirCutoffJobId===(job?.id||null)&&Array.isArray(state.lirCutoffRows)?(()=>{const r=state.lirCutoffRows.find(x=>x&&x.a===pair.a&&x.b===pair.b);
        return r&&Array.isArray(r.lir)?` · 重算（PAE&lt;${state.lirCutoffPae} Å/Cα≤${state.lirCutoffContact} Å）：LIS ${r.lis.toFixed(2)} · cLIS ${r.clis.toFixed(2)} · iLIS ${r.ilis.toFixed(2)} · LIA ${r.lia}/cLIA ${r.clia} · LIR ${r.lir[0]}+${r.lir[1]}（其余为 12/8 存储口径）`:'';})():'',
      lscore&&Array.isArray(lscore.lipLddt)&&lscore.lipLddt.length===2&&Number.isFinite(lscore.lipLddt[0])&&Number.isFinite(lscore.lipLddt[1])?` · LIpLDDT ${lscore.lipLddt[0].toFixed(1)}+${lscore.lipLddt[1].toFixed(1)}`:'',
      lscore&&Array.isArray(lscore.clipLddt)&&lscore.clipLddt.length===2&&Number.isFinite(lscore.clipLddt[0])&&Number.isFinite(lscore.clipLddt[1])?` · cLIpLDDT ${lscore.clipLddt[0].toFixed(1)}+${lscore.clipLddt[1].toFixed(1)}`:'',
      lscore&&Number.isFinite(lscore.lipdockq)?` · <span class="ipsae-band ipsae-${pdockqBand(lscore.lipdockq)}">LIpDockQ ${lscore.lipdockq.toFixed(2)}</span>`:'',
      lscore&&Number.isFinite(lscore.lipdockq2)?` · <span class="ipsae-band ipsae-${pdockq2Band(lscore.lipdockq2)}">LIpDockQ2 ${lscore.lipdockq2.toFixed(2)}</span>`:'',
      lscore&&Number.isFinite(lscore.actifptm)?` · actifpTM ${lscore.actifptm.toFixed(2)}`:''].join('');
    return `<span class="pae-interface-chip" title="${tip}">${spans}</span>`;}).join('')}${iscores.length?`<button type="button" class="text-button" id="export-interface-csv" title="导出全部链对的界面指标 CSV（LIVIA CSV 交付物口径、按本工具字段适配：ipSAE/actifpTM/LIS 族/LIR/cLIR 计数与区间/LIpLDDT/LIpDockQ 族/pDockQ 族）；缺失数据留空不猜测">导出界面指标 CSV ${icon('download')}</button>`:''}</div>`:'';
  const contactList=contacts.length?`<div class="pae-interface-contacts">${contacts.map(p=>`<div class="pae-contact-row" title="高置信界面接触对：PAE&lt;10 Å 且 Cα&lt;15 Å（两方向取较低 PAE，AFDB ipSAE 对口径）；残基号为 1 起的结构序号（ChimeraX alphafold interfaces 亦按参与残基汇报）">${escapeHTML(p.a)}↔${escapeHTML(p.b)}：高置信接触 ${p.pairs} 对 · ${escapeHTML(p.a)} 残基 ${escapeHTML(fmtRanges(p.resA))} · ${escapeHTML(p.b)} 残基 ${escapeHTML(fmtRanges(p.resB))}<button type="button" class="iface-focus-btn" data-a="${escapeHTML(p.a)}" data-b="${escapeHTML(p.b)}" title="聚焦相机至该链对界面残基（Mol*「选中即聚焦」/ ChimeraX view spec 惯例：平移+缩放+裁剪面包裹界面残基包围盒）；再次点击复位全貌。仅主模型可用">聚焦界面</button></div>`).join('')}</div>`:'';
  // Inter-chain 2D contact map (COcaDA convention: one axis per chain, one
  // dot per contacting residue pair; the contact-map form is standard in
  // ConPlot/Bioinformatics, and LIVIA's linear contact map connects the
  // same cLIR pairs). Reuses the backend interfaceLines artifact (Cα≤8 Å
  // pairs, lower-direction PAE) and the 3D contact-line five-band palette
  // so both views read identically; sequence position on each axis shows
  // which segment faces which. PAE missing → dot not drawn (same honesty
  // rule as the 3D lines).
  const lineColor=pae=>pae<=5?'#2b6cb0':pae<=10?'#4fa8d8':pae<=15?'#a8c95a':pae<=20?'#e0c341':'#e89a3c';
  const lines=Array.isArray(result?.interfaceLines)?result.interfaceLines.filter(l=>l&&Number.isInteger(l.i)&&Number.isInteger(l.j)&&Number.isFinite(Number(l.pae))):[];
  const resAll=Array.isArray(result?.residues)?result.residues:null;
  const mapGroups=new Map();
  if(resAll)for(const line of lines){
    const first=resAll[line.i],second=resAll[line.j];
    if(!first||!second||!first.chain||!second.chain||first.chain===second.chain)continue;
    const key=first.chain<second.chain?`${first.chain}|${second.chain}`:`${second.chain}|${first.chain}`;
    if(!mapGroups.has(key))mapGroups.set(key,[]);
    mapGroups.get(key).push(line);
  }
  const mapPalette=['#9edac6','#b7cb85','#8cbbde','#e9bf95','#bdabdb'];
  const chainColorOf=chain=>mapPalette[Math.max(0,chains.findIndex(c=>c.id===chain))%mapPalette.length];
  // #32: pLDDT confidence tracks flanking the 2D contact maps (ConPlot
  // Bioinformatics 2021 track convention; SeqVisToolkit stacks 1D tracks
  // onto the 2D map; LIVIA renders a pLDDT track beside its contact views;
  // easyFold links 1D confidence to the 2D map). AF DB four-band palette
  // (same confidenceColor as the 3D viewer); consecutive same-band residues
  // merge into one run; a side with no finite pLDDT draws no track.
  const plddtAll=getPlddt(result);
  const tracksOk=Array.isArray(resAll)&&resAll.length>0&&plddtAll.length===resAll.length&&plddtAll.some(Number.isFinite);
  const trackRuns=vals=>{const runs=[];vals.forEach((v,k)=>{if(!Number.isFinite(v))return;const fill=confidenceColor(v);const last=runs[runs.length-1];if(last&&last.fill===fill&&last.start+last.n===k)last.n+=1;else runs.push({fill,start:k,n:1});});return runs;};
  const resIndex=Array.isArray(resAll)?new Map(resAll.map((r,k)=>[r,k])):null;
  let trackDrawn=false;
  const contactMaps=[...mapGroups].map(([key,group])=>{
    const [a,b]=key.split('|');
    const axisA=resAll.filter(r=>r?.chain===a),axisB=resAll.filter(r=>r?.chain===b);
    if(!axisA.length||!axisB.length)return '';
    const px=n=>38+(n+0.5)/axisA.length*124,py=n=>138-(n+0.5)/axisB.length*124;
    const dots=group.map(line=>{
      const first=resAll[line.i],second=resAll[line.j];
      const aRes=first.chain===a?first:second,bRes=first.chain===a?second:first;
      const ia=axisA.indexOf(aRes),ib=axisB.indexOf(bRes);
      if(ia<0||ib<0)return '';
      return `<circle cx="${px(ia).toFixed(1)}" cy="${py(ib).toFixed(1)}" r="3" fill="${lineColor(Number(line.pae))}"><title>${escapeHTML(`${a}:${aRes.residueNumber??''} ${aRes.aa||'X'} ↔ ${b}:${bRes.residueNumber??''} ${bRes.aa||'X'} · Cα≤8 Å · PAE ${Number(line.pae)} Å`)}</title></circle>`;
    }).join('');
    const aVals=tracksOk&&resIndex?axisA.map(r=>plddtAll[resIndex.get(r)]):[];
    const bVals=tracksOk&&resIndex?axisB.map(r=>plddtAll[resIndex.get(r)]):[];
    const topTrack=aVals.some(Number.isFinite)?`<g class="plddt-track plddt-track-top"><title>pLDDT 轨道（ConPlot track 惯例、AF DB 四带）：与横轴链残基一一对齐，接触点上方读该残基置信度；缺失 pLDDT 的残基段留空</title>${trackRuns(aVals).map(r=>`<rect x="${(38+r.start/axisA.length*124).toFixed(1)}" y="5" width="${(r.n/axisA.length*124).toFixed(1)}" height="6" fill="${r.fill}"/>`).join('')}</g>`:'';
    const leftTrack=bVals.some(Number.isFinite)?`<g class="plddt-track plddt-track-left"><title>pLDDT 轨道（同横轴，纵轴链）：自上而下与纵轴残基对齐；缺失 pLDDT 的残基段留空</title>${trackRuns(bVals).map(r=>`<rect x="29" y="${(138-(r.start+r.n)/axisB.length*124).toFixed(1)}" width="6" height="${(r.n/axisB.length*124).toFixed(1)}" fill="${r.fill}"/>`).join('')}</g>`:'';
    if(topTrack||leftTrack)trackDrawn=true;
    return `<div class="contact-map" data-pair="${escapeHTML(`${a}-${b}`)}" title="链间接触图（COcaDA 接触图惯例：每轴一条链、每个点一对 Cα≤8 Å 接触残基；LIVIA 线性接触图连接同一组 cLIR 对）：点颜色为该对较低方向 PAE 的五档分带，与三维接触线一致；点位置为两条链上的序列位置，读出哪段序列面对哪段${topTrack||leftTrack?'；两轴外侧 pLDDT 置信度轨道（ConPlot track / SeqVisToolkit 1D-to-2D 惯例）：与各轴残基一一对齐、AF DB 四带着色，缺失残基留空':''}">${escapeHTML(a)}↔${escapeHTML(b)} 接触图 · ${group.length} 对<svg viewBox="0 0 164 158" role="img" aria-label="${escapeHTML(`${a} ${b} inter-chain contact map`)}">${topTrack}${leftTrack}<rect x="38" y="14" width="124" height="124" fill="#ffffff" stroke="#dfe8da"/><line x1="38" y1="138" x2="162" y2="138" stroke="#8aa6a7"/><line x1="38" y1="14" x2="38" y2="138" stroke="#8aa6a7"/>${dots}<text x="100" y="152" font-size="7" text-anchor="middle" fill="${chainColorOf(a)}">Chain ${escapeHTML(a)}</text><text x="8" y="77" font-size="7" text-anchor="middle" fill="${chainColorOf(b)}" transform="rotate(-90 8 77)">Chain ${escapeHTML(b)}</text><text x="38" y="146" font-size="7" fill="#5b6f62">${escapeHTML(String(axisA[0].residueNumber??1))}</text><text x="162" y="146" font-size="7" fill="#5b6f62" text-anchor="end">${escapeHTML(String(axisA[axisA.length-1].residueNumber??axisA.length))}</text><text x="26" y="141" font-size="7" fill="#5b6f62" text-anchor="end">${escapeHTML(String(axisB[0].residueNumber??1))}</text><text x="26" y="22" font-size="7" fill="#5b6f62" text-anchor="end">${escapeHTML(String(axisB[axisB.length-1].residueNumber??axisB.length))}</text></svg></div>`;
  }).join('');
  // Circular contact map (LIVIA Circular Contact Map chord diagram;
  // AlphaBridge ribbon_plot is an independent instance of the same
  // convention): chain arcs sized by residue count, one chord per
  // cross-chain contact pair across ALL chain pairs — a single overview
  // where the per-pair 2D maps need one square per pair. Same five-band
  // PAE colors as the 2D dots and 3D lines; hover titles identical.
  const contactChord=mapGroups.size?(()=>{
    const present=chains.map((c,i)=>c.id||String.fromCharCode(65+i)).filter(id=>resAll.some(r=>r?.chain===id));
    const members=new Map(present.map(id=>[id,resAll.filter(r=>r?.chain===id)]));
    const counts=present.map(id=>Math.max(1,members.get(id).length));
    const total=counts.reduce((sum,v)=>sum+v,0);
    const gap=present.length>1?Math.min(0.06,0.12/present.length):0;
    const span=Math.PI*2-gap*present.length;
    let cursor=-Math.PI/2;
    const arcs=present.map((id,k)=>{
      const da=span*counts[k]/total;
      const arc={id,a0:cursor,da,n:counts[k],color:chainColorOf(id)};
      cursor+=da+gap;
      return arc;
    });
    const cx=85,cy=85,R=66,inner=62;
    const point=(arc,index)=>{const t=arc.a0+(index+0.5)/arc.n*arc.da;return `${(cx+Math.cos(t)*inner).toFixed(1)} ${(cy+Math.sin(t)*inner).toFixed(1)}`;};
    const bandPath=(a0,da,r)=>{const x0=cx+Math.cos(a0)*r,y0=cy+Math.sin(a0)*r,x1=cx+Math.cos(a0+da)*r,y1=cy+Math.sin(a0+da)*r;return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${da>Math.PI?1:0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;};
    const chords=[...mapGroups.values()].flat().map(line=>{
      const first=resAll[line.i],second=resAll[line.j];
      const arcA=arcs.find(a=>a.id===first.chain),arcB=arcs.find(a=>a.id===second.chain);
      if(!arcA||!arcB)return '';
      const ia=members.get(first.chain).indexOf(first),ib=members.get(second.chain).indexOf(second);
      if(ia<0||ib<0)return '';
      return `<path class="chord-line" d="M${point(arcA,ia)}Q${cx} ${cy} ${point(arcB,ib)}" stroke="${lineColor(Number(line.pae))}" stroke-width="0.8" fill="none" opacity="0.85"><title>${escapeHTML(`${first.chain}:${first.residueNumber??''} ${first.aa||'X'} ↔ ${second.chain}:${second.residueNumber??''} ${second.aa||'X'} · Cα≤8 Å · PAE ${Number(line.pae)} Å`)}</title></path>`;
    }).join('');
    const band=arcs.map(a=>`<path class="chord-band" d="${bandPath(a.a0,a.da,R)}" stroke="${a.color}" stroke-width="8" fill="none"><title>Chain ${escapeHTML(a.id)} · ${a.n} 残基</title></path>`).join('');
    const labels=arcs.map(a=>{const mid=a.a0+a.da/2,x=cx+Math.cos(mid)*(R+11),y=cy+Math.sin(mid)*(R+11);return `<text x="${x.toFixed(1)}" y="${(y+2.4).toFixed(1)}" font-size="7" text-anchor="middle" fill="${a.color}">${escapeHTML(a.id)}</text>`;}).join('');
    return `<div class="contact-map contact-chord" title="环形接触图（LIVIA Circular Contact Map / chord diagram 惯例；AlphaBridge ribbon_plot 同式）：弧=链（弧长∝残基数、链色带），弦=Cα≤8 Å 跨链接触残基对、按较低方向 PAE 五档着色，一图总览全部链对接触；仅主模型">${escapeHTML('全链对接触总览')}<svg viewBox="0 0 170 170" role="img" aria-label="inter-chain contact chord diagram">${chords}${band}${labels}</svg></div>`;
  })():'';
  const contactLegend=mapGroups.size?`<div class="contact-map-legend">PAE Å：<span><i style="background:#2b6cb0"></i>≤5</span><span><i style="background:#4fa8d8"></i>–10</span><span><i style="background:#a8c95a"></i>–15</span><span><i style="background:#e0c341"></i>–20</span><span><i style="background:#e89a3c"></i>&gt;20</span>${trackDrawn?' · pLDDT：<span><i style="background:#65a5e8"></i>≥90</span><span><i style="background:#66d0d8"></i>70–90</span><span><i style="background:#e7ce68"></i>50–70</span><span><i style="background:#e59263"></i>&lt;50</span>':''}</div>`:'';
  return `<section class="panel analysis-panel chain-conf-panel"><div class="panel-heading"><h3>${icon('shield')}链间界面置信度</h3><span class="subtle">CHAIN CONFIDENCE</span></div>${table}${matrix}${chips}${contactList}<div class="pae-interface-contacts contact-maps">${contactMaps}${contactChord}</div>${contactLegend}<div class="analysis-title-note">逐链 pTM 与平均界面 ipTM · 均值为 AF3 chain_iptm 口径，非对称界面建议结合 PAE 判断</div></section>`;
}
const CHAIN_COLORS=['#9edac6','#b7cb85','#8cbbde','#e9bf95','#bdabdb'];
function intraChainLisSeries(result){
  // LIVIA dimer/universal convention (Kim & Perrimon 2026): per residue, sum 1-avg/12 over same-chain
  // partners whose symmetrized PAE average ((pae[i][j]+pae[j][i])/2) stays <=12 A, then divide by
  // chain length-1 (missing cells contribute 0, cross-chain PAE never counts, single-residue chain -> 0).
  if(!result||!Array.isArray(result.pae)||!Array.isArray(result.residues))return null;
  const n=result.residues.length,rows=result.pae.length;
  if(n<2||n!==rows||!Array.isArray(result.pae[0])||result.pae[0].length!==rows)return null;
  const byChain=new Map();
  result.residues.forEach((r,i)=>{const chain=r?.chain||'A';if(!byChain.has(chain))byChain.set(chain,[]);byChain.get(chain).push(i);});
  const series=[];
  for(const[chain,idx]of byChain){
    const len=idx.length;
    const points=idx.map(i=>{let s=0;
      for(const j of idx){if(j===i)continue;const a=result.pae[i][j],b=result.pae[j][i];
        if(!Number.isFinite(a)||!Number.isFinite(b))continue;const avg=(a+b)/2;
        if(avg<=12)s+=1-avg/12;}
      return {i,v:len>1?s/(len-1):0};});
    const m=mean(points.map(p=>p.v));
    series.push({chain,len,mean:m??0,points});
  }
  return {total:n,series};
}
function renderIntraLisChart(series){
  const w=250,h=74,pad=4,n=series.total,y=v=>h-Math.max(0,Math.min(1,v))*(h-8);
  const lines=series.series.map((s,ci)=>{const color=CHAIN_COLORS[ci%CHAIN_COLORS.length];
    const d=s.points.map((p,k)=>(k?'L':'M')+(pad+p.i/Math.max(n-1,1)*(w-pad*2)).toFixed(1)+','+y(p.v).toFixed(1)).join(' ');
    const dot=s.points.length===1?`<circle class="intra-lis-line" cx="${(pad+s.points[0].i/Math.max(n-1,1)*(w-pad*2)).toFixed(1)}" cy="${y(s.points[0].v).toFixed(1)}" r="2" fill="${color}" stroke="${color}"/>`:'';
    return `<path class="intra-lis-line" d="${d}" fill="none" stroke="${color}" stroke-width="1.35"><title>链 ${escapeHTML(s.chain)}（${s.len} 残基）· 链内 LIS 均值 ${s.mean.toFixed(2)}</title></path>${dot}`;}).join('');
  const legend=series.series.map((s,ci)=>`<span style="color:${CHAIN_COLORS[ci%CHAIN_COLORS.length]}">链 ${escapeHTML(s.chain)} μ${s.mean.toFixed(2)}</span>`).join(' · ');
  return `<div class="intra-lis-chart" style="margin-top:10px" title="逐残基链内 LIS（LIVIA dimer/universal 口径，Kim &amp; Perrimon 2026）：对每个残基取同链其余残基的双向 PAE 均值，≤12 Å 的计入 1−PAE/12，除以链长−1（缺失格计 0、跨链 PAE 不计入、单残基链计 0）；衡量链内折叠与结构域堆积置信度。仅当内联 PAE 矩阵与残基一一对齐且查看主模型时绘制，大矩阵 artifact 不自动拉全量。">链内 LIS · 逐残基<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="逐残基链内LIS折线图"><path d="M4 8H246M4 41H246M4 74H246" stroke="#e9efe2" stroke-width=".7" stroke-dasharray="2 3"/>${lines}</svg><div class="chart-labels"><span>${legend}</span><span>conf 0–1 · conf=1−PAE/12</span></div></div>`;
}
function renderDockqCard(job,result){
  // DockQ reference comparison card (Basu & Wallner 2016, PLOS ONE; v2
  // Mirabello & Wallner 2024, IMP): pick any other completed structure job in
  // the workspace as the reference complex, pick receptor/ligand chains, read
  // Fnat / iRMSD / LRMSD / DockQ with the CAPRI class. Cα-approximate — the
  // original counts all heavy atoms at 5/10 Å — and labeled as such; honest
  // refusals on missing chains, misalignment, missing contacts, fetch
  // failures. Display only; nothing is stored back onto the job.
  if(job?.status!=='completed'||!result?.structureUrl)return '';
  const chainIds=[...new Set((job.chains||[]).map((c,i)=>String(c.id||String.fromCharCode(65+i)).trim()).filter(Boolean))];
  if(chainIds.length<2)return '';
  const refs=state.jobs.filter(j=>j&&j.id!==job.id&&j.status==='completed'&&j.result?.structureUrl);
  const counts=new Map();
  for(const r of getResidues(result)){const c=String(r.chain||'A').trim();counts.set(c,(counts.get(c)||0)+1);}
  const size=c=>counts.get(c)||0;
  const rec=chainIds.includes(state.dockqRec)&&state.dockqRec!==state.dockqLig?state.dockqRec:chainIds.slice().sort((a,b)=>size(b)-size(a)||a.localeCompare(b))[0];
  const lig=chainIds.includes(state.dockqLig)&&state.dockqLig!==rec?state.dockqLig:(chainIds.find(c=>c!==rec)||chainIds[0]);
  state.dockqRec=rec;state.dockqLig=lig;
  const refSel=refs.some(r=>r.id===state.dockqRefId)?state.dockqRefId:'';
  const res=state.dockqResult&&state.dockqResult.jobId===(job.id||null)?state.dockqResult:null;
  const band=v=>v>=0.8?'high':v>=0.49?'mid':v>=0.23?'low':'poor';
  const opts=chainIds.map(c=>`<option value="${escapeHTML(c)}" ${c===rec?'selected':''}>${escapeHTML(c)}（${size(c)} 残基）</option>`).join('');
  const ligOpts=chainIds.map(c=>`<option value="${escapeHTML(c)}" ${c===lig?'selected':''}>${escapeHTML(c)}（${size(c)} 残基）</option>`).join('');
  const tip='DockQ 参考比对（Basu &amp; Wallner 2016, PLOS ONE；v2 Mirabello &amp; Wallner 2024）：Fnat=两结构共同 Cα≤5 Å 跨链接触对的保留率（CAPRI 5 Å 惯例；原文全原子，本工具单 Cα 存储以 Cα 近似并如实标注）；iRMSD=界面残基（参考中距对侧链任一 Cα≤10 Å，v2 10 Å 惯例）最优叠合 RMSD；LRMSD=受体 Cα 叠合后配体 Cα RMSD（Kabsch/Horn 四元数，无 SVD）；DockQ=(Fnat+e^(−iRMSD/1.5)+e^(−LRMSD/3.5))/3；CAPRI 分级 ≥0.80 High / ≥0.49 Medium / ≥0.23 Acceptable / 否则 Incorrect（阈值 0.23/0.49/0.80）。残基按链 ID+残基号对齐；对不齐、缺链、无接触、取结构失败均如实拒绝不猜测';
  const readout=res?`<div class="dockq-readout" id="dockq-result"><span>对 <strong>${escapeHTML(res.refName)}</strong>（受体 ${escapeHTML(rec)} 叠合基准）：</span><span>Fnat ${res.fnat.toFixed(3)}（${res.shared}/${res.native}）</span><span>iRMSD ${res.irmsd.toFixed(2)} Å</span><span>LRMSD ${res.lrmsd.toFixed(2)} Å</span><span class="ipsae-band ipsae-${band(res.dockq)}">DockQ ${res.dockq.toFixed(3)} · ${res.capri}</span><span class="dockq-note">界面残基 ${res.iface} · 共同残基 ${res.commonA}+${res.commonB} · 模型接触 ${res.model} 对 · Cα 近似口径</span></div>`:'';
  const hint=refs.length?'':'<p class="dockq-note" style="margin-top:8px">工作区暂无其他含结构的完成任务可选作参考——先导入或预测一个参考复合物。</p>';
  return `<section class="panel dockq-card" id="dockq-card" title="${tip}"><div class="panel-heading"><h3>${icon('target')}参考比对 · DockQ</h3><span class="subtle">对参考复合物</span></div><div class="dockq-controls"><select id="dockq-ref" aria-label="参考任务">${refSel?`<option value="">选择参考任务…</option>`:`<option value="" selected>选择参考任务…</option>`}${refs.map(r=>`<option value="${escapeHTML(r.id)}" ${r.id===refSel?'selected':''}>${escapeHTML(r.name||r.id)}</option>`).join('')}</select><select id="dockq-receptor" aria-label="受体链">${opts}</select><select id="dockq-ligand" aria-label="配体链">${ligOpts}</select><button type="button" class="text-button" id="dockq-run">计算</button></div>${hint}${readout}</section>`;
}
// Sample-agreement card (web/sample-agreement.js): pairwise RMSD / TM-score
// across the ranked samples, medoid / outlier roles, chain drift, RMSF.
function renderSampleAgreementCard(job) {return window.SampleAgreement?window.SampleAgreement.render(job):'';}

// Interface salt bridges / polar contacts card (web/interface-bonds.js).
// Interface overview card (web/interface-overview.js).
function renderInterfaceOverviewCard(job) {return window.InterfaceOverview?window.InterfaceOverview.render(job):'';}
function renderInterfaceBondsCard(job) {return window.InterfaceBonds?window.InterfaceBonds.render(job):'';}
// Interface buried area card (web/interface-area.js).
function renderInterfaceAreaCard(job) {return window.InterfaceArea?window.InterfaceArea.render(job):'';}
// Steric clash card (web/clash.js).
function renderClashCard(job) {return window.Clash?window.Clash.render(job):'';}
function renderChainShapeCard(job) {return window.ChainShape?window.ChainShape.render(job):'';}
function renderChainFitCard(job) {return window.ChainFit?window.ChainFit.render(job):'';}
function renderLigandsCard(job) {return window.Ligands?window.Ligands.render(job):'';}
function renderHelixCard(job) {return window.Helix?window.Helix.render(job):'';}
function renderSasaCard(job) {return window.Sasa?window.Sasa.render(job):'';}
function renderContactCard(job) {return window.Contact?window.Contact.render(job):'';}
// Enclosed cavities card (web/cavity.js).
function renderCavityCard(job) {return window.Cavity?window.Cavity.render(job):'';}
function renderSsbondCard(job) {return window.SSBond?window.SSBond.render(job):'';}
// Rigid-unit card (web/domains.js), beside the PAE panel.
function renderDomainsCard(job) {return window.Domains?window.Domains.render(job):'';}
function renderRamaCard(job) {return window.Rama?window.Rama.render(job):'';}

function renderConfidence(result) {
  const sampleCurve=viewerModelInfo().index>0?state.modelCurve:null;
  const values=sampleCurve||getPlddt(result), avg=sampleCurve?mean(values):result.meanPlddt??mean(values);
  const intraLis=sampleCurve?null:intraChainLisSeries(result);
  let body;
  if(!values.length) body=`<div class="empty-analysis">${icon('chart')}<strong>暂无模型置信度</strong><p>预测输出包含 pLDDT 后显示。<br>实验结构的 B 因子不作为 pLDDT。</p></div>`;
  else {
    const w=250,h=74,pad=4,points=values.map((v,i)=>[pad+i/Math.max(values.length-1,1)*(w-pad*2),h-(Math.max(0,Math.min(100,v??0))/100)*(h-8)]);
    const line=points.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(1)).join(',')).join(' '),area=`${line} L${w-pad},${h} L${pad},${h} Z`,high=values.filter(v=>v>=90).length/values.length*100;
    body=`<div class="confidence-value"><strong>${avg!=null?Number(avg).toFixed(1):'—'}</strong><span class="quality-pill">${avg>=90?'非常高':avg>=70?'较高':avg>=50?'需检查':'较低'}</span></div><div class="confidence-chart"><svg viewBox="0 0 ${w} ${h+5}" preserveAspectRatio="none" role="img" aria-label="逐残基pLDDT折线图"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#9abf75" stop-opacity=".35"/><stop offset="100%" stop-color="#9abf75" stop-opacity=".02"/></linearGradient></defs><path d="M4 15H246M4 39H246M4 64H246" stroke="#e9efe2" stroke-width=".7" stroke-dasharray="2 3"/><path d="${area}" fill="url(#chart-fill)"/><path d="${line}" fill="none" stroke="#7fa66d" stroke-width="1.35"/></svg><div class="chart-labels"><span>1</span><span>Residue index</span><span>${values.length}</span></div></div><div class="confidence-bands"><div class="bandbar"><span style="width:${high}%"></span></div><small>${high.toFixed(0)}% ≥ 90</small></div>`;
  }
  return `<section class="panel analysis-panel"><div class="panel-heading"><h3>${icon('chart')}置信度分析</h3><span class="subtle">pLDDT${intraLis?' · 链内 LIS':''}</span></div><div class="analysis-title-note">${sampleCurve?'当前查看采样 · 曲线由结构文件 B 因子（pLDDT 惯例）导出':'局部结构的预测可信程度'}</div>${body}${intraLis?renderIntraLisChart(intraLis):''}</section>`;
}
function renderPAE(result) {return window.renderPAEPanel(result);}
function drawPAE() {window.mountPAEPanel(state.job?.result);}
function sequenceResidueList(job,result){const residues=getResidues(result);return residues.length?residues:(job?.chains||[]).flatMap(c=>Array.from(c.sequence||'').map((aa,i)=>({aa,index:i+1,chain:c.id||'A'})));}
function sequenceFastaText(job=state.job) {const list=sequenceResidueList(job,job?.result);const chains=[],by=new Map();for(const r of list){const c=String(r.chain||'A').trim()||'A';if(!by.has(c)){by.set(c,'');chains.push(c);}by.set(c,by.get(c)+(r.aa||'X'));}const title=String(job?.name||job?.id||'foldspace').replace(/\s+/g,' ').trim();return chains.map(c=>`>${title} chain ${c}\n${by.get(c)}`).join('\n');}
async function copyTextToClipboard(text) {if(navigator.clipboard&&navigator.clipboard.writeText){try{await navigator.clipboard.writeText(text);return true;}catch{}}const area=document.createElement('textarea');area.value=text;area.setAttribute('readonly','');area.style.position='fixed';area.style.top='-1000px';document.body.appendChild(area);area.select();let ok=false;try{ok=document.execCommand('copy');}catch{ok=false;}area.remove();return ok;}
function renderSequence(job,result) {let list=sequenceResidueList(job,result);const chainIds=[...new Set(list.map(r=>r.chain||'A'))];
  // Interface-contact residues marked on the sequence itself (LIVIA sequence
  // viewer LIR/cLIR highlighting; ProSAT+ and the RCSB Sequence Annotations
  // Viewer map sequence features onto the structure). Same backend
  // confident-contact set as the 3D sticks (#21) and the interface color
  // mode (#26) - underline in the chain palette color; the shared
  // interfaceContactSelection() guard keeps samples unmarked.
  const ifaceMarks=(()=>{const groups=interfaceContactSelection();
    return groups?new Map(groups.map(g=>[g.chain,new Set(g.resi)])):null;})();
  // LIR/cLIR top strips mirror the 3D gradient (#36) into the sequence bar
  // (LIVIA sequence-viewer convention): light tint of the chain color for
  // LIR, dark shade for cLIR (subset, takes precedence). Same lirSelection()
  // guard - primary model with backend interfaceScores ranges only.
  const lirMarks=displayLirSelection();
  const markPalette=['#9edac6','#b7cb85','#8cbbde','#e9bf95','#bdabdb'];
  const stripLegend=lirMarks?`<div class="sequence-lir-legend" style="margin-top:6px;font-size:11px;color:#7a8a7f"><span style="display:inline-block;width:16px;height:2px;background:${shadeHex(markPalette[0],0.4)};vertical-align:middle;margin-right:4px"></span>LIR 残基&nbsp;&nbsp;<span style="display:inline-block;width:16px;height:2px;background:${shadeHex(markPalette[0],-0.3)};vertical-align:middle;margin-right:4px"></span>cLIR 残基（Cα≤8 Å 接触）&nbsp;&nbsp;·&nbsp;&nbsp;下划线 = 界面接触残基</div>`:'';
  return `<section class="panel sequence-panel"><div class="panel-heading"><h3>${icon('chain')}残基序列</h3><div class="sequence-heading-actions"><span class="sequence-copy-status sr-only" id="sequence-copy-status" role="status" aria-live="polite"></span><button type="button" class="text-button" id="sequence-download">下载 FASTA</button><button type="button" class="text-button" id="sequence-copy">复制 FASTA</button><span class="chain-label"><i class="chain-dot"></i>链 ${chainIds.map(escapeHTML).join(' / ')}</span></div></div><div class="sequence-container"><div class="sequence-index">N 端 <span style="float:right">${list.length} 个残基 · C 端</span></div><div class="sequence-row">${list.map((r,i)=>{
    const chain=String(r.chain||'A').trim()||'A',number=Number(r.residueNumber);
    const marked=!!(ifaceMarks&&Number.isInteger(number)&&ifaceMarks.get(chain)?.has(number));
    const mark=marked?`border-bottom-color:${markPalette[Math.max(0,chainIds.indexOf(chain))%markPalette.length]}`:'';
    const lirSet=lirMarks&&lirMarks.lir.get(chain),clirSet=lirMarks&&lirMarks.clir.get(chain);
    const inClir=!!(clirSet&&Number.isInteger(number)&&clirSet.has(number));
    const inLir=!!(lirSet&&Number.isInteger(number)&&lirSet.has(number));
    const strip=(inClir||inLir)?`background:linear-gradient(to bottom,${shadeHex(markPalette[Math.max(0,chainIds.indexOf(chain))%markPalette.length],inClir?-0.3:0.4)} 0 2px,transparent 2px)`:'';
    const style=[Number.isFinite(r.plddt)?`color:${confidenceColor(r.plddt)}`:'',mark,strip].filter(Boolean).join(';');
    return `<span class="residue ${marked?'iface-contact':''}" data-residue="${i}" title="${escapeHTML(r.chain||'A')}:${r.residueNumber??r.index??i+1} ${escapeHTML(r.aa||r.resName||'X')}${Number.isFinite(r.plddt)?' · pLDDT '+r.plddt.toFixed(1):''}${marked?' · 界面接触残基':''}${inClir?' · cLIR 残基（LIR 且 Cα≤8 Å 接触）':inLir?' · LIR 残基':''}" ${style?`style="${style}"`:''}>${escapeHTML(r.aa||'X')}</span>`;
  }).join('')}</div>${stripLegend}</div><div class="sequence-selection" id="sequence-selection">点击残基，在三维结构中定位</div></section>`;}

const JOB_STAGES=[['validation','输入校验','序列','file'],['preparation','数据准备','MSA / 参考','search'],['features','特征处理','特征生成','layers'],['inference','结构计算','模型 / 回放','molecule'],['analysis','质量解析','置信度','chart'],['completed','结果交付','结果文件','check']];
// A running task shows the stage it is in and how far it has got, as the task page does.
// How long a task has waited or run, or how long it took (NN/g on long waits:
// progress should say the time elapsed, and a finished process should state
// start, stop and total time). Server stamps are trusted only up to a zero.
const timeMs=value=>typeof value==='number'?value:Date.parse(value||'')||0;
function formatDuration(ms){
  const seconds=Math.max(0,Math.floor(ms/1000));
  if(seconds<1)return '不足 1 秒';
  if(seconds<60)return `${seconds} 秒`;
  const minutes=Math.floor(seconds/60);
  return minutes<60?`${minutes} 分 ${seconds%60} 秒`:`${Math.floor(minutes/60)} 小时 ${minutes%60} 分`;
}
function elapsedText(kind,from,to,now=Date.now()){
  if(!from)return '';
  const word={waiting:'已等待',running:'已运行',total:'用时'}[kind];
  const text=formatDuration((to||now)-from);
  return text.startsWith('不足')?`${word}${text}`:`${word} ${text}`;
}
// A span with data-elapsed-from / data-elapsed-kind (/ data-elapsed-to) is
// refreshed in place by updateElapsedLabels, so running times keep moving
// between list redraws.
function elapsedSpan(kind,from,to){
  const text=elapsedText(kind,from,to);
  return from&&text?`<span class="job-elapsed" data-elapsed-from="${from}"${to?` data-elapsed-to="${to}"`:''} data-elapsed-kind="${kind}">${escapeHTML(text)}</span>`:'';
}
function updateElapsedLabels(root=document){
  const now=Date.now();
  root.querySelectorAll('[data-elapsed-from]').forEach(el=>{const text=elapsedText(el.dataset.elapsedKind,Number(el.dataset.elapsedFrom),Number(el.dataset.elapsedTo)||0,now);if(text)el.textContent=text;});
}
setInterval(()=>{if(document.visibilityState==='visible')updateElapsedLabels();},30000);
function jobStageNote(job){
  if(job.status!=='running'&&job.status!=='queued')return '';
  const stage=String(job.stage||'validation').toLowerCase(),name=JOB_STAGES.find(item=>item[0]===stage)?.[1],percent=job.progress==null||job.progress===''?NaN:Number(job.progress);
  if(job.cancelRequested)return '<div class="job-stage-note">正在取消…</div>';
  const started=timeMs(job.startedAt),created=timeMs(job.createdAt);
  const elapsed=job.status==='queued'?elapsedSpan('waiting',created):elapsedSpan('running',started||created);
  if(job.status==='queued')return `<div class="job-stage-note">排队中${elapsed?` · ${elapsed}`:''}</div>`;
  return `<div class="job-stage-note">${escapeHTML(name||'执行中')}${Number.isFinite(percent)?` <span class="mono">${Math.round(percent)}%</span>`:''}${elapsed?` · ${elapsed}`:''}</div>`;
}
function renderStageProgress(job) {const stages=JOB_STAGES;const stage=String(job.stage||'validation').toLowerCase();let index=stages.findIndex(s=>s[0]===stage);if(index<0)index=Math.max(0,Math.min(5,Math.floor(Number(job.progress||0)/20)));const finished=job.status==='completed';return `<section class="panel pipeline-panel"><div class="panel-heading"><h3>${icon('workflow')}任务执行流程</h3><span class="subtle">${finished?'已完成':escapeHTML(statusLabels[job.status]||'')} · ${Math.round(job.progress||0)}%${(()=>{const span=job.status==='running'?elapsedSpan('running',timeMs(job.startedAt)):['completed','failed','cancelled'].includes(job.status)?elapsedSpan('total',timeMs(job.startedAt)||timeMs(job.createdAt),timeMs(job.finishedAt)):'';return span?` · ${span}`:'';})()}</span></div><div class="pipeline-steps">${stages.map((s,i)=>`<div class="pipeline-step ${finished||i<index?'done':i===index?'current':''}"><div class="step-icon">${icon(finished||i<index?'check':s[3])}</div><div class="step-name">${s[1]}</div><div class="step-meta">${job.engine==='reference'&&i===3?'参考结构读取':s[2]}</div></div>`).join('')}</div><div class="panel-footer"><span>${job.engine==='reference'?'REFERENCE MODE · 读取已有公开结果':`任务 ${escapeHTML(job.id?.slice(0,10))}`}</span><button class="text-button" id="toggle-logs">查看执行日志 ↗</button></div><div id="inline-logs" class="hidden" style="padding:0 18px 18px">${renderLogs(job)}</div></section>`;}
function renderLogs(job) {return `<div class="event-log">${(job.events||[]).map(event=>`<div><span class="log-time">${escapeHTML(timeLabel(event.time||event.timestamp))}</span><span class="log-stage">${escapeHTML(event.stage||'event')}</span>${escapeHTML(event.message||'')}</div>`).join('')||'等待任务日志…'}</div>`;}

function rankedScoreBars(models, viewIndex) {
  // ColabFold ranking-plot / AF3 Server convention: compare every sample's score
  // in one view — a clear drop behind rank 1 supports trusting the top sample,
  // crowded scores warrant caution. Bars share one hue (magnitude), the sample
  // currently in the viewer is emphasized by state, never by rank color.
  if(models.length<2) return '';
  const metric=models.filter(m=>Number.isFinite(m.rankingScore)).length>=2?'rankingScore':'meanPlddt';
  const scored=models.map((m,i)=>({m,i,v:m[metric]})).filter(x=>Number.isFinite(x.v)).sort((a,b)=>(a.m.rank??a.i)-(b.m.rank??b.i));
  if(scored.length<2) return '';
  const digits=metric==='rankingScore'?3:1, max=Math.max(...scored.map(x=>x.v));
  const gap=scored[0].v-Math.max(...scored.slice(1).map(x=>x.v));
  const label=metric==='rankingScore'?'排名分':'平均 pLDDT';
  const rows=scored.map(x=>`<div class="score-bar-row${x.i===viewIndex?' current':''}" title="排名 ${x.m.rank??x.i+1} · ${escapeHTML(x.m.name||'sample-'+x.i)} · ${label} ${x.v.toFixed(digits)}"><span class="score-bar-label">排名 ${x.m.rank??x.i+1}</span><span class="score-bar-track"><span class="score-bar" style="width:${Math.max(2,x.v/max*100).toFixed(1)}%"></span></span><span class="score-bar-value">${x.v.toFixed(digits)}</span></div>`).join('');
  return `<div class="score-compare" aria-label="各采样${label}对比"><div class="score-compare-title">${label}对比<span>首名领先 ${gap.toFixed(digits)} · 分差越大择优越可靠，接近则需谨慎对比</span></div>${rows}</div>`;
}
function renderResultArtifacts(job) {
  const result=job.result||{},models=result.rankedModels||[],artifacts=result.artifacts||job.artifacts||[];
  if(!artifacts.length&&!models.length)return '';
  const score=v=>Number.isFinite(v)?Number(v).toFixed(3):'—';
  const viewInfo=viewerModelInfo(job);
  const modelRows=models.map((model,i)=>{const current=models.length>=2&&viewInfo.index===i;const view=models.length>=2&&model.structureUrl?`<button class="text-button" data-view-model="${i}" ${current?'disabled title="已在三维视图中"':''}>${current?'当前视图':'三维查看'}</button>`:'';return `<tr${current?' class="current-model-row"':''}><td class="mono">${escapeHTML(model.rank||'—')}</td><td>${escapeHTML(model.name||'结构模型')}</td><td>${Number.isFinite(model.meanPlddt)?model.meanPlddt.toFixed(1):'—'}</td><td>${score(model.ptm)}</td><td>${score(model.iptm)}</td><td>${score(model.rankingScore)}</td><td class="model-actions">${view}${model.structureUrl?`<a class="text-button" href="${escapeHTML(model.structureUrl)}" download>下载结构 ↗</a>`:'主结果见三维视图'}</td></tr>`;}).join('');
  return `<section class="panel" style="margin-top:20px"><div class="panel-heading"><h3>${icon('layers')}模型与结果制品</h3><span class="subtle">${models.length} 个模型 · ${artifacts.length} 个文件</span>${artifacts.length&&job.status==='completed'?`<a class="text-button" href="${escapeHTML(appUrl(`/api/jobs/${encodeURIComponent(job.id)}/archive`))}" download title="打包下载该任务全部结果制品">${icon('download')} 下载全部 zip ↗</a>`:''}</div>${rankedScoreBars(models,viewInfo.index)}${models.length?`<div class="table-scroll"><table><thead><tr><th>排名</th><th>模型 / 样本</th><th>pLDDT</th><th>pTM</th><th>ipTM</th><th>排名分</th><th>结构文件</th></tr></thead><tbody>${modelRows}</tbody></table></div>`:''}<div class="artifact-list">${artifacts.map(file=>`<a class="artifact-link" href="${escapeHTML(file.url||'#')}" download>${icon('file')}<span>${escapeHTML(file.name||'artifact')}</span><small>${file.size!=null?Math.max(.1,file.size/1024).toFixed(1)+' KB':''}</small>${icon('download')}</a>`).join('')}</div><details class="execution-details"><summary>参数、执行环境与来源</summary><dl><dt>模型 / 来源版本</dt><dd>${escapeHTML(result.provenance?.engineVersion|| (result.provenance?.databaseVersion?'AlphaFold DB v'+result.provenance.databaseVersion:'未提供'))}</dd>${result.provenance?.workerId?`<dt>执行节点 / 位置</dt><dd>${escapeHTML(result.provenance.workerId)} / ${escapeHTML(result.provenance.location||result.provenance.workerLocation||'—')}</dd><dt>节点批次 / 尝试</dt><dd>${escapeHTML(result.provenance.batchId||'—')} / ${result.provenance.attempt??'—'}</dd><dt>常驻进程 / 模型加载</dt><dd>PID ${escapeHTML(result.provenance.residentPid??'—')} · ${result.provenance.modelLoads??'—'} 次</dd>`:''}<dt>随机种子</dt><dd>${escapeHTML((job.seeds||[]).join(', ')||'—')}</dd><dt>请求采样参数 / Recycles</dt><dd>${job.engine==='reference'?'已有结果回放':escapeHTML(`${job.numSamples??'—'} / ${job.numRecycles??'—'}`)}</dd><dt>实际返回结构数</dt><dd>${result.returnedModelCount??models.length}</dd><dt>分配 GPU 组</dt><dd>${escapeHTML(result.provenance?.assignedGpuGroup?.join(', ')|| (job.engine==='reference'?'无需 GPU':'由运行器分配'))}</dd><dt>平台端到端耗时</dt><dd>${result.timings?.totalSeconds!=null?result.timings.totalSeconds.toFixed(3)+' 秒（包含平台阶段）':'—'}</dd></dl></details></section>`;
}

function jobConfidenceCell(job) {
  const result=job.result;
  if(job.status!=='completed'||!result)return '<span class="muted">—</span>';
  const parts=[];
  if(Number.isFinite(result.meanPlddt)){
    const band=result.meanPlddt>=90?['high','≥90 很高']:result.meanPlddt>=70?['gray','70–90 置信']:result.meanPlddt>=50?['low','50–70 低']:['low','<50 很低'];
    parts.push(`<span title="平均 pLDDT，AF DB 四带 ≥90/70–90/50–70/<50；多采样任务为排名 1 主结果">${result.meanPlddt.toFixed(1)} <span class="campaign-score-band ${band[0]}">${band[1]}</span></span>`);
  }
  if(Number.isFinite(result.iptm)){
    const band=campaignScoreBand(result.iptm);
    const label=band==='high'?'≥0.8 高':band==='gray'?'0.6–0.8 灰区':'<0.6 低';
    parts.push(`<span title="ipTM，EBI 界面置信阈值 ≥0.8 高置信、0.6–0.8 灰区">ipTM ${result.iptm.toFixed(2)} <span class="campaign-score-band ${band}">${label}</span></span>`);
  }
  return parts.length?parts.join(' '):'<span class="muted">—</span>';
}
function sortedJobsForTable(jobs) {
  const sort=state.jobsSort||'recent';
  // BLAST-style score-column sort: completed jobs with a mean pLDDT first
  // (descending), then unscored completions, then the rest. Never mutates the
  // source array; ties keep the list's recency order (stable sort).
  // Status sort: the tasks that still need attention come first, in the order a
  // queue is usually read (running, queued, failed, cancelled, completed).
  if(sort==='status'){
    const rank=job=>({running:0,queued:1,failed:2,cancelled:3})[job.status]??4;
    return [...jobs].sort((a,b)=>rank(a)-rank(b));
  }
  if(sort==='confidence'){
    const tier=job=>job.status==='completed'&&Number.isFinite(job.result?.meanPlddt)?0:job.status==='completed'?1:2;
    return [...jobs].sort((a,b)=>tier(a)-tier(b)||(Number(b.result?.meanPlddt||-1)-Number(a.result?.meanPlddt||-1)));
  }
  if(sort==='name-asc'||sort==='name-desc'){
    const dir=sort==='name-asc'?1:-1;
    return [...jobs].sort((a,b)=>dir*String(a.name||'').localeCompare(String(b.name||''),'zh-CN'));
  }
  if(sort==='created-desc'||sort==='created-asc'){
    const dir=sort==='created-desc'?-1:1;
    const stamp=job=>Date.parse(job.createdAt||job.updatedAt||'')||0;
    return [...jobs].sort((a,b)=>dir*(stamp(a)-stamp(b)));
  }
  return jobs;
}
function jobsSortState(key){
  const cur=state.jobsSort||'recent';
  if(key==='confidence')return cur==='confidence'?['descending','↓']:['none','⇅'];
  if(key==='status')return cur==='status'?['ascending','↓']:['none','⇅'];
  if(!cur.startsWith(key+'-'))return ['none','⇅'];
  return cur.endsWith('-asc')?['ascending','↑']:['descending','↓'];
}
function jobsSortHeader(key,label,title){
  const [ariaSort,arrow]=jobsSortState(key);
  return `<th aria-sort="${ariaSort}"><button type="button" class="text-button" data-jobs-sort="${key}" id="jobs-sort-${key}" title="${title}">${label} <span aria-hidden="true">${arrow}</span></button></th>`;
}
// Field values light up too, so "name:激酶" shows where each row matched.
function highlightMatch(text,query){
  const parsed=jobQuery(query),source=String(text??''),tokens=[...new Set([...parsed.terms,...parsed.words])];
  if(!tokens.length)return escapeHTML(source);
  if(!tokens.some(token=>source.toLowerCase().includes(token)))return escapeHTML(source);
  const pattern=tokens.map(token=>token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const matcher=new RegExp(pattern,'gi');
  let out='',i=0,hits=0,match;
  while(hits<20&&(match=matcher.exec(source))){
    out+=escapeHTML(source.slice(i,match.index))+'<mark class="search-hit">'+escapeHTML(match[0])+'</mark>';
    i=match.index+match[0].length;hits++;
  }
  return out+escapeHTML(source.slice(i));
}
// A long list opens with the newest rows and grows in pages of 50, as GitHub
// Actions and Vercel's deployment lists do, so a list of hundreds of tasks
// does not become a wall of rows. Search, sort and export still cover every task.
const JOBS_PAGE=50;let jobsShown=JOBS_PAGE,jobsPageKey='';
function jobsRowLimit(jobs) {
  // A new search, filter or sort starts again from the first page.
  const key=JSON.stringify([state.search,state.filter,JSON.stringify(jobsSortState())]);
  if(key!==jobsPageKey){jobsPageKey=key;jobsShown=JOBS_PAGE;}
  return Math.min(jobsShown,jobs.length);
}
function renderJobsTable(jobs,title,compact=false) {const query=compact?'':state.search.trim();const limit=compact?jobs.length:jobsRowLimit(jobs),shown=jobs.slice(0,limit),rest=jobs.length-shown.length;return `<section class="panel"><div class="panel-heading"><h3 class="jobs-heading">${icon('layers')}${title}<span class="count-pill">${jobs.length}</span></h3>${compact?'<button class="text-button" data-goto="jobs">全部任务 ↗</button>':`<div class="export-actions"><button class="text-button" id="export-jobs-csv"${jobs.length?'':' disabled title="暂无可导出的任务"'}>导出 CSV ↗</button><button class="text-button" id="export-jobs"${jobs.length?'':' disabled title="暂无可导出的任务"'}>导出 JSON ↗</button></div>`}</div>${compact?'':bulkSelectionBar()}${compact?'':jobComparePanel()}<div class="table-scroll"><table><thead><tr>${compact?'':'<th class="jobs-select"><input type="checkbox" id="jobs-select-all" aria-label="全选或取消全选当前列表中的任务"></th>'}${compact?'<th>任务名称</th>':jobsSortHeader('name','任务名称','按任务名称排序（点击切换升序、降序与默认顺序）')}<th>模型 / 来源</th>${compact?'<th>状态</th>':jobsSortHeader('status','状态','按状态排序：运行中、排队中、失败、已取消、已完成；再点一次恢复默认顺序')}${compact?'<th>置信度</th>':jobsSortHeader('confidence','置信度','按平均 pLDDT 降序排列（BLAST 结果表分值列排序惯例）')}<th>序列长度</th>${compact?'<th>创建时间</th>':jobsSortHeader('created','创建时间','按创建时间排序（点击切换降序、升序与默认顺序）')}<th></th></tr></thead><tbody>${shown.map(job=>`<tr data-job-id="${escapeHTML(job.id)}"${compact?'':` tabindex="${job===jobs[0]?0:-1}" aria-label="${escapeHTML(job.name)}，${statusLabels[job.status]||job.status}，右方向键到操作按钮，回车打开，空格勾选"`}>${compact?'':`<td class="jobs-select"><input type="checkbox" tabindex="-1" data-select-job="${escapeHTML(job.id)}" aria-label="选择${escapeHTML(job.name)}"${jobSelection.has(job.id)?' checked':''}></td>`}<td><div class="job-name">${icon('file')}${highlightMatch(job.name,query)}</div><div class="job-subline mono">${highlightMatch(job.id.slice(0,12),query)}</div>${job.status==='failed'?`<div class="job-failure-note" title="${escapeHTML(jobFailureLine(job))}">失败原因：${escapeHTML(jobFailureText(job).slice(0,90))}${jobFailureText(job).length>90?'…':''}</div>`:''}</td><td>${highlightMatch(engineNames[job.engine]||job.engine,query)}</td><td>${statusPill(job.status,Number.isFinite(jobDurationSeconds(job))?`用时 ${formatDuration(jobDurationSeconds(job)*1000)}`:'')}${jobStageNote(job)}</td><td class="mono">${jobConfidenceCell(job)}</td><td class="mono">${job.result?.sequenceLength||job.chains?.reduce((n,c)=>n+(c.sequence?.length||0),0)||'—'} <span class="muted">aa</span></td><td class="mono">${escapeHTML(timeLabel(job.createdAt))}</td><td class="jobs-actions">${compact?'':`<button class="row-action job-favorite${job.favorite?' is-favorite':''}" tabindex="-1" data-favorite-row="${escapeHTML(job.id)}" title="${job.favorite?'取消收藏':'收藏任务'}" aria-label="${job.favorite?'取消收藏':'收藏'}${escapeHTML(job.name)}" aria-pressed="${job.favorite?'true':'false'}">${icon('star')}</button>`}${compact?'':(job.status==='running'||job.status==='queued')&&!job.cancelRequested?`<button class="row-action" tabindex="-1" data-cancel-row="${escapeHTML(job.id)}" title="取消任务" aria-label="取消${escapeHTML(job.name)}">${icon('stop')}</button>`:''}${compact?'':`${job.status!=='running'?`<button class="row-action" tabindex="-1" data-delete-row="${escapeHTML(job.id)}" title="删除任务" aria-label="删除${escapeHTML(job.name)}">${icon('trash')}</button>`:''}<button class="row-action" tabindex="-1" data-rename-row="${escapeHTML(job.id)}" title="重命名" aria-label="重命名${escapeHTML(job.name)}">${icon('edit')}</button>`}<button class="row-action row-open" tabindex="-1" data-open-row="${escapeHTML(job.id)}" title="查看任务" aria-label="查看${escapeHTML(job.name)}">↗</button></td></tr>`).join('')||(compact?'<tr><td colspan="7" style="text-align:center;padding:40px">暂无匹配任务</td></tr>':state.search.trim()||state.filter!=='all'?'<tr><td colspan="8"><div class="jobs-empty"><p>没有符合当前搜索与筛选条件的任务</p>'+unmatchedSearchTerms().slice(0,3).map(token=>`<p class="subtle">没有任务包含「${escapeHTML(token)}」</p>`).join('')+jobQueryHints().map(hint=>`<p class="subtle">${escapeHTML(hint)}</p>`).join('')+'<button type="button" class="text-button" data-clear-job-filters>清除搜索与筛选</button></div></td></tr>':'<tr><td colspan="8"><div class="jobs-empty"><p>还没有任务</p><p class="subtle">新建预测提交自定义序列，或点击右上角“导入结构”查看本地 PDB / mmCIF 文件。</p><button type="button" class="button button-primary" data-empty-new-job>新建预测</button></div></td></tr>')}</tbody>${rest>0?`<tfoot><tr><td colspan="8" class="jobs-more"><button type="button" class="text-button" data-jobs-more>显示更多（还有 ${rest} 个）</button></td></tr></tfoot>`:''}</table></div></section>`;}
// Space-separated terms are combined with AND, as GitHub and Linear do for
// list search, so "alpha 参考" finds a reference-engine job named Alpha.
const searchTokens=query=>String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
// Terms that no job contains at all, so an empty result can say which word
// excluded everything instead of leaving the reader to guess.
function editDistance(a,b){
  let previous=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){
    const current=[i];
    for(let j=1;j<=b.length;j++)current[j]=Math.min(previous[j]+1,current[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
    previous=current;
  }
  return previous[b.length];
}
function jobQueryHints(){return jobQuery().hints.slice(0,3);}
function unmatchedSearchTerms() {
  const query=jobQuery();
  return [...query.unknown,...query.terms.filter(token=>!state.jobs.some(job=>jobSearchText(job).includes(token)))];
}
function filteredJobs() {const query=jobQuery();return state.jobs.filter(j=>(state.filter==='all'||state.filter==='favorite'&&j.favorite||statusFilters.has(state.filter)&&j.status===state.filter)&&jobMatchesQuery(j,query));}
// A word of the form field:value narrows one field, as GitHub's is:failed and
// Linear's status:Failed do; every other word stays free text. The keys accept
// English and Chinese, the colon may be full width, and an unknown field is
// left as free text so that "12:30" or a URL still searches as typed.
//   status:failed  is:运行中  is:收藏   engine:af3  name:激酶  id:ab12
//   created:>2026-01-01  created:<=2026-03-31
const JOB_QUERY_FIELDS={status:'status',is:'status',状态:'status',engine:'engine',引擎:'engine',name:'name',名称:'name',id:'id',created:'created',创建:'created',favorite:'favorite',收藏:'favorite',fav:'favorite'};
const FAVORITE_WORDS=['收藏','已收藏','favorite','fav','starred'];
function jobQuery(text=state.search) {
  const query={terms:[],words:[],status:null,engines:new Set(),favorite:null,names:new Set(),ids:new Set(),created:null,unknown:[],hints:[]};
  for(const token of searchTokens(text)){
    const match=/^([a-z\u4e00-\u9fff]+)[:：](.+)$/.exec(token),field=match?JOB_QUERY_FIELDS[match[1]]:null,value=match?match[2]:'';
    // A mistyped field stays free text, as before; it is only named with the field it
    // is closest to, the way a search engine offers "did you mean" beside its results.
    if(!field){query.terms.push(token);if(match){const near=Object.keys(JOB_QUERY_FIELDS).find(key=>key!==match[1]&&key.length>2&&(key.startsWith(match[1])||editDistance(key,match[1])<=1));if(near)query.hints.push(`「${token}」是否想写 ${near}:值？`);}continue;}
    if(field==='status'){
      if(FAVORITE_WORDS.some(word=>word.includes(value)))query.favorite=true;
      else{const status=Object.keys(statusLabels).find(key=>key.includes(value)||String(statusLabels[key]).includes(value));if(status)query.status=status;else{query.unknown.push(token);query.hints.push(`「${value}」不是可识别的状态，可用：${[...new Set(Object.values(statusLabels))].join('、')}、收藏`);}}
    }else if(field==='engine'){
      const engine=[...new Set(state.jobs.map(job=>job.engine))].find(key=>key.toLowerCase().includes(value)||String(engineNames[key]||'').toLowerCase().includes(value));
      if(engine){query.engines.add(engine);query.words.push(value);}else{query.unknown.push(token);const names=[...new Set(state.jobs.map(job=>String(engineNames[job.engine]||job.engine)))];if(names.length)query.hints.push(`「${value}」不是已有的引擎，可用：${names.slice(0,6).join('、')}`);}
    }else if(field==='favorite')query.favorite=value!=='false';
    else if(field==='name')query.names.add(value),query.words.push(value);
    else if(field==='id')query.ids.add(value),query.words.push(value);
    else{const range=/^([<>]=?)?(\d{4}-\d{2}-\d{2})$/.exec(value);if(range)query.created={op:range[1]||'>=',day:range[2]};else query.unknown.push(token);}
  }
  return query;
}
const CREATED_TESTS={'<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b};
function jobMatchesQuery(job,query) {
  if(query.unknown.length||!query.terms.every(token=>jobSearchText(job).includes(token)))return false;
  if(query.status&&job.status!==query.status)return false;
  if(query.favorite!==null&&!!job.favorite!==query.favorite)return false;
  if(query.engines.size&&!query.engines.has(job.engine))return false;
  if(query.names.size&&![...query.names].some(value=>String(job.name).toLowerCase().includes(value)))return false;
  if(query.ids.size&&![...query.ids].some(value=>String(job.id).toLowerCase().startsWith(value)))return false;
  if(query.created&&!CREATED_TESTS[query.created.op](String(job.createdAt||'').slice(0,10),query.created.day))return false;
  return true;
}
/* The first line of a failed task's error, so the list can say why it failed
   without opening it. Without an error the task reports that the engine gave none. */
function jobFailureLine(job){return (String(job.error||'').split(/\r?\n/).map(line=>line.trim()).find(Boolean)||'引擎未返回错误详情').replace(/\s+/g,' ');}
function jobFailureText(job){const line=jobFailureLine(job);return line==='引擎未返回错误详情'?line:failureText(line);}
/* The engine reports failures in short English sentences. Known ones are shown in
   Chinese; the stored text stays untouched and is kept on hover and in the logs. */
const failurePhrases=[
 [/^Prediction executable exited with status (-?\d+)\. See (.+)\.$/,(_,code,log)=>`预测程序异常退出（退出码 ${code}），详情见日志 ${log}。`],
 [/^([A-Za-z0-9 ]+) is not configured with an installed executable\. No prediction was run\.$/,(_,engine)=>`${engine.trim()} 引擎尚未配置可执行程序，未执行预测。`],
 [/^Executable finished without a supported prediction structure in its output directory\.$/,()=>'程序已结束，但输出目录中没有可识别的预测结构。'],
 [/^Output contains more than 10,000 files; narrow the configured output directory\.$/,()=>'输出目录的文件超过 10,000 个，请缩小配置的输出目录范围。'],
 [/^GPU group configuration changed while jobs hold devices\. Restart workers to reconfigure\.$/,()=>'任务占用设备期间 GPU 分组配置发生了变化，请重启工作进程后再试。'],
 [/^Prediction output protein chains do not match submitted sequences\./,()=>'预测输出的蛋白链与提交的序列不一致，这份结果未被采纳。']
];
function failureText(text){const value=String(text||'');for(const [pattern,translate] of failurePhrases){const match=value.match(pattern);if(match)return translate(...match);}return value;}
/* The searchable text of a job: name, id, engine, the Chinese status label and
   the failure reason, so tasks that failed the same way can be found together. */
function jobSearchText(job){return `${job.name} ${job.id} ${job.engine} ${engineNames[job.engine]||''} ${job.status} ${statusLabels[job.status]||''} ${job.status==='failed'?`${jobFailureLine(job)} ${jobFailureText(job)}`:''}`.toLowerCase();}
const statusFilters=new Set(['running','queued','completed','failed','cancelled']);
/* Status counts are facet counts: they describe the jobs the search leaves,
   whatever status is selected, so the reader sees which statuses a search has. */
function jobFilterCounts(){
 const query=jobQuery();
 const scoped=state.jobs.filter(job=>jobMatchesQuery(job,query));
 const counts={all:scoped.length,favorite:scoped.filter(job=>job.favorite).length};for(const job of scoped)counts[job.status]=(counts[job.status]||0)+1;return counts;
}
function updateJobFilterCounts(){const filter=$('#job-filter');if(!filter)return;const counts=jobFilterCounts();for(const option of filter.options){const base=option.dataset.label||option.textContent.replace(/（\d+）$/,'');option.dataset.label=base;option.textContent=`${base}（${counts[option.value]||0}）`;}}
let jobSelection=new Set();
let lastTick=null;
// Bulk selection (Gmail, Linear and file managers): tick rows or the header box,
// then act once on everything ticked. Ticks stay on tasks hidden by the search
// and drop off tasks that no longer exist.
// The stop action in the selection bar covers the selected tasks that are still
// running or queued and not already stopping; finished ones are left alone.
const bulkStoppable=()=>[...jobSelection].filter(id=>{const job=state.jobs.find(item=>item.id===id);return job&&(job.status==='running'||job.status==='queued')&&!job.cancelRequested;});
// Side-by-side view of the first 4 ticked tasks, as MLflow's compare-runs table lays the
// metrics of several runs in one grid. The best of each confidence score is
// marked; nothing is fetched, the list already holds these numbers.
const JOB_COMPARE_LIMIT=4;
let jobCompareOpen=false;
function jobComparePanel(){
  const ticked=[...jobSelection],jobs=ticked.slice(0,JOB_COMPARE_LIMIT).map(id=>state.jobs.find(job=>job.id===id)).filter(Boolean);
  if(!jobCompareOpen||jobs.length<2)return '';
  const done=jobs.filter(job=>job.status==='completed');
  const values=key=>done.map(job=>Number(job.result?.[key])).filter(Number.isFinite);
  const best=key=>{const found=values(key);return found.length?Math.max(...found):undefined;};
  const score=(job,key,top)=>{
    const value=job.result?.[key];
    if(job.status!=='completed'||!Number.isFinite(value))return '<td class="muted">—</td>';
    return `<td class="mono${value===top?' job-compare-best':''}">${value.toFixed(key==='meanPlddt'?1:2)}${value===top?'<span class="subtle"> 最高</span>':''}</td>`;
  };
  const dash='<span class="muted">—</span>';
  const rows=[
    ['状态',job=>statusPill(job.status)],
    ['引擎',job=>escapeHTML(engineNames[job.engine]||job.engine)],
    ['序列长度',job=>{const n=job.result?.sequenceLength||(job.chains||[]).reduce((sum,chain)=>sum+String(chain.sequence||'').length,0);return n?escapeHTML(n):dash;}],
    ['平均 pLDDT',null,'meanPlddt'],['pTM',null,'ptm'],['ipTM',null,'iptm'],
    ['用时',job=>{const seconds=jobDurationSeconds(job);return Number.isFinite(seconds)?formatDuration(seconds*1000):dash;}],
    ['创建时间',job=>escapeHTML(timeLabel(job.createdAt))],
    ['失败原因',job=>job.status==='failed'?escapeHTML(jobFailureLine(job)):dash]
  ];
  return `<section class="panel job-compare" aria-label="所选任务对比"><div class="panel-heading"><h3>${ticked.length>jobs.length?`对比最先勾选的 ${jobs.length} 个任务（已选 ${ticked.length} 个，一次最多对比 ${JOB_COMPARE_LIMIT} 个）`:'对比所选任务'}</h3><button type="button" class="text-button" data-compare-close>收起</button></div>${jobs.length>2?'<p class="subtle job-compare-hint">表格可左右滑动，查看其余任务</p>':''}<div class="table-scroll"><table><thead><tr><th scope="col">指标</th>// Each column head opens its task, as the title of a compare-runs row opens the run.
    ${jobs.map(job=>`<th scope="col"><a class="job-compare-open" href="#job/${encodeURIComponent(job.id)}">${escapeHTML(job.name)} <span aria-hidden="true">↗</span></a></th>`).join('')}</tr></thead><tbody>${rows.map(([label,render,key])=>`<tr><th scope="row">${label}</th>${jobs.map(job=>key?score(job,key,best(key)):`<td>${render(job)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
}
function bulkSelectionBar(){
  const count=jobSelection.size,running=bulkStoppable().filter(id=>state.jobs.find(job=>job.id===id).status==='running').length,queued=bulkStoppable().length-running;
  return count?`<div class="jobs-bulk" role="region" aria-label="已选任务"><span>已选 ${count} 个任务</span>${running+queued?`<button type="button" class="text-button" data-bulk-cancel>停止所选</button>`:''}<button type="button" class="text-button" data-bulk-delete>删除所选</button>${count>=2?`<button type="button" class="text-button" data-bulk-compare aria-pressed="${jobCompareOpen}"${count>JOB_COMPARE_LIMIT?' title="一次最多对比 4 个：显示最先勾选的 4 个"':''}>对比所选</button>`:''}<button type="button" class="text-button" data-bulk-clear>取消选择</button></div>`:'';
}
function refreshJobsTable() {
  const root=$('#jobs-table-container');if(!root)return;
  jobSelection=new Set([...jobSelection].filter(id=>state.jobs.some(job=>job.id===id)));
  const active=document.activeElement,moreFocused=active?.matches?.('[data-jobs-more]'),activeRow=active?.matches?.('#jobs-table-container tr[data-job-id]')?active:null,focusedId=active?.closest('[data-job-id]')?.dataset.jobId,focusedSort=active?.closest('[data-jobs-sort]')?.dataset.jobsSort;
  // The action that had focus is named by its data attribute, so it can be refocused after the redraw.
  const focusedAction=active?.matches?.('#jobs-table-container .row-action')?Object.entries(active.dataset).find(([key])=>key.endsWith('Row')):null;
  const scroll=root.querySelector('.table-scroll')?.scrollLeft||0;
  root.innerHTML=renderJobsTable(sortedJobsForTable(filteredJobs()),'全部实验');hydrateIcons(root);
  root.querySelector('[data-clear-job-filters]')?.addEventListener('click',clearJobFilters);
  root.querySelector('[data-jobs-more]')?.addEventListener('click',showMoreJobs);
  root.querySelector('[data-empty-new-job]')?.addEventListener('click',openJobDialog);
  updateJobFilterCounts();
  const status=$('#jobs-result-status');if(status){const active=!!state.search.trim()||state.filter!=='all';const rows=root.querySelectorAll('tbody tr[data-job-id]').length,hidden=filteredJobs().length-rows;status.textContent=(active?'筛选结果：':'任务列表：')+(hidden>0?`前 ${rows} 个，共 ${filteredJobs().length} 个任务`:`${rows} 个任务`);}
  root.querySelectorAll('[data-job-id]').forEach(el=>listenOnce(el,'click',event=>{if(!event.target.closest('.job-rename,.job-delete-confirm,.job-cancel-confirm'))selectJob(el.dataset.jobId);}));
  root.querySelectorAll('[data-rename-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();renameJob(el);}));
  root.querySelectorAll('[data-delete-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();confirmJobDelete(el);}));
  root.querySelectorAll('[data-cancel-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();confirmJobCancel(el);}));
  root.querySelectorAll('[data-favorite-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();toggleFavorite(el);}));
  root.querySelectorAll('[data-select-job]').forEach(el=>{
    // Shift-click ticks the rows from the last one ticked to this one, as in mail and file managers.
    el.addEventListener('click',event=>{event.stopPropagation();el.dataset.range=event.shiftKey?'1':'';});
    el.addEventListener('change',()=>{
      const order=sortedJobsForTable(filteredJobs()).map(job=>job.id),index=order.indexOf(el.dataset.selectJob);
      const from=el.dataset.range&&lastTick!=null?Math.min(index,lastTick):index,to=el.dataset.range&&lastTick!=null?Math.max(index,lastTick):index;
      const next=new Set(jobSelection);
      order.slice(from,to+1).forEach(id=>{if(el.checked)next.add(id);else next.delete(id);});
      jobSelection=next;if(!el.dataset.range)lastTick=index;refreshJobsTable();
    });
  });
  const all=root.querySelector('#jobs-select-all'),listed=filteredJobs().map(job=>job.id);
  if(all){
    const ticked=listed.filter(id=>jobSelection.has(id)).length;
    all.checked=listed.length>0&&ticked===listed.length;all.indeterminate=ticked>0&&!all.checked;
    all.addEventListener('change',()=>{const next=new Set(jobSelection);listed.forEach(id=>{if(all.checked)next.add(id);else next.delete(id);});jobSelection=next;refreshJobsTable();});
  }
  root.querySelector('[data-bulk-compare]')?.addEventListener('click',()=>{jobCompareOpen=!jobCompareOpen;refreshJobsTable();root.querySelector('[data-bulk-compare]')?.focus();});
  root.querySelector('[data-compare-close]')?.addEventListener('click',()=>{jobCompareOpen=false;refreshJobsTable();root.querySelector('[data-bulk-compare]')?.focus();});
  root.querySelector('[data-bulk-clear]')?.addEventListener('click',()=>{jobSelection=new Set();jobCompareOpen=false;refreshJobsTable();root.querySelector('#jobs-select-all')?.focus();});
  root.querySelector('[data-bulk-delete]')?.addEventListener('click',event=>confirmBulkDelete(event.currentTarget));
  root.querySelector('[data-bulk-cancel]')?.addEventListener('click',event=>confirmBulkCancel(event.currentTarget));
  $('#export-jobs')?.addEventListener('click',()=>downloadJSON(filteredJobs(),'foldspace-filtered-jobs.json'));
  $('#export-jobs-csv')?.addEventListener('click',()=>downloadCSV(jobsCsv(filteredJobs()),'foldspace-filtered-jobs.csv'));
  const table=root.querySelector('.table-scroll');if(table)table.scrollLeft=scroll;
  if(focusedId){const row=[...root.querySelectorAll('[data-job-id]')].find(el=>el.dataset.jobId===focusedId);
    if(activeRow&&row){root.querySelectorAll('tr[data-job-id]').forEach(item=>item.setAttribute('tabindex',item===row?'0':'-1'));row.focus({preventScroll:true});}
    else{
      const again=focusedAction?row?.querySelector(`[data-${focusedAction[0].replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())}="${CSS.escape(focusedAction[1])}"]`):null;
      (again||row?.querySelector('.row-action:not([hidden])')||row?.querySelector('button'))?.focus({preventScroll:true});
    }}
  else if(focusedSort)root.querySelector(`[data-jobs-sort="${focusedSort}"]`)?.focus({preventScroll:true});
  else if(moreFocused)root.querySelector('[data-jobs-more]')?.focus({preventScroll:true});
}
function showMoreJobs(){jobsShown+=JOBS_PAGE;refreshJobsTable();}
// Saved views: a name for a search, filter and sort that is used again, as
// Linear's views and Gmail's saved searches do. A view stores the list part of
// the address, so applying it is the same as opening a shared address.
const JOB_VIEWS_KEY='foldspace.jobViews',JOB_VIEWS_LIMIT=20;
function readJobViews() {try{const value=JSON.parse(localStorage.getItem(JOB_VIEWS_KEY)||'[]');return Array.isArray(value)?value.filter(item=>item&&typeof item.name==='string'&&typeof item.query==='string').slice(0,JOB_VIEWS_LIMIT):[];}catch{return [];}}
function writeJobViews(views) {try{localStorage.setItem(JOB_VIEWS_KEY,JSON.stringify(views));return true;}catch{return false;}}
function jobViewQuery() {return jobsListHash().slice('jobs?'.length);}
function jobViewsHtml() {
  const views=readJobViews(),current=jobViewQuery();
  return views.map((view,index)=>{const active=view.query===current,label=escapeHTML(view.name);return `<span class="view-chip${active?' is-active':''}"><button type="button" class="view-chip-apply" data-job-view="${index}" aria-pressed="${active}" title="打开这个视图">${label}</button><button type="button" class="view-chip-remove" data-job-view-remove="${index}" aria-label="删除视图 ${label}" title="删除视图">×</button></span>`;}).join('')+
    `<button type="button" class="text-button" id="save-job-view"${views.length>=JOB_VIEWS_LIMIT?' disabled title="最多保存 20 个视图"':!current?' disabled title="先搜索、筛选或排序，再保存为视图"':''}>保存当前视图</button>`;
}
function renderJobViews() {const host=document.querySelector('.job-views');if(host)host.innerHTML=jobViewsHtml();}
function saveJobView(button) {
  if(!button||button.disabled)return;
  const group=document.createElement('span');group.className='job-view-save';group.setAttribute('role','group');group.setAttribute('aria-label','保存视图');
  group.innerHTML=`<input type="text" class="job-view-name" aria-label="视图名称" maxlength="40" placeholder="视图名称，例如：失败的预测"><button type="button" class="text-button" data-view-save>保存</button><button type="button" class="text-button" data-view-keep>取消</button>`;
  button.hidden=true;button.after(group);group.querySelector('input').focus();
}
function finishJobView(save) {
  const group=document.querySelector('.job-view-save');if(!group)return;
  const input=group.querySelector('input'),name=input.value.trim(),button=document.querySelector('#save-job-view');
  const again=()=>{group.remove();if(button)button.hidden=false;};
  if(!save){again();button?.focus();return;}
  if(!name){input.setAttribute('aria-invalid','true');input.placeholder='请输入视图名称';input.focus();return;}
  const views=readJobViews();
  if(views.length>=JOB_VIEWS_LIMIT){toast('最多保存 20 个视图，请先删除不用的视图。',true);input.focus();return;}
  if(!writeJobViews([...views,{name,query:jobViewQuery()}])){toast('视图未能保存，请重试。',true);input.focus();return;}
  renderJobViews();toast(`已保存视图「${name}」`);
  document.querySelectorAll('.job-views [data-job-view]')[views.length]?.focus({preventScroll:true});
}
function applyJobView(index) {
  const view=readJobViews()[index];if(!view)return;
  const next='jobs?'+view.query;if('#'+next!==location.hash)location.hash=next;
}
function removeJobView(index) {
  const views=readJobViews();if(!views[index])return;
  if(!writeJobViews(views.filter((_,i)=>i!==index))){toast('视图未能删除，请重试。',true);return;}
  renderJobViews();
  const chips=[...document.querySelectorAll('.job-views [data-job-view]')];
  (chips[Math.min(index,chips.length-1)]||document.querySelector('#save-job-view'))?.focus({preventScroll:true});
}
let jobViewsBound=false;
function bindJobViews() {
  if(jobViewsBound)return;jobViewsBound=true;
  document.addEventListener('keydown',event=>{
    if(!event.target.closest?.('.job-view-save'))return;
    if(event.key==='Enter'&&!event.isComposing){event.preventDefault();finishJobView(true);}
    else if(event.key==='Escape'){event.preventDefault();finishJobView(false);}
  });
  // The row is redrawn with the list state, so its buttons are handled by delegation.
  document.addEventListener('click',event=>{
    const saveButton=event.target.closest('#save-job-view');if(saveButton){saveJobView(saveButton);return;}
    const remove=event.target.closest('[data-job-view-remove]');if(remove){removeJobView(Number(remove.dataset.jobViewRemove));return;}
    const chip=event.target.closest('[data-job-view]');if(chip){applyJobView(Number(chip.dataset.jobView));return;}
    if(event.target.closest('[data-view-save]'))finishJobView(true);
    else if(event.target.closest('[data-view-keep]'))finishJobView(false);
  });
}
function clearJobFilters(){state.search='';state.filter='all';const search=$('#job-search'),filter=$('#job-filter');if(search)search.value='';if(filter)filter.value='all';refreshJobsTable();syncJobsListHash(false);refreshJobViews();search?.focus();}
function renderJobs() {const jobs=sortedJobsForTable(filteredJobs());return `<div class="toolbar"><div class="search-input">${icon('search')}<input id="job-search" type="search" autocomplete="off" placeholder="搜索任务名称、ID、引擎、状态或失败原因" title="多个关键词用空格分隔；status:failed、engine:alphafold3、created:>2026-01-01 可限定字段；按 / 聚焦，按 Esc 清空" value="${escapeHTML(state.search)}" aria-label="搜索任务"></div><select id="job-filter" aria-label="筛选任务状态">${(()=>{const counts=jobFilterCounts();return [['all','全部状态'],['favorite','已收藏'],['running','运行中'],['queued','排队中'],['completed','已完成'],['failed','失败'],['cancelled','已取消']].map(([k,v])=>`<option value="${k}" data-label="${v}" ${state.filter===k?'selected':''}>${v}（${counts[k]||0}）</option>`).join('');})()}</select></div><div class="job-views" role="group" aria-label="已保存的视图">${jobViewsHtml()}</div><div id="jobs-table-container">${renderJobsTable(jobs,'全部实验')}</div><p id="jobs-result-status" class="sr-only" role="status"></p><div class="section-note" style="margin-top:16px">点击任务可查看结构、参数和日志。失败或取消的任务可以重新提交，已完成的结果可独立下载；点击星标可收藏常用任务，在“已收藏”中集中查看；勾选任务可批量删除。方向键在任务间移动，回车打开任务，空格勾选。任务较多时列表先显示前 50 个，点“显示更多”继续展开。运行中或排队中的任务可点行尾的停止按钮取消。</div>`;}
function renderChainReuseArchitecture(){
  const blocks=[['32','48','168','68','固定靶标 T','精确链缓存 · 搜索一次','shared'],['32','150','168','68','候选 B₁ … Bₙ','缺失的链分别准备',''],['294','30','234','48','T + B₁','独立完整输入',''],['294','106','234','48','T + B₂','独立完整输入',''],['294','182','234','48','T + Bₙ','独立完整输入',''],['646','76','246','108','常驻 GPU 执行池','每个组合独立特征化与推理','execution']];
  return `<section class="panel chain-architecture"><div class="panel-heading"><h3>${icon('layers')}固定靶标的输入复用</h3><span class="subtle">AF3 自动准备 · 机制示意</span></div><div class="chain-architecture-canvas"><svg viewBox="0 0 930 264" role="img" aria-label="固定靶标链搜索一次，与不同候选组装完整输入后分别提交常驻GPU执行池。"><defs><marker id="chain-flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="currentColor"/></marker></defs><g class="chain-diagram-path"><path d="M200 82H242V54H294M242 82V130H294M242 130V206H294"/><path d="M200 184H265V64H294M265 140H294M265 184V216H294"/><path d="M528 54H584V105H646M528 130H646M528 206H584V155H646"/></g>${blocks.map(([x,y,w,h,title,note,kind])=>`<g class="chain-diagram-block ${kind}" transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="12"/><text x="16" y="${kind==='execution'?38:25}" class="chain-diagram-title">${title}</text><text x="16" y="${kind==='execution'?64:43}" class="chain-diagram-note">${note}</text>${kind==='execution'?'<text x="16" y="85" class="chain-diagram-note">本地 / 阿里云兼容节点领取批次</text>':''}</g>`).join('')}</svg></div><div class="chain-architecture-foot"><p><strong>N+1 个唯一链搜索身份 → N 个完整组合预测。</strong> 原始 MSA 与模板按版本复用，完整复合物重新完成配对。共享链等待时释放准备槽位，独立候选继续流动；批次详情展示 MSA 深度、覆盖率和首次准备程序耗时。</p><a href="https://github.com/google-deepmind/alphafold3/blob/v3.0.4/docs/performance.md" target="_blank" rel="noreferrer">AF3 官方依据 ↗</a></div></section>`;
}
function renderMSASearchArchitecture(){
  const steps=[
    ['01 · 搜索','MMseqs2 搜索','本地 ColabFold 搜索 UniRef30 与环境库，生成单链未配对 A3M。GPU 模式仅在此段持有搜索设备。','CPU / GPU 可选'],
    ['02 · CPU 收尾','补齐配对与模板','按所选策略搜索原生 UniProt 配对候选，并用未配对 MSA 搜索 AF3 模板。此段释放搜索 GPU。','配对与模板可独立配置'],
    ['03 · AF3 输入','校验并组装完整输入','核对 query、对齐宽度和链身份，分别保存 unpairedMsa、pairedMsa 与 templates，再组合复合物。','链缓存 · MSA QC'],
    ['04 · 预测','进入常驻预测执行池','已准备制品分发给本地或阿里云 GPU worker，完整目标特征化与推理沿用既有流程。','就绪队列 · 逐项恢复']
  ];
  return `<section class="panel msa-search-architecture"><div class="panel-heading"><h3>${icon('search')}MSA 搜索加速路径</h3><span class="subtle">两段执行 · 策略示意</span></div><p class="msa-search-intro">搜索后端由数据库配置绑定。未配对搜索、配对候选与模板分别记录，策略随批次保存。</p><ol class="msa-search-flow">${steps.map(([id,title,note,tag])=>`<li><span class="msa-search-stage">${id}</span><h4>${title}</h4><p>${note}</p><span class="msa-search-device">${tag}</span></li>`).join('')}</ol><div class="msa-search-foot"><p>GPU 搜索使用独立设备组，并与同节点推理进程共享设备锁。共享链或设备繁忙时暂缓目标，其他任务继续流动。</p><button class="button button-secondary" data-goto="databases">查看数据库策略 ${icon('arrow')}</button></div></section>`;
}
function renderPipeline() {
  const resident=state.system.pipeline?.predictionMode==='workers';
  const nodes=[
    ['01','流式录入与持久任务账本','FASTA / JSONL 每 100 项写入一次，targetId 保证重传幂等。批次封存与逐项状态独立记录。','campaigns.sqlite3 · streaming · idempotency','file'],
    ['02','数据库预检与两层准备缓存','AF3 先查整目标，再复用相同链的 MSA / 模板。共享链繁忙时先搜索其他链，依赖暂缓时释放准备槽位，再组装完整输入。','whole target → chain cache → assembly','search'],
    ['03',resident?'可校验传输与常驻批次':'有界就绪缓冲与 GPU 执行',resident?'本地 / 阿里云节点领取兼容参数和长度桶的多目标批次，校验下载准备包，同一模型进程连续执行。':'准备中与就绪项达到水位即停止继续取准备任务。GPU 执行池消费就绪数据，CPU 搜索不占用 GPU 租约。',resident?'SHA-256 · resident model · batch pull':'backpressure · GPU groups · prediction','cpu'],
    ['04','逐项验证与交付','预测适配器读取结构与置信度，独立验证池核对输出序列和结果路径。结果文件留在独立目录，账本只保存元数据和已发布指针。','mmCIF / PDB · pLDDT · PAE','chart'],
    ['05','恢复与取消',resident?'每个目标独立回传并校验发布。节点失联后回收尚未提交的租约，已交付目标保留；新会话撤销旧进程发布权。':'每次执行有租期和令牌。过期或重启后从可恢复阶段继续；旧进程无法覆盖新的正式结果。','lease · attempt fencing · durable state','shield'],
    ['06','批次任务分页','查看各阶段积压、筛选失败目标，分页读取列表。完成的任意目标可进入三维结构工作台。','stage counts · pagination · 3Dmol.js','molecule']
  ];
  return `<div class="architecture-flow">${nodes.map((n,i)=>`<section class="architecture-node ${i===2?'dark':''}"><div class="number">${n[0]} / ${icon(n[4])}</div><h3>${n[1]}</h3><p>${n[2]}</p><div class="tech">${n[3]}</div></section>`).join('')}</div><section class="panel pipeline-detail"><h3 style="font-size:15px;font-weight:500">CPU 与 GPU 各自消费任务，多个目标同时流动</h3><p class="section-note">批次调度器在一个控制节点运行。AF3 使用原生 data pipeline / inference 拆分，ColabFold 使用本地搜索 → A3M → 预测；AF2 当前通过原有完整任务运行器执行。AF3 的 GPU 阶段仍包含原生 featurisation。预测执行槽可绑定显式 GPU 组，实际多卡计算能力取决于模型运行器。</p><p class="section-note">${resident?'当前使用常驻节点模式：AF3 原生 ModelRunner 与权重跨目标、跨批次复用。准备包下发和结果包回收通过认证 HTTP(S) 传输，逐项校验 SHA-256 与租约后进入验证队列。节点运行时、PID、初始化次数、传输与恢复记录可在混合云页面查看。':'当前使用 legacy 模式，每个目标启动独立预测进程。启用 workers 模式后可接入常驻 AF3 节点；ColabFold 保留原有 staged 运行器。'}</p><div class="task-actions"><button class="button button-soft" data-goto="campaigns">打开批次管线 ${icon('arrow')}</button><button class="button button-secondary" data-goto="databases">检查数据库 ${icon('search')}</button><button class="button button-secondary" data-goto="cluster">混合云执行 ${icon('server')}</button><button class="button button-secondary" data-goto="storage">存储与缓存 ${icon('layers')}</button><button class="button button-secondary" data-goto="sources">查看实现依据 ${icon('book')}</button></div></section>${renderMSASearchArchitecture()}${renderChainReuseArchitecture()}`;
}

function renderSources() {const items=state.sources.length?state.sources:[{title:'AlphaFold 2',url:'https://github.com/google-deepmind/alphafold',description:'官方推理流程、FASTA 输入与模型输出。',category:'OFFICIAL IMPLEMENTATION'},{title:'AlphaFold 3',url:'https://github.com/google-deepmind/alphafold3',description:'多组分输入、分阶段执行及结构与置信度输出。',category:'OFFICIAL IMPLEMENTATION'},{title:'ColabFold',url:'https://github.com/sokrypton/ColabFold',description:'基于 MMseqs2 的搜索与批量蛋白结构预测实现。',category:'BATCH PREDICTION'},{title:'nf-core / proteinfold',url:'https://nf-co.re/proteinfold',description:'可复现的工作流与集群批处理编排参考。',category:'WORKFLOW'},{title:'3Dmol.js',url:'https://3dmol.org/',description:'本项目实际使用的 WebGL 三维分子可视化库。',category:'VISUALIZATION'},{title:'AlphaFold Protein Structure Database',url:'https://alphafold.ebi.ac.uk/entry/P0CG47',description:'默认参考示例的真实结构、pLDDT 与 PAE 来源。',category:'REFERENCE DATA'}];const card=item=>`<article class="panel source-card"><h3>${escapeHTML(item.title||item.name||'研究来源')}</h3><p>${escapeHTML(item.description||item.supports||item.summary||'官方实现与技术文档，具体采用方式见 docs/research.md。')}</p><a class="source-link" href="${escapeHTML(/^https?:\/\//.test(item.url||'')?item.url:'#')}" target="_blank" rel="noreferrer">查看原始来源 ↗</a></article>`;
   const list=window.SourcesView?window.SourcesView.layout(items,card):`<div class="source-grid">${items.map(card).join('')}</div>`;
  return `${list}<p class="section-note" style="margin-top:20px">资料核查日期：2026-10-23。项目中的研究说明记录了方案取舍、版本与代码 / 权重许可。原始预测的模型版本由结果来源或任务清单保留。</p>`;}
function renderEnvironment() {const workerMode=state.system.pipeline?.predictionMode==='workers';if(workerMode){const capabilities=state.system.pipeline?.capabilities||[];return `<section class="panel config-note" style="margin-top:0;margin-bottom:20px"><strong>常驻节点模式 · 控制面负责搜索与验证，GPU 节点负责模型执行</strong><p>在批次管线提交目标，选择本地、阿里云或共同执行。真实节点及其模型版本、GPU 设备、输入长度上限、PID 与模型初始化次数在混合云页面查看。</p><button class="button button-soft" data-goto="cluster">查看常驻节点 ${icon('server')}</button></section><div class="environment-grid">${capabilities.map(engine=>`<section class="panel environment-card"><div class="environment-top"><h3>${escapeHTML(engineNames[engine.engine]||engine.engine)}</h3><span class="status-pill ${engine.available?'completed':'queued'}"><i></i>${engine.available?'准备能力可用':'此模式未就绪'}</span></div><p>${escapeHTML(engine.engine==='reference'?'公开结果回放，验证实际网络传输与常驻进程，不执行新结构预测。':engine.engine==='alphafold3'?'控制节点运行 CPU 准备；已准备输入交给支持同一模型配置的常驻 GPU 节点。':engine.diagnostics?.join(' ')||'保留原有 legacy 运行器。')}</p><code>${escapeHTML(engine.executionMode||'—')}</code></section>`).join('')}</div>`;}const engines=state.engines.length?state.engines.map(engine=>workerMode&&engine.id!=='reference'?{...engine,available:false,description:'常驻节点模式通过批次管线提交真实模型任务。'}:engine):[{id:'reference',name:'公开结构回放',available:true,description:'读取随项目提供的公开结构与真实分析数据。'}];return `<div class="environment-grid">${engines.map(engine=>`<section class="panel environment-card"><div class="environment-top"><h3>${escapeHTML(engineNames[engine.id]||engine.name||engine.id)}</h3><span class="status-pill ${engine.available?'completed':'queued'}"><i></i>${engine.available?'可用':'待配置'}</span></div><p>${escapeHTML(engine.description||engine.reason||'通过配置外部运行器连接该预测环境。')}</p><code>${escapeHTML(engine.environmentVariable||engine.envVar||({alphafold2:'PROTEIN_STUDIO_ALPHAFOLD2_COMMAND',alphafold3:'PROTEIN_STUDIO_ALPHAFOLD3_COMMAND',colabfold:'PROTEIN_STUDIO_COLABFOLD_COMMAND',reference:'随项目提供 · 无需 GPU'}[engine.id]||engine.id))}</code></section>`).join('')}</div><section class="panel config-note"><strong>接入真实 GPU 推理</strong><p>在启动服务前配置对应引擎的命令 JSON 数组，连接已经安装好权重、数据库及依赖的模型环境。示例位于 <code>config/engines.example.json</code>，部署方法见 <code>docs/deployment.md</code>。</p><p>本机状态：${escapeHTML(state.system.gpu_available?'已检测到 '+(state.system.gpus?.length||0)+' 张 NVIDIA GPU':'本机未检测到 NVIDIA GPU，真实推理可连接外部运行环境')}。已配置的命令是否能完成预测，将由任务执行和退出状态验证。</p><div class="task-actions"><button class="button button-soft" id="refresh-environment">${icon('rotate')}重新检测</button><button class="button button-secondary" data-goto="pipeline">查看执行管线</button></div></section>`;}

async function loadStructure() {
  const id=state.job?.id;if(!id||!state.job.result)return;const container=$('#molecule-viewer');if(!container)return;
  try {
    if(!window.$3Dmol)throw new Error('三维渲染库未能载入，请检查 web/vendor/3Dmol-min.js');
    const info=viewerModelInfo();
    const response=await fetch(appUrl(info.url));if(!response.ok)throw new Error('结构文件读取失败');const text=await response.text();
    if(state.job?.id!==id||state.view!=='studio'||!container.isConnected||viewerModelInfo().url!==info.url)return;
    const format=info.format;
    const viewer=window.$3Dmol.createViewer(container,{backgroundColor:state.light?'#edf1e9':'#102a34',antialias:true,cartoonQuality:8});state.viewer=viewer;
    viewer.addModel(text,format==='mmcif'?'cif':format);applyViewerStyle();viewer.zoomTo();viewer.zoom(1.07);viewer.rotate(15,'y');viewer.rotate(-12,'x');viewer.render();if(state.spinning)viewer.spin('y',.3);
    viewer.setClickable({},true,atom=>selectAtom(atom));viewer.render();$('#viewer-loading')?.classList.add('hidden');window.SampleAgreement?.restore();window.InterfaceBonds?.redraw();window.InterfaceArea?.redraw();window.InterfaceOverview?.redraw();window.Clash?.redraw();
    window.Ligands?.redraw();
    window.Helix?.redraw();
  window.Sasa?.redraw();
  window.Contact?.redraw();
  window.Cavity?.redraw();
  window.SSBond?.redraw();
  window.Domains?.redraw();
  window.Rama?.redraw();
    window.Sasa?.redraw();
  window.Contact?.redraw();
  window.Cavity?.redraw();
  window.SSBond?.redraw();
  window.Domains?.redraw();
  window.Rama?.redraw();
    state.modelCurve=info.index>0?bFactorResidueCurve():null;
    if(info.index>0){const panel=document.querySelector('.analysis-panel:not(.pae-panel)');if(panel)panel.outerHTML=renderConfidence(state.job.result);}
    const observer=new ResizeObserver(()=>{if(container.isConnected&&state.viewer===viewer){viewer.resize();viewer.render();}else observer.disconnect();});observer.observe(container);
  } catch(error) {if($('#viewer-loading'))$('#viewer-loading').innerHTML=`<span>${escapeHTML(error.message)}</span>`;}
}
function residueConfidenceColorer(residues) {
  const missingColor='#8e9ca6', values=new Map(), insertions=new Map();
  const part=value=>{const text=String(value??'').trim();return text==='.'||text==='?'?'':text;};
  const identity=(chain,number,insertion)=>{
    if(number===null||number===undefined||number==='')return null;
    const position=Number(number);if(!Number.isInteger(position))return null;
    return [part(chain)||'A',position,part(insertion)];
  };
  for(const residue of residues){
    const id=identity(residue.chain,residue.residueNumber,residue.insertionCode);if(!id)continue;
    const key=JSON.stringify(id),base=JSON.stringify(id.slice(0,2));
    if(!insertions.has(base))insertions.set(base,new Set());insertions.get(base).add(id[2]);
    const value=Number.isFinite(residue.plddt)&&residue.plddt>=0&&residue.plddt<=100?residue.plddt:null;
    // Conflicting residue identities are unknown, never borrowed from another chain.
    values.set(key,values.has(key)&&values.get(key)!==value?null:value);
  }
  return atom=>{
    const id=identity(atom.chain,atom.resi,atom.icode);if(!id)return missingColor;
    // The bundled text-mmCIF parser can omit insertion codes. Do not color an
    // ambiguous insertion group using the confidence of its uninserted residue.
    if(atom.icode==null&&(insertions.get(JSON.stringify(id.slice(0,2)))?.size||0)>1)return missingColor;
    const value=values.get(JSON.stringify(id));
    return Number.isFinite(value)?confidenceColor(value):missingColor;
  };
}
function bFactorConfidenceColorer() {
  // Non-primary ranked models: AF2/ColabFold/AF3 write per-residue pLDDT into the
  // B-factor column of ranked structure files. A file without usable factors
  // (all-zero or absent B values) returns null and falls back to chain coloring.
  const atoms=state.viewer?.getModel()?.selectedAtoms?.({})||[];
  const factors=atoms.map(atom=>Number(atom.b)).filter(Number.isFinite);
  if(!factors.length||!factors.some(value=>value>0&&value<=100))return null;
  return atom=>{const value=Number(atom.b);return Number.isFinite(value)&&value>0&&value<=100?confidenceColor(value):'#8e9ca6';};
}
function lowConfidenceSelection(threshold) {
  // Selection groups for low-confidence display modes (AF DB FAQ: pLDDT < 50
  // regions are often unstructured and must not be interpreted; PDBe-KB dims
  // < 70; PyMOL users hide b < 50). Ranked samples read the B-factor column,
  // the primary model maps residue pLDDT by the colorer's identity rules.
  // Returns null when no per-residue confidence maps to atoms, or when the
  // subset would cover every atom — a blanked view hides rather than informs.
  const groups=new Map();let scored=0;
  const add=(chain,resi)=>{const key=String(chain??'').trim()||'A';if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(Number(resi));};
  if(viewerModelInfo().index>0){
    const atoms=state.viewer?.getModel()?.selectedAtoms?.({})||[];
    for(const atom of atoms){
      const value=Number(atom.b);
      if(!(value>0&&value<=100))continue;
      scored++;if(value<threshold)add(atom.chain,atom.resi);
    }
  } else {
    if(!getPlddt().length)return null;
    for(const residue of getResidues()){
      const value=residue.plddt;
      if(!(Number.isFinite(value)&&value>=0&&value<=100))continue;
      scored++;
      const number=Number(residue.residueNumber);
      if(Number.isInteger(number)&&value<threshold)add(residue.chain,number);
    }
  }
  const low=[...groups.values()].reduce((sum,set)=>sum+set.size,0);
  if(!groups.size||!scored||low>=scored)return null;
  return [...groups].map(([chain,set])=>({chain,resi:[...set]}));
}
function interfaceContactSelection() {
  // Interface residues for the viewer highlight (PyMOL "show sticks, byres
  // … within N of" convention: interface residues drawn as accent sticks).
  // The backend already computed the confident-contact sets under the AFDB
  // PAE<10 A + C-alpha<15 A pair convention; the client only renders those
  // ranges, never re-derives distances. Primary model only - contact ranges
  // index the top model's residues, and ranked samples are other structures.
  if(viewerModelInfo().index>0)return null;
  const list=state.job?.result?.interfaceContacts;
  if(!Array.isArray(list)||!list.length)return null;
  const groups=new Map(),residues=getResidues();
  for(const pair of list){
    for(const range of [...(pair.resA||[]),...(pair.resB||[])]){
      if(!Array.isArray(range)||range.length!==2||!Number.isInteger(range[0])||!Number.isInteger(range[1]))continue;
      for(let index=Math.max(0,range[0]);index<=Math.min(residues.length-1,range[1]);index++){
        const residue=residues[index];if(!residue)continue;
        const chain=String(residue.chain??'').trim()||'A',number=Number(residue.residueNumber);
        if(!Number.isInteger(number))continue;
        if(!groups.has(chain))groups.set(chain,new Set());
        groups.get(chain).add(number);
      }
    }
  }
  return groups.size?[...groups].map(([chain,set])=>({chain,resi:[...set]})):null;
}
function interfacePairSelection(a,b){
  // One chain pair's interface residues as {chain,resi[]} groups, expanded
  // from the same backend confident-contact ranges the highlight uses.
  if(viewerModelInfo().index>0)return null;
  const list=state.job?.result?.interfaceContacts;
  if(!Array.isArray(list))return null;
  const pair=list.find(p=>p&&(p.a===a&&p.b===b||p.a===b&&p.b===a));
  if(!pair)return null;
  const groups=new Map(),residues=getResidues();
  for(const range of [...(pair.resA||[]),...(pair.resB||[])]){
    if(!Array.isArray(range)||range.length!==2||!Number.isInteger(range[0])||!Number.isInteger(range[1]))continue;
    for(let index=Math.max(0,range[0]);index<=Math.min(residues.length-1,range[1]);index++){
      const residue=residues[index];if(!residue)continue;
      const chain=String(residue.chain??'').trim()||'A',number=Number(residue.residueNumber);
      if(!Number.isInteger(number))continue;
      if(!groups.has(chain))groups.set(chain,new Set());
      groups.get(chain).add(number);
    }
  }
  return groups.size?[...groups].map(([chain,set])=>({chain,resi:[...set]})):null;
}
function focusInterfacePair(a,b,btn){
  // Focus the camera on one pair's interface residues (Mol* "focus adjusts
  // the camera and center of rotation on the selection"; ChimeraX view
  // spec). 3Dmol zoomTo(sel) centers on the selection's bounding box and
  // sets the slab for it; the same click toggles back to the full scene.
  const viewer=state.viewer;
  if(!viewer||viewerModelInfo().index>0)return;
  const groups=interfacePairSelection(a,b);
  if(!groups)return;
  const key=[a,b].sort().join('|');
  document.querySelectorAll('.iface-focus-btn.active').forEach(el=>el.classList.remove('active'));
  if(state.ifaceFocus===key){
    state.ifaceFocus=null;viewer.zoomTo();viewer.zoom(1.07);viewer.render();
    return;
  }
  const want=new Map(groups.map(g=>[g.chain,new Set(g.resi)]));
  const sel={predicate:atom=>{const set=want.get(String(atom.chain||'A'));return !!set&&set.has(atom.resi);}};
  const atoms=viewer.selectedAtoms?.(sel)||[];
  if(!atoms.length)return; // no matching atoms in this model: never zoom to an empty selection
  state.ifaceFocus=key;btn?.classList.add('active');
  viewer.zoomTo(sel);viewer.render();
}
let paeHoverPair=null,paeSelection=null;
// PAE-plot hover linkage (Jalview convention: mousing over the matrix
// highlights the row/col residues in every linked view; PAE Viewer colors the
// scored column cyan and the aligned row orange). Only provably aligned axes
// link - token axes address model tokens, not residues, so they never guess.
window.setPAEHover=pair=>{
  const key=pair?`${pair.row}|${pair.col}`:null;
  if(key===null){if(paeHoverPair===null)return;paeHoverPair=null;}
  else{if(paeHoverPair&&paeHoverPair.key===key)return;paeHoverPair={key,...pair};}
  document.querySelectorAll('.residue.pae-hover-row,.residue.pae-hover-col').forEach(el=>el.classList.remove('pae-hover-row','pae-hover-col'));
  if(paeHoverPair){
    document.querySelector(`[data-residue="${paeHoverPair.row}"]`)?.classList.add('pae-hover-row');
    document.querySelector(`[data-residue="${paeHoverPair.col}"]`)?.classList.add('pae-hover-col');
  }
  applyViewerStyle();
};
// PAE-plot rectangular selection (PAE Viewer convention): the scored column
// range is cyan, the aligned row range orange, and their overlap magenta.
window.setPAESelection=ranges=>{
  const key=ranges?`${ranges.rows[0]}|${ranges.rows[1]}|${ranges.cols[0]}|${ranges.cols[1]}`:null;
  if(key===null&&paeSelection===null)return;
  paeSelection=ranges?{key,...ranges}:null;
  document.querySelectorAll('.residue.pae-sel-row,.residue.pae-sel-col,.residue.pae-sel-overlap').forEach(el=>el.classList.remove('pae-sel-row','pae-sel-col','pae-sel-overlap'));
  if(paeSelection){
    const [r0,r1]=paeSelection.rows,[c0,c1]=paeSelection.cols;
    for(let index=Math.min(r0,c0);index<=Math.max(r1,c1);index++){
      const el=document.querySelector(`[data-residue="${index}"]`);
      if(!el)continue;
      const inRows=index>=r0&&index<=r1,inCols=index>=c0&&index<=c1;
      if(inRows&&inCols)el.classList.add('pae-sel-overlap');
      else if(inRows)el.classList.add('pae-sel-row');
      else el.classList.add('pae-sel-col');
    }
  }
  applyViewerStyle();
};
function bFactorResidueCurve() {
  // Per-residue pLDDT for the selected non-primary sample, read from CA B factors
  // under the same AF2/ColabFold/AF3 convention as bFactorConfidenceColorer.
  // Returns null when the file carries no usable factors so nothing is fabricated.
  const atoms=state.viewer?.getModel()?.selectedAtoms?.({})||[];
  const seen=new Set(),values=[];
  for(const atom of atoms){
    if((atom.atom||atom.name)!=='CA')continue;
    const value=Number(atom.b);if(!Number.isFinite(value))continue;
    const key=(atom.chain||'A')+':'+(atom.resi??values.length);
    if(seen.has(key))continue;
    seen.add(key);values.push(value);
  }
  return values.length&&values.some(value=>value>0&&value<=100)?values:null;
}
function shadeHex(hex,amount){
  const n=parseInt(String(hex).slice(1),16);
  if(!Number.isFinite(n))return String(hex);
  const t=Math.min(1,Math.abs(amount)),target=amount>=0?255:0;
  const mix=v=>Math.round(v+(target-v)*t).toString(16).padStart(2,'0');
  return '#'+mix(n>>16&255)+mix(n>>8&255)+mix(n&255);
}
function lirSelection(){
  // LIR/cLIR residue sets per chain from the backend interfaceScores
  // ranges (AFM-LIS/LIVIA): 0-based structure indices resolved through the
  // residues array into residue numbers, guarded by chain identity so a
  // misaligned range never colors the wrong chain. Primary model only.
  const result=state.job?.result;
  const residues=getResidues();
  if(viewerModelInfo().index!==0||!Array.isArray(result?.interfaceScores)||!Array.isArray(residues)||!residues.length)return null;
  const lir=new Map(),clir=new Map();
  // Adjustable-cutoff override (LIVIA Cutoffs): when active for THIS job the
  // recomputed rows replace the backend ranges downstream (refinement still
  // applies); stored scores and CSV keep their own 12/8 rows.
  const override=state.lirCutoffActive&&state.lirCutoffJobId===state.job?.id&&Array.isArray(state.lirCutoffRows)&&state.lirCutoffRows.length?state.lirCutoffRows:null;
  for(const p of (override||result.interfaceScores)){
    if(!p||typeof p.a!=='string'||typeof p.b!=='string'||!Array.isArray(p.lirRanges))continue;
    const sides=[[p.lirRanges[0],lir,p.a],[p.lirRanges[1],lir,p.b],
                 [Array.isArray(p.clirRanges)?p.clirRanges[0]:null,clir,p.a],
                 [Array.isArray(p.clirRanges)?p.clirRanges[1]:null,clir,p.b]];
    for(const [ranges,map,chain] of sides){
      if(!Array.isArray(ranges))continue;
      const key=chain.trim();
      for(const range of ranges){
        if(!Array.isArray(range)||range.length!==2||!Number.isInteger(range[0])||!Number.isInteger(range[1]))continue;
        for(let k=Math.max(0,range[0]);k<=range[1]&&k<residues.length;k++){
          const r=residues[k],num=Number(r&&r.residueNumber);
          if(!Number.isInteger(num)||String(r.chain||'A').trim()!==key)continue;
          let set=map.get(key);if(!set){set=new Set();map.set(key,set);}
          set.add(num);
        }
      }
    }
  }
  return lir.size||clir.size?{lir,clir}:null;
}
function clampLirParam(v,lo,hi,dflt){const n=Math.round(Number(v));return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):dflt;}
function refineLirSegments(segments,fillGaps,minSeg){
  // LIVIA display convention (about.html "LIR Display Options"): gap
  // filling bridges breaks of up to fillGaps non-LIR residues between
  // segments for continuous display; min segment then drops fragments
  // shorter than minSeg (cLIR inside a dropped segment goes with it).
  // Display-only - scores and CSV ranges stay raw.
  if(!Array.isArray(segments))return [];
  const spans=segments.filter(s=>Array.isArray(s)&&Number.isInteger(s[0])&&Number.isInteger(s[1])&&s[0]<=s[1]).map(s=>[s[0],s[1]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const bridged=[];
  for(const s of spans){const last=bridged[bridged.length-1];
    if(last&&s[0]-last[1]-1<=fillGaps)last[1]=Math.max(last[1],s[1]);
    else bridged.push([s[0],s[1]]);}
  return bridged.filter(s=>s[1]-s[0]+1>=minSeg);
}
function displayLirSelection(){
  // Raw lirSelection refined by the LIVIA display params (fill gaps / min
  // segment). cLIR stays a subset: bridging never invents contacts, pruning
  // removes cLIR with its segment. All-LIR-pruned -> null so every consumer
  // degrades honestly (3D chain fallback, no sequence strips/legend).
  const sets=lirSelection();if(!sets)return null;
  const fill=clampLirParam(state.lirFillGaps,0,50,10),min=clampLirParam(state.lirMinSeg,1,50,3);
  const lir=new Map(),clir=new Map();let any=false;
  for(const chain of new Set([...sets.lir.keys(),...sets.clir.keys()])){
    const nums=[...(sets.lir.get(chain)||[])].sort((a,b)=>a-b);
    if(!nums.length)continue;
    const spans=[];let start=nums[0],prev=nums[0];
    for(const n of nums.slice(1)){if(n===prev+1)prev=n;else{spans.push([start,prev]);start=prev=n;}}
    spans.push([start,prev]);
    const kept=refineLirSegments(spans,fill,min);
    if(!kept.length)continue;
    const lirSet=new Set();for(const [a,b] of kept)for(let n=a;n<=b;n++)lirSet.add(n);
    lir.set(chain,lirSet);
    const c=sets.clir.get(chain);
    if(c&&c.size){const clirSet=new Set([...c].filter(n=>lirSet.has(n)));if(clirSet.size)clir.set(chain,clirSet);}
    any=true;
  }
  return any?{lir,clir}:null;
}
function clampCutoffParam(v,lo,hi,dflt){const n=Number(v);return Number.isFinite(n)&&n>0?Math.max(lo,Math.min(hi,n)):dflt;}
function parseStructureCas(text,format){
  // Cα coordinates keyed 'chain|resnum' from the structure text: PDB fixed
  // columns (atom name 13-16, chain 22, resSeq 23-26, xyz 31-54), mmCIF
  // _atom_site loops with the same auth/label column ladder trimCifText uses.
  // A duplicate key with a different coordinate is ambiguity the caller
  // refuses rather than guesses (the backend keeps exactly one CA per
  // residue; alternate locations collapse to the first occurrence).
  const map=new Map(),bad=new Set();
  const put=(key,c)=>{const prev=map.get(key);
    if(prev){if(Math.abs(prev[0]-c[0])>1e-6||Math.abs(prev[1]-c[1])>1e-6||Math.abs(prev[2]-c[2])>1e-6){map.delete(key);bad.add(key);}}
    else map.set(key,c);};
  const rows=String(text||'').split('\n');
  if(format==='cif'||format==='mmcif'){
    let i=0;
    while(i<rows.length){
      if(rows[i].trim()==='loop_'){
        let j=i+1;const tags=[];
        while(j<rows.length&&rows[j].trim().startsWith('_')){tags.push(...rows[j].trim().split(/\s+/));j++;}
        if(tags.some(t=>t.startsWith('_atom_site.'))){
          const pick=(p,f)=>{const k=tags.indexOf(p);return k>=0?k:tags.indexOf(f);};
          const chainCol=pick('_atom_site.auth_asym_id','_atom_site.label_asym_id'),
                resCol=pick('_atom_site.auth_seq_id','_atom_site.label_seq_id'),
                nameCol=pick('_atom_site.label_atom_id','_atom_site.auth_atom_id'),
                xCol=tags.indexOf('_atom_site.Cartn_x'),yCol=tags.indexOf('_atom_site.Cartn_y'),zCol=tags.indexOf('_atom_site.Cartn_z');
          if(chainCol<0||resCol<0||nameCol<0||xCol<0||yCol<0||zCol<0)throw new Error('结构 Cα 列无法解析，保持默认口径');
          i=j;
          while(i<rows.length){
            const tk=rows[i].trim().split(/\s+/);
            if(!tk[0]||tk[0]==='#'||tk[0]==='loop_'||tk[0].startsWith('_'))break;
            if(tk[nameCol].replace(/"/g,'')==='CA'){
              const rn=parseInt(tk[resCol],10),x=Number(tk[xCol]),y=Number(tk[yCol]),z=Number(tk[zCol]);
              if(Number.isInteger(rn)&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z))put(tk[chainCol].trim()+'|'+rn,[x,y,z]);
            }
            i++;
          }
          continue;
        }
      }
      i++;
    }
  }else{
    for(const l of rows){
      if(l.startsWith('ENDMDL'))break; // an ensemble: the viewer shows the first model, so the first model is measured
      if(!(l.startsWith('ATOM')||l.startsWith('HETATM')))continue;
      if(l.substr(12,4)!==' CA ')continue;
      const rn=parseInt(l.substr(22,4),10),x=Number(l.substr(30,8)),y=Number(l.substr(38,8)),z=Number(l.substr(46,8));
      if(!Number.isInteger(rn)||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))continue;
      put((l[21]||'A').trim()+'|'+rn,[x,y,z]);
    }
  }
  return {map,bad};
}
function computeLirCutoffs(pae,residues,coords,paeCutoff,contactCutoff){
  // Backend interface_contacts parity (parsers.py): per directed cross-chain
  // cell with PAE < paeCutoff, confidence 1 - v/paeCutoff accumulates into
  // the row chain's direction of the unordered pair; the per-direction means
  // average into LIS (PAE not symmetrized), cLIS repeats over cells whose Cα
  // pair is within contactCutoff, iLIS = sqrt(LIS*cLIS); LIA/cLIA count
  // cells in both directions, iLIA = sqrt(LIA*cLIA), iLISA = iLIS*iLIA;
  // LIR/cLIR collect both residues of each (contact) cell. Display-layer
  // recompute at user cutoffs - stored scores and CSV keep the 12/8 defaults.
  const limit=contactCutoff*contactCutoff,entries=new Map();
  for(let i=0;i<residues.length;i++){
    const row=pae[i];if(!Array.isArray(row))continue;
    const rc=String(residues[i].chain||'A').trim();
    const pi=coords.map.get(rc+'|'+residues[i].residueNumber);
    if(!pi)continue;
    for(let j=0;j<residues.length;j++){
      if(j===i)continue;
      const cc=String(residues[j].chain||'A').trim();
      if(cc===rc)continue;
      const v=row[j];
      if(!Number.isFinite(v)||v>=paeCutoff)continue;
      const key=rc<cc?rc+'\u0000'+cc:cc+'\u0000'+rc;
      let e=entries.get(key);
      if(!e){const a=rc<cc?rc:cc;e={a,b:rc<cc?cc:rc,sum:[0,0],count:[0,0],csum:[0,0],ccount:[0,0],lir:[new Set(),new Set()],clir:[new Set(),new Set()]};entries.set(key,e);}
      const forward=rc===e.a?0:1,conf=1-v/paeCutoff;
      e.sum[forward]+=conf;e.count[forward]++;
      e.lir[forward].add(i);e.lir[1-forward].add(j);
      const pj=coords.map.get(cc+'|'+residues[j].residueNumber);
      if(!pj)continue;
      const dx=pi[0]-pj[0],dy=pi[1]-pj[1],dz=pi[2]-pj[2];
      if(dx*dx+dy*dy+dz*dz<=limit){
        e.csum[forward]+=conf;e.ccount[forward]++;
        e.clir[forward].add(i);e.clir[1-forward].add(j);
      }
    }
  }
  const r4=x=>Math.round(x*1e4)/1e4,r1=x=>Math.round(x*10)/10,r2=x=>Math.round(x*100)/100;
  const runs=set=>vizRangeRuns([...set].sort((x,y)=>x-y));
  const list=[...entries.values()].sort((x,y)=>x.a<y.a?-1:x.a>y.a?1:x.b<y.b?-1:1);
  return list.map(e=>{
    const d=[0,1].map(s=>e.count[s]?e.sum[s]/e.count[s]:0),
          cd=[0,1].map(s=>e.ccount[s]?e.csum[s]/e.ccount[s]:0),
          lis=(d[0]+d[1])/2,clis=(cd[0]+cd[1])/2,ilis=Math.sqrt(lis*clis),
          lia=e.count[0]+e.count[1],clia=e.ccount[0]+e.ccount[1],ilia=Math.sqrt(lia*clia);
    return {a:e.a,b:e.b,lis:r4(lis),clis:r4(clis),ilis:r4(ilis),lia,clia,ilia:r1(ilia),ilisa:r2(ilis*ilia),
            lir:[e.lir[0].size,e.lir[1].size],clir:[e.clir[0].size,e.clir[1].size],
            lirRanges:[runs(e.lir[0]),runs(e.lir[1])],clirRanges:[runs(e.clir[0]),runs(e.clir[1])]};
  });
}
async function applyLirCutoffs(paeCutoff,contactCutoff){
  // LIVIA Cutoffs parity (dimer.html "PAE cutoff (Å) / Cβ cutoff (Å)" before
  // Process; about.html quick start step 4): recompute the LIS-family metrics
  // and LIR/cLIR sets client-side at user cutoffs from the inline PAE matrix
  // plus structure Cα coordinates, with the exact backend formula.
  // Display-layer only; honest refusal paths (non-primary model, missing
  // inline matrix, fetch failure, misaligned Cα) throw instead of guessing.
  const result=state.job?.result,residues=getResidues();
  if(viewerModelInfo().index!==0)throw new Error('仅主模型支持截断口径复算');
  if(!Array.isArray(result?.pae)||!residues.length||result.pae.length!==residues.length)throw new Error('当前结果无内联 PAE 矩阵或与残基未对齐，无法复算');
  const info=viewerModelInfo();
  let response;
  try{response=await fetch(appUrl(info.url));}catch{throw new Error('结构文件读取失败');}
  if(!response.ok)throw new Error('结构文件读取失败');
  const coords=parseStructureCas(await response.text(),info.format);
  for(const r of residues){
    const key=String(r.chain||'A').trim()+'|'+r.residueNumber;
    if(coords.bad.has(key)||!coords.map.has(key))throw new Error('结构 Cα 与残基无法一一对齐，保持默认口径');
  }
  return computeLirCutoffs(result.pae,residues,coords,paeCutoff,contactCutoff);
}
function jacobiMaxEigen4(M){
  // Largest eigenpair of a symmetric 4x4 matrix by cyclic Jacobi rotations
  // (two-sided Givens, A <- J^T A J until off-diagonal energy vanishes) — the
  // only eigen-solver Horn's quaternion fit needs, and vanilla JS has no SVD.
  const a=M.map(r=>r.slice()),v=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
  for(let sweep=0;sweep<64;sweep++){
    let off=0;
    for(let p=0;p<3;p++)for(let q=p+1;q<4;q++)off+=a[p][q]*a[p][q];
    if(off<1e-28)break;
    for(let p=0;p<3;p++)for(let q=p+1;q<4;q++){
      if(Math.abs(a[p][q])<1e-18)continue;
      const theta=(a[q][q]-a[p][p])/(2*a[p][q]);
      const t=(theta>=0?1:-1)/(Math.abs(theta)+Math.sqrt(theta*theta+1));
      const c=1/Math.sqrt(t*t+1),s=t*c;
      for(let k=0;k<4;k++){const akp=a[k][p],akq=a[k][q];a[k][p]=c*akp-s*akq;a[k][q]=s*akp+c*akq;}
      for(let k=0;k<4;k++){const apk=a[p][k],aqk=a[q][k];a[p][k]=c*apk-s*aqk;a[q][k]=s*apk+c*aqk;}
      for(let k=0;k<4;k++){const vkp=v[k][p],vkq=v[k][q];v[k][p]=c*vkp-s*vkq;v[k][q]=s*vkp+c*vkq;}
    }
  }
  let best=0;
  for(let i=1;i<4;i++)if(a[i][i]>a[best][best])best=i;
  return {value:a[best][best],vector:[v[0][best],v[1][best],v[2][best],v[3][best]]};
}
function kabschFit(P,Q){
  // Optimal rigid superposition of points P (model) onto Q (reference) by
  // Horn's quaternion method: cross-covariance S = Σ p q^T over centered
  // coordinates -> symmetric 4x4 quaternion matrix -> largest eigenvalue's
  // eigenvector is the optimal unit quaternion. Returns {R, from, to} with
  // x -> R(x - from) + to.
  const n=P.length,from=[0,0,0],to=[0,0,0];
  for(const p of P){from[0]+=p[0]/n;from[1]+=p[1]/n;from[2]+=p[2]/n;}
  for(const q of Q){to[0]+=q[0]/n;to[1]+=q[1]/n;to[2]+=q[2]/n;}
  const S=[[0,0,0],[0,0,0],[0,0,0]];
  for(let i=0;i<n;i++){
    const px=P[i][0]-from[0],py=P[i][1]-from[1],pz=P[i][2]-from[2];
    const qx=Q[i][0]-to[0],qy=Q[i][1]-to[1],qz=Q[i][2]-to[2];
    S[0][0]+=px*qx;S[0][1]+=px*qy;S[0][2]+=px*qz;
    S[1][0]+=py*qx;S[1][1]+=py*qy;S[1][2]+=py*qz;
    S[2][0]+=pz*qx;S[2][1]+=pz*qy;S[2][2]+=pz*qz;
  }
  const tr=S[0][0]+S[1][1]+S[2][2];
  const N=[
    [tr, S[1][2]-S[2][1], S[2][0]-S[0][2], S[0][1]-S[1][0]],
    [S[1][2]-S[2][1], S[0][0]-S[1][1]-S[2][2], S[0][1]+S[1][0], S[0][2]+S[2][0]],
    [S[2][0]-S[0][2], S[0][1]+S[1][0], -S[0][0]+S[1][1]-S[2][2], S[1][2]+S[2][1]],
    [S[0][1]-S[1][0], S[0][2]+S[2][0], S[1][2]+S[2][1], -S[0][0]-S[1][1]+S[2][2]]];
  const {vector:[qw,qx,qy,qz]}=jacobiMaxEigen4(N);
  const len=Math.hypot(qw,qx,qy,qz)||1;
  return {R:[
    [1-2*(qy*qy+qz*qz), 2*(qx*qy-qz*qw), 2*(qx*qz+qy*qw)],
    [2*(qx*qy+qz*qw), 1-2*(qx*qx+qz*qz), 2*(qy*qz-qx*qw)],
    [2*(qx*qz-qy*qw), 2*(qy*qz+qx*qw), 1-2*(qx*qx+qy*qy)]],from,to};
}
function kabschRmsdWith(fit,P,Q){
  // RMSD of P vs Q after applying a fixed kabschFit transform (LRMSD applies
  // the receptor fit to the ligand).
  let sum=0;
  for(let i=0;i<P.length;i++){
    const x=P[i][0]-fit.from[0],y=P[i][1]-fit.from[1],z=P[i][2]-fit.from[2];
    const tx=fit.R[0][0]*x+fit.R[0][1]*y+fit.R[0][2]*z+fit.to[0];
    const ty=fit.R[1][0]*x+fit.R[1][1]*y+fit.R[1][2]*z+fit.to[1];
    const tz=fit.R[2][0]*x+fit.R[2][1]*y+fit.R[2][2]*z+fit.to[2];
    sum+=(tx-Q[i][0])*(tx-Q[i][0])+(ty-Q[i][1])*(ty-Q[i][1])+(tz-Q[i][2])*(tz-Q[i][2]);
  }
  return Math.sqrt(sum/P.length);
}
function crossChainContacts(P,Q,cutoff){
  // Index pairs 'i|j' whose Cα distance is <= cutoff (squared compare, so the
  // inclusive 5.000 Å boundary is integer-exact).
  const set=new Set(),lim=cutoff*cutoff;
  for(let i=0;i<P.length;i++)for(let j=0;j<Q.length;j++){
    const dx=P[i][0]-Q[j][0],dy=P[i][1]-Q[j][1],dz=P[i][2]-Q[j][2];
    if(dx*dx+dy*dy+dz*dz<=lim)set.add(i+'|'+j);
  }
  return set;
}
async function computeDockqComparison(refId,rec,lig){
  // DockQ vs a reference complex (Basu & Wallner 2016, PLOS ONE; v2 Mirabello
  // & Wallner 2024): Fnat = shared/native over Cα<=5 Å cross-chain pairs
  // (CAPRI 5 Å convention; original counts all heavy atoms, this Cα-only
  // workspace approximates with Cα and the card labels it), iRMSD = Kabsch
  // RMSD over interface residues (Cα<=10 Å of the other chain in the
  // REFERENCE — the v2 10 Å convention), LRMSD = ligand Cα RMSD after
  // receptor-Cα superposition (Horn quaternion fit), DockQ =
  // (Fnat + e^(-iRMSD/1.5) + e^(-LRMSD/3.5)) / 3, CAPRI classes at
  // 0.23 / 0.49 / 0.80. Residues align by chain id + residue number; every
  // misalignment refuses honestly instead of guessing.
  if(!refId)throw new Error('请先选择参考任务');
  rec=String(rec||'').trim();lig=String(lig||'').trim();
  if(!rec||!lig||rec===lig)throw new Error('请选择两条不同的链');
  const refJob=state.jobs.find(j=>j&&j.id===refId);
  if(!refJob||refJob.status!=='completed'||!refJob.result?.structureUrl)throw new Error('参考任务不可用（需已完成且含结构）');
  const info=viewerModelInfo();
  const fetchCas=async(url,format)=>{
    let response;
    try{response=await fetch(appUrl(url));}catch{throw new Error('结构文件读取失败');}
    if(!response.ok)throw new Error('结构文件读取失败');
    return parseStructureCas(await response.text(),format);
  };
  const model=await fetchCas(info.url,info.format);
  const ref=await fetchCas(refJob.result.structureUrl,refJob.result.structureFormat||refJob.result.format||'pdb');
  const numsOf=(coords,chain)=>{const s=new Set();for(const key of coords.map.keys()){const cut=key.lastIndexOf('|');if(key.slice(0,cut)===chain)s.add(Number(key.slice(cut+1)));}return s;};
  const rA=numsOf(ref,rec),rB=numsOf(ref,lig),mA=numsOf(model,rec),mB=numsOf(model,lig);
  if(!rA.size)throw new Error(`参考结构缺少链 ${rec}`);
  if(!rB.size)throw new Error(`参考结构缺少链 ${lig}`);
  const aNums=[...mA].filter(n=>rA.has(n)).sort((x,y)=>x-y);
  const bNums=[...mB].filter(n=>rB.has(n)).sort((x,y)=>x-y);
  if(!aNums.length||!bNums.length)throw new Error('两结构的链残基号无法一一对齐（按链 ID+残基号匹配），拒绝猜测');
  if(aNums.length<3)throw new Error('受体链共同残基不足 3 个，叠合欠定，拒绝猜测');
  const pts=(coords,chain,list)=>list.map(n=>coords.map.get(chain+'|'+n));
  const P_rec=pts(model,rec,aNums),Q_rec=pts(ref,rec,aNums);
  const P_lig=pts(model,lig,bNums),Q_lig=pts(ref,lig,bNums);
  const native=crossChainContacts(Q_rec,Q_lig,5),modelContacts=crossChainContacts(P_rec,P_lig,5);
  if(!native.size)throw new Error('参考结构中该链对无 Cα≤5 Å 接触，Fnat 无定义');
  let shared=0;for(const k of native)if(modelContacts.has(k))shared++;
  const fnat=shared/native.size;
  const within=(p,set)=>{for(const q of set){const dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];if(dx*dx+dy*dy+dz*dz<=100)return true;}return false;};
  const ifaceA=[],ifaceB=[];
  Q_rec.forEach((p,i)=>{if(within(p,Q_lig))ifaceA.push(i);});
  Q_lig.forEach((p,j)=>{if(within(p,Q_rec))ifaceB.push(j);});
  if(ifaceA.length+ifaceB.length<3)throw new Error('参考界面残基不足 3 个，iRMSD 欠定，拒绝猜测');
  const Pi=[...ifaceA.map(i=>P_rec[i]),...ifaceB.map(j=>P_lig[j])];
  const Qi=[...ifaceA.map(i=>Q_rec[i]),...ifaceB.map(j=>Q_lig[j])];
  const irmsd=kabschRmsdWith(kabschFit(Pi,Qi),Pi,Qi);
  const lrmsd=kabschRmsdWith(kabschFit(P_rec,Q_rec),P_lig,Q_lig);
  const dockq=(fnat+Math.exp(-irmsd/1.5)+Math.exp(-lrmsd/3.5))/3;
  const capri=dockq>=0.8?'High':dockq>=0.49?'Medium':dockq>=0.23?'Acceptable':'Incorrect';
  return {fnat,irmsd,lrmsd,dockq,capri,native:native.size,shared,model:modelContacts.size,iface:ifaceA.length+ifaceB.length,commonA:aNums.length,commonB:bNums.length,refName:refJob.name||refId};
}
function vizRangeRuns(nums){
  // Sorted residue numbers -> [[start,end],...] consecutive runs, the shared
  // building block of ChimeraX /A:1-4,57 and PyMOL resi 1-4+57 specs.
  const runs=[];let start=null,prev=null;
  for(const n of nums){if(start===null){start=prev=n;continue;}if(n===prev+1)prev=n;else{runs.push([start,prev]);start=prev=n;}}
  if(start!==null)runs.push([start,prev]);
  return runs;
}
function vizCxcSpec(set,chain){
  // ChimeraX atom spec fragment (official atom-spec grammar: /chain:ranges,
  // comma lists, start-end): '/A:1-4,57'. Empty set -> '' (caller skips).
  if(!set||!set.size)return '';
  const runs=vizRangeRuns([...set].sort((a,b)=>a-b));
  return `/${chain}:${runs.map(([a,b])=>a===b?`${a}`:`${a}-${b}`).join(',')}`;
}
function vizPmlSpec(set,chain){
  // PyMOL selection algebra (chain X and resi ranges joined by '+').
  if(!set||!set.size)return '';
  const runs=vizRangeRuns([...set].sort((a,b)=>a-b));
  return `chain ${chain} and resi ${runs.map(([a,b])=>a===b?`${a}`:`${a}-${b}`).join('+')}`;
}
function vizHexToRgbFloat(hex){
  // LIVIA hexToRgbFloat parity: '#rrggbb' -> '[r, g, b]' at /255, 3 decimals.
  const n=parseInt(String(hex).replace('#',''),16);
  if(!Number.isFinite(n))return '[0.5, 0.5, 0.5]';
  const f=v=>(v/255).toFixed(3);
  return `[${f(n>>16&255)}, ${f(n>>8&255)}, ${f(n&255)}]`;
}
function vizStructureFilename(suffix){
  const info=viewerModelInfo();
  const ext=info.format==='cif'||info.format==='mmcif'?'cif':'pdb';
  const slug=(state.job?.name||'model').replace(/[^\w.-]+/g,'-')||'model';
  return `${slug}${suffix||''}.${ext}`;
}
function vizScriptBase(){
  // Shared state for both generators: refined LIR/cLIR sets (same fill-gaps /
  // min-segment params as the 3D view) + the exact chain shades the LIR color
  // mode paints, so an exported script reproduces the on-screen picture.
  const sets=displayLirSelection();if(!sets)return null;
  const order=[...new Set(getResidues().map(r=>String(r.chain||'A').trim()))];
  const chains=[];
  for(const id of order){
    const lir=sets.lir.get(id);if(!lir||!lir.size)continue;
    const base=CHAIN_COLORS[Math.max(0,order.indexOf(id))%CHAIN_COLORS.length];
    chains.push({id,lirLight:shadeHex(base,0.4),clirDark:shadeHex(base,-0.3),lir,clir:sets.clir.get(id)||new Set()});
  }
  return chains.length?{chains,file:vizStructureFilename()}:null;
}
function buildCxcScript(opts){
  // LIVIA .cxc parity (grayNonLir mode). Full variant: whole model gray
  // #B0B0B0, LIR ranges in the light chain tint, cLIR subsets in the dark
  // shade on top, cartoons only. Partial variant: script points at the -lir
  // trimmed structure and spec-shows only LIR ranges per chain. Residue
  // numbers are 1-based structure numbering.
  const partial=opts&&opts.partial===true;
  const b=vizScriptBase();if(!b)return null;
  const file=partial?vizStructureFilename('-lir'):b.file;
  const lines=['# Foldspace LIR/cLIR visualization - ChimeraX script (LIVIA .cxc convention)',
    `# Gray = non-LIR, light = LIR, dark = cLIR; residue numbers are 1-based structure numbering.`,
    `# Place ${file} beside this script or edit the open line.`,
    `open ${file}`,
    'set bgColor white','graphics silhouettes true','lighting soft','hide pseudobonds','color #1 #B0B0B0'];
  for(const ch of b.chains)lines.push(`color #1${vizCxcSpec(ch.lir,ch.id)} ${ch.lirLight}`);
  lines.push('hide atoms');
  if(partial)for(const ch of b.chains)lines.push(`show #1${vizCxcSpec(ch.lir,ch.id)} cartoons`);
  else lines.push('show cartoons');
  for(const ch of b.chains)if(ch.clir.size)lines.push(`color #1${vizCxcSpec(ch.clir,ch.id)} ${ch.clirDark}`);
  lines.push('view');
  return lines.join('\n')+'\n';
}
function buildPmlScript(opts){
  // LIVIA .pml parity: set_color name floats, gray-all base, LIR then cLIR
  // chain/resi selections (cLIR colored after so the dark shade wins shared
  // residues), ray-trace-ready settings. Partial variant loads the -lir
  // trimmed structure and spec-shows LIR selections instead of show-all.
  const partial=opts&&opts.partial===true;
  const b=vizScriptBase();if(!b)return null;
  const tag=id=>String(id).replace(/\W/g,'_')||'x';
  const file=partial?vizStructureFilename('-lir'):b.file;
  const lines=['# Foldspace LIR/cLIR visualization - PyMOL script (LIVIA .pml convention)',
    `# Gray = non-LIR, light = LIR, dark = cLIR; residue numbers are 1-based structure numbering.`,
    `# Place ${file} beside this script or edit the load line.`,
    'reinitialize',`load ${file}`];
  for(const ch of b.chains)lines.push(`set_color lir_${tag(ch.id)}, ${vizHexToRgbFloat(ch.lirLight)}`,`set_color clir_${tag(ch.id)}, ${vizHexToRgbFloat(ch.clirDark)}`);
  lines.push('bg_color white','set cartoon_fancy_helices, 1','set antialias, 2','set ray_trace_mode, 1',
    'hide everything, all','set_color nonlir_gray, [0.690, 0.690, 0.690]','color nonlir_gray, all');
  if(partial)for(const ch of b.chains)lines.push(`show cartoons, ${vizPmlSpec(ch.lir,ch.id)}`);
  else lines.push('show cartoons, all');
  for(const ch of b.chains)lines.push(`color lir_${tag(ch.id)}, ${vizPmlSpec(ch.lir,ch.id)}`);
  for(const ch of b.chains)if(ch.clir.size)lines.push(`color clir_${tag(ch.id)}, ${vizPmlSpec(ch.clir,ch.id)}`);
  lines.push('orient');
  return lines.join('\n')+'\n';
}
function trimPdbText(pdbText,keepMap){
  // LIVIA trimPdb port: keepMap[chain] = Set of kept residue numbers | null
  // (whole chain); chains absent from the map are dropped entirely. Filters
  // coordinate records only (ATOM/HETATM/ANISOU/TER); chain at fixed column
  // 22, residue number columns 23-26, residue numbers preserved. TER kept for
  // kept chains; non-coordinate lines always kept.
  return pdbText.split('\n').filter(l=>{
    const rec=l.substr(0,6);
    if(!(rec.startsWith('ATOM')||rec.startsWith('HETATM')||rec.startsWith('ANISOU')||rec.startsWith('TER')))return true;
    const ch=l[21],rn=parseInt(l.substr(22,4),10),kr=keepMap[ch];
    if(rec.startsWith('TER'))return keepMap.hasOwnProperty(ch);
    return keepMap.hasOwnProperty(ch)&&(kr===null||(kr instanceof Set?kr.has(rn):(rn>=kr[0]&&rn<=kr[1])));
  }).join('\n');
}
function trimCifText(cifText,keepMap){
  // LIVIA trimCif port (same keepMap semantics) over _atom_site. loops: chain
  // via auth_asym_id (label_asym_id fallback), residue via auth_seq_id
  // (label_seq_id fallback) - the same column ladder the backend parser uses.
  // Rows of dropped chains/residues are removed, all other lines preserved.
  const lines=cifText.split('\n');const out=[];let i=0;
  while(i<lines.length){
    const l=lines[i];
    if(l.trim()==='loop_'){
      let j=i+1;const tags=[];
      while(j<lines.length&&lines[j].trim().startsWith('_')){tags.push(...lines[j].trim().split(/\s+/));j++;}
      if(tags.some(t=>t.startsWith('_atom_site.'))){
        const pick=(primary,fallback)=>{const p=tags.indexOf(primary);return p>=0?p:tags.indexOf(fallback);};
        const chainCol=pick('_atom_site.auth_asym_id','_atom_site.label_asym_id');
        const resCol=pick('_atom_site.auth_seq_id','_atom_site.label_seq_id');
        out.push(l);for(let k=i+1;k<j;k++)out.push(lines[k]);i=j;
        while(i<lines.length){
          const row=lines[i],tk=row.trim().split(/\s+/);
          if(!tk[0]||tk[0]==='#'||tk[0]==='loop_'||tk[0].startsWith('_'))break;
          const ch=tk[chainCol],rn=parseInt(tk[resCol],10),kr=keepMap[ch];
          if(keepMap.hasOwnProperty(ch)&&(kr===null||(kr instanceof Set?kr.has(rn):(rn>=kr[0]&&rn<=kr[1]))))out.push(row);
          i++;
        }
      }else{out.push(l);i++;}
    }else{out.push(l);i++;}
  }
  return out.join('\n');
}
function buildLirKeepMap(){
  // LIVIA partial-variant keepMap: refined LIR residue numbers per chain
  // (cLIR is a subset of refined LIR); chains without LIR stay absent so the
  // trim drops them whole - the partial export is the interface-only view.
  const sets=displayLirSelection();if(!sets)return null;
  const keep={};
  for(const [chain,set] of sets.lir)keep[chain]=set;
  return Object.keys(keep).length?keep:null;
}
function applyViewerStyle() {
  const v=state.viewer;if(!v)return;v.removeAllSurfaces();v.removeAllShapes();v.setStyle({},{});const hasConfidence=getPlddt().length>0;
  const chainPalette=['#9edac6','#b7cb85','#8cbbde','#e9bf95','#bdabdb'];const chainIds=[...new Set(getResidues().map(r=>r.chain||'A'))];
  const chainColoring={colorfunc:atom=>chainPalette[Math.max(0,chainIds.indexOf(atom.chain||'A'))%chainPalette.length]};
  const info=viewerModelInfo();let coloring;
  if(state.color==='spectrum')coloring={color:'spectrum'};
  else if(state.color==='confidence'&&info.index>0)coloring={colorfunc:bFactorConfidenceColorer()||chainColoring.colorfunc};
  else if(state.color==='confidence'&&hasConfidence)coloring={colorfunc:residueConfidenceColorer(getResidues())};
  else if(state.color==='interface'){
    // LIVIA "Gray non-LIR" convention (its Mol* viewer and .cxc scripts
    // recolor non-interacting residues gray while interface residues keep
    // their chain color; ChimeraX interfaces shows the partner chain as a
    // light-gray silhouette): non-contact residues gray, confident-contact
    // residues keep the chain palette so the interface reads as the focus.
    // Renders backend-computed contact ranges only; sample views and
    // contact-less jobs fall back to plain chain coloring. Cartoon/stick
    // use literal colors (per-residue addStyle like the interface-sticks
    // toggle); surfaces have no per-atom styling, so that path resolves a
    // colorfunc at render time.
    const groups=interfaceContactSelection();
    if(groups&&state.style!=='surface')coloring={color:'#8e9ca6'};
    else if(groups){
      const byChain=new Map(groups.map(group=>[group.chain,new Set(group.resi)]));
      coloring={colorfunc:atom=>{const set=byChain.get(String(atom.chain||'A').trim()||'A');
        return set&&set.has(atom.resi)?chainColoring.colorfunc(atom):'#8e9ca6';}};
    }else coloring=chainColoring;
  }
  else if(state.color==='lir'){
    // LIVIA gradient convention: LIR residues in a light tint of their
    // chain color, cLIR (contact) residues in the dark shade, everything
    // else gray - the interface and its contacting core read at a glance.
    // Backend interfaceScores ranges only; the same fallback ladder as the
    // interface mode (sample views / range-less jobs fall back to chains).
    const sets=displayLirSelection();
    if(sets&&state.style!=='surface')coloring={color:'#8e9ca6'};
    else if(sets){
      coloring={colorfunc:atom=>{const chain=String(atom.chain||'A').trim();
        const c=sets.clir.get(chain),l=sets.lir.get(chain);
        if(c&&c.has(atom.resi))return shadeHex(chainColoring.colorfunc(atom),-0.3);
        if(l&&l.has(atom.resi))return shadeHex(chainColoring.colorfunc(atom),0.4);
        return '#8e9ca6';}};
    }else coloring=chainColoring;
  }
  else coloring=chainColoring;
  const applyBase=style=>{state.baseStyle=style;v.setStyle({},style);};
  // The base representation is kept so card highlights can add to it instead of replacing it.
  if(state.style==='cartoon')applyBase({cartoon:{...coloring,thickness:.5,style:'rectangle'}});
  if(state.style==='stick')applyBase({stick:{radius:.13,...coloring},sphere:{scale:.22,...coloring}});
  if(state.style==='surface'){applyBase({cartoon:{...coloring,opacity:.55}});v.addSurface(window.$3Dmol.SurfaceType.VDW,{opacity:.8,...coloring});}
  if(state.color==='interface'&&state.style!=='surface'){
    // Interface residues re-styled in their chain color over the gray base -
    // literal per-residue addStyle (the same observable idiom the interface
    // sticks use) keyed to the backend contact groups.
    const groups=interfaceContactSelection();
    if(groups)for(const group of groups){
      const color=chainPalette[Math.max(0,chainIds.indexOf(group.chain))%chainPalette.length];
      if(state.style==='stick')v.addStyle({chain:group.chain,resi:group.resi},{stick:{radius:.13,color},sphere:{scale:.22,color}});
      else v.addStyle({chain:group.chain,resi:group.resi},{cartoon:{thickness:.5,style:'rectangle',color}});
    }
  }
  if(state.color==='lir'&&state.style!=='surface'){
    // LIR then cLIR so the darker contact shade lands on top of the light
    // LIR tint (cLIR is a subset; the later addStyle wins the shared atoms).
    const sets=displayLirSelection();
    if(sets)for(const [map,amount] of [[sets.lir,0.4],[sets.clir,-0.3]]){
      for(const [chain,set] of map){
        const color=shadeHex(chainPalette[Math.max(0,chainIds.indexOf(chain))%chainPalette.length],amount);
        const resi=[...set];
        if(state.style==='stick')v.addStyle({chain,resi},{stick:{radius:.13,color},sphere:{scale:.22,color}});
        else v.addStyle({chain,resi},{cartoon:{thickness:.5,style:'rectangle',color}});
      }
    }
  }
  if(state.lowConf&&state.style!=='surface'){
    const threshold=state.lowConf===1?70:50, groups=lowConfidenceSelection(threshold);
    if(groups)for(const group of groups){
      const sel={chain:group.chain,resi:group.resi};
      if(state.lowConf===1){
        if(state.style==='cartoon')v.setStyle(sel,{cartoon:{...coloring,thickness:.5,style:'rectangle',opacity:.18}});
        if(state.style==='stick')v.setStyle(sel,{stick:{radius:.13,...coloring,opacity:.18},sphere:{scale:.22,...coloring,opacity:.18}});
      }else v.setStyle(sel,{});
    }
  }
  if(state.iface&&state.style!=='surface'){
    const groups=interfaceContactSelection();
    if(groups)for(const group of groups)
      v.addStyle({chain:group.chain,resi:group.resi},{stick:{radius:.18,color:'#f0863c'}});
  }
  if(paeHoverPair&&state.style!=='surface'&&viewerModelInfo().index===0){
    const residues=getResidues();
    const mark=(index,color)=>{const residue=residues[index];if(!residue)return;const chain=String(residue.chain??'').trim()||'A',number=Number(residue.residueNumber);if(!Number.isInteger(number))return;v.addStyle({chain,resi:number},{sphere:{radius:1.4,color},stick:{radius:.14,color}});};
    mark(paeHoverPair.row,'#f0863c');mark(paeHoverPair.col,'#22c4cf');
  }
  if(paeSelection&&state.style!=='surface'&&viewerModelInfo().index===0){
    const residues=getResidues();
    const mark=(index,color)=>{const residue=residues[index];if(!residue)return;const chain=String(residue.chain??'').trim()||'A',number=Number(residue.residueNumber);if(!Number.isInteger(number))return;v.addStyle({chain,resi:number},{sphere:{radius:1.2,color}});};
    const [r0,r1]=paeSelection.rows,[c0,c1]=paeSelection.cols;
    for(let index=r0;index<=r1;index++)if(index<c0||index>c1)mark(index,'#f0863c');
    for(let index=c0;index<=c1;index++)if(index<r0||index>r1)mark(index,'#22c4cf');
    for(let index=Math.max(r0,c0);index<=Math.min(r1,c1);index++)mark(index,'#c94fc0');
  }
  // Contact lines are imperative shapes, not atom styles: cleared and redrawn
  // on every style application so toggles and view switches stay consistent.
  state.contactLineCount=0;
  if(state.contactLines&&state.style!=='surface'&&viewerModelInfo().index===0){
    const list=state.job?.result?.interfaceLines;
    if(Array.isArray(list)&&list.length){
      const residues=getResidues();
      const caIndex=new Map();
      for(const atom of v.getModel()?.selectedAtoms({})||[])if(atom.atom==='CA')
        caIndex.set(`${String(atom.chain||'').trim()||'A'}:${atom.resi}`,atom);
      for(const pair of list){
        const first=residues[pair.i],second=residues[pair.j];
        if(!first||!second)continue;
        const firstNumber=Number(first.residueNumber),secondNumber=Number(second.residueNumber);
        if(!Number.isInteger(firstNumber)||!Number.isInteger(secondNumber))continue;
        const start=caIndex.get(`${String(first.chain??'').trim()||'A'}:${firstNumber}`),
              end=caIndex.get(`${String(second.chain??'').trim()||'A'}:${secondNumber}`);
        if(!start||!end)continue;
        const pae=Number(pair.pae);
        if(!Number.isFinite(pae))continue;
        const color=pae<=5?'#2b6cb0':pae<=10?'#4fa8d8':pae<=15?'#a8c95a':pae<=20?'#e0c341':'#e89a3c';
        v.addCylinder({start:{x:start.x,y:start.y,z:start.z},end:{x:end.x,y:end.y,z:end.z},radius:.1,color});
        state.contactLineCount++;
      }
    }
  }
  window.SampleAgreement?.restyle();
  window.InterfaceBonds?.redraw();
  window.InterfaceArea?.redraw();
  window.InterfaceOverview?.redraw();
  window.Clash?.redraw();
  window.Ligands?.redraw();
  window.Helix?.redraw();
  window.Sasa?.redraw();
  window.Contact?.redraw();
  window.Cavity?.redraw();
  window.SSBond?.redraw();
  window.Domains?.redraw();
  window.Rama?.redraw();
  v.render();
}
function selectAtom(atom) {state.viewer?.removeAllLabels();state.viewer?.addLabel(`${atom.resn||''} ${atom.chain||''}:${atom.resi}`,{position:{x:atom.x,y:atom.y,z:atom.z},fontSize:11,backgroundColor:'#183c39',fontColor:'#e4f5d8',borderRadius:5,backgroundOpacity:.85});state.viewer?.render();const residues=getResidues();const i=residues.findIndex(r=>r.chain===(atom.chain||'A')&&(Number(r.residueNumber??r.index)===Number(atom.resi)||Number(r.resi)===Number(atom.resi)));if(i>=0)highlightSequence(i);else if($('#sequence-selection'))$('#sequence-selection').textContent=`${atom.resn||'Residue'} · ${atom.chain||'A'}:${atom.resi}`;}
function highlightSequence(index) {document.querySelectorAll('.residue.selected').forEach(el=>el.classList.remove('selected'));const el=document.querySelector(`[data-residue="${index}"]`);el?.classList.add('selected');const residue=getResidues()[index];if(!residue)return;$('#sequence-selection').textContent=`${residue.chain||'A'}:${residue.residueNumber??residue.index??index+1} · ${residue.aa||''}${Number.isFinite(residue.plddt)?` · pLDDT ${residue.plddt.toFixed(1)}`:''}`;}
function downloadJSON(value,name) {const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});downloadBlob(blob,name);}
// CSV export for spreadsheets: quote every field and double embedded quotes,
// use CRLF rows and a UTF-8 BOM so Excel reads CJK text correctly. Text cells
// that begin with a formula trigger (after any leading whitespace/control
// characters) get a leading apostrophe so a crafted job name cannot run as a
// spreadsheet formula (CSV injection, CWE-1236); numeric cells are left exact.
function csvTextCell(value) {let text=value==null?'':String(value);if(/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
function csvNumberCell(value) {return Number.isFinite(value)?String(value):'';}
function jobsCsv(jobs) {
  const rows=[['任务 ID','任务名称','模型 / 来源','状态','平均 pLDDT','序列长度','创建时间','开始时间','结束时间','更新时间','用时（秒）'].map(v=>csvTextCell(v)).join(',')];
  for(const job of jobs){
    const length=job.result?.sequenceLength||job.chains?.reduce((n,c)=>n+(c.sequence?.length||0),0)||job.chainLength||0;
    const plddt=job.status==='completed'&&Number.isFinite(job.result?.meanPlddt)?job.result.meanPlddt:NaN;
    rows.push([csvTextCell(job.id||''),csvTextCell(job.name||''),csvTextCell(engineNames[job.engine]||job.engine||''),csvTextCell(statusLabels[job.status]||job.status||''),csvNumberCell(plddt),csvNumberCell(length||NaN),csvTextCell(job.createdAt||job.updatedAt||''),csvTextCell(job.startedAt||''),csvTextCell(job.finishedAt||''),csvTextCell(job.updatedAt||''),csvNumberCell(jobDurationSeconds(job))].join(','));
  }
  return '\uFEFF'+rows.join('\r\n')+'\r\n';
}
function downloadCSV(text,name) {downloadBlob(new Blob([text],{type:'text/csv;charset=utf-8'}),name);}
function downloadBlob(blob,name) {const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
// Interface metrics CSV (LIVIA's core deliverable, adapted to this tool's
// schema): one row per chain pair, missing values left blank (LIVIA writes
// '' for None) - never guessed.
function downloadInterfaceCsv(job) {
  const result=job?.result||{};
  const iscores=Array.isArray(result.interfaceScores)?result.interfaceScores.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.lis)&&Number.isFinite(p.clis)&&Number.isFinite(p.ilis)):[];
  if(!iscores.length)return;
  const ipsae=Array.isArray(result.ipSae)?result.ipSae.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.value)):[];
  const iface=Array.isArray(result.interfacePae)?result.interfacePae.filter(p=>p&&typeof p.a==='string'&&typeof p.b==='string'&&Number.isFinite(p.mean)):[];
  const pairOf=(arr,a,b)=>arr.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
  const num=v=>Number.isFinite(v)?String(v):'';
  const fmtRanges=r=>Array.isArray(r)?r.filter(x=>Array.isArray(x)&&x.length===2&&Number.isInteger(x[0])&&Number.isInteger(x[1])).map(x=>x[0]===x[1]?`${x[0]+1}`:`${x[0]+1}–${x[1]+1}`).join(', '):'';
  // Free-text identity columns can carry a crafted job or chain name; reuse the
  // jobs CSV formula-injection guard (CWE-1236) there. Derived numeric and
  // range cells stay exact and are only quoted when they contain CSV syntax.
  const cell=v=>{const s=String(v??'');return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const textCell=v=>{const s=String(v??'');return /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(s)?csvTextCell(s):cell(s);};
  const header=['name','job_id','chain_a','chain_b','mean_pae_int','ipSAE','actifpTM','LIS','cLIS','iLIS','LIA','cLIA','iLIA','iLISA',
    'LIR_a','LIR_b','cLIR_a','cLIR_b','LIR_ranges_a','LIR_ranges_b','cLIR_ranges_a','cLIR_ranges_b',
    'LIpLDDT_a','LIpLDDT_b','cLIpLDDT_a','cLIpLDDT_b','LIpDockQN','LIpDockQ','LIpDockQ2','pDockQ','pDockQ2'];
  const lines=[header.join(',')];
  for(const row of iscores){
    const mean=pairOf(iface,row.a,row.b),ips=pairOf(ipsae,row.a,row.b);
    const values=[job?.name,job?.id,row.a,row.b,num(mean&&mean.mean),num(ips&&ips.value),num(row.actifptm),
      row.lis,row.clis,row.ilis,row.lia,row.clia,row.ilia,row.ilisa,
      Array.isArray(row.lir)?row.lir[0]:'',Array.isArray(row.lir)?row.lir[1]:'',
      Array.isArray(row.clir)?row.clir[0]:'',Array.isArray(row.clir)?row.clir[1]:'',
      fmtRanges(row.lirRanges&&row.lirRanges[0]),fmtRanges(row.lirRanges&&row.lirRanges[1]),
      fmtRanges(row.clirRanges&&row.clirRanges[0]),fmtRanges(row.clirRanges&&row.clirRanges[1]),
      Array.isArray(row.lipLddt)?num(row.lipLddt[0]):'',Array.isArray(row.lipLddt)?num(row.lipLddt[1]):'',
      Array.isArray(row.clipLddt)?num(row.clipLddt[0]):'',Array.isArray(row.clipLddt)?num(row.clipLddt[1]):'',
      num(row.lipdockqn),num(row.lipdockq),num(row.lipdockq2),num(row.pdockq),num(row.pdockq2)];
    lines.push(values.map((v,index)=>index<4?textCell(v):cell(v)).join(','));
  }
  downloadBlob(new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),`${(job?.name||'protein').replace(/[^\w.-]+/g,'-')}-interface-metrics.csv`);
}
function focusPageHeading() { window.scrollTo({top:0,behavior:'instant'});$('#page-title')?.focus({preventScroll:true}); }
// The task list keeps its search, status filter and sort in the URL
// (#jobs?q=..&status=..&sort=..), as GitHub and Linear keep list filters in
// the address, so a filtered list can be bookmarked, shared and stepped back
// through with the browser's back button.
function jobsListHash() {
  const params=new URLSearchParams();
  if(state.search.trim())params.set('q',state.search.trim());
  if(state.filter!=='all')params.set('status',state.filter);
  if(state.jobsSort&&state.jobsSort!=='recent')params.set('sort',state.jobsSort);
  const query=params.toString();return 'jobs'+(query?'?'+query:'');
}
// Typing replaces the current entry; picking a filter or a sort adds one.
// The list has already been redrawn for a change made here, so its own
// address change is not drawn a second time (that would drop the focus).
let ownJobsListHash='';
function syncJobsListHash(addEntry) {
  if(state.view!=='jobs')return;const next='#'+jobsListHash();
  if(next===location.hash)return;
  if(addEntry){ownJobsListHash=next;location.hash=next;}else history.replaceState(null,'',next);
}
// The saved-view row follows the list state, unless the reader is working in it.
function refreshJobViews() {
  if(document.querySelector('.job-view-save'))return;
  const active=document.activeElement;if(active&&active.closest?.('.job-views'))return;
  renderJobViews();
}
function readJobsListHash(hash=location.hash) {
  const match=/^#jobs\?(.*)$/.exec(hash||'');if(!match)return false;
  const params=new URLSearchParams(match[1]),status=params.get('status')||'all',sort=params.get('sort')||'recent';
  state.search=(params.get('q')||'').slice(0,200);
  state.filter=status==='all'||status==='favorite'||statusFilters.has(status)?status:'all';
  state.jobsSort=JOBS_SORTS.includes(sort)?sort:'recent';
  return true;
}
function jobIdFromHash(hash=location.hash){const match=/^#job\/([^/]+)$/.exec(hash||'');return match?decodeURIComponent(match[1]):null;}
async function selectJob(id) {
  const request=++state.selectionRequest;
  try {
    const job=await api(`/api/jobs/${encodeURIComponent(id)}`);
    if(request!==state.selectionRequest)return;
    state.job=job;state.selectedId=id;localStorage.setItem('foldspace.selectedJob',id);
    // The URL follows the selection (AF DB / SWISS-MODEL stable result-URL
    // convention) so a #job/{id} link opens this workspace directly.
    state.view='studio';location.hash='job/'+id;renderMain();focusPageHeading();
  }catch(e){if(request===state.selectionRequest)toast(e.message,true);}
}
function navigate(view) {
  if(!views[view])return;
  // The sidebar keeps the list's current filters, unlike the back button, so its own
  // address change is skipped the same way.
  if(view==='jobs'&&location.hash!=='#jobs')ownJobsListHash='#jobs';
  state.selectionRequest++;state.view=view;location.hash=view;renderMain();focusPageHeading();
  if(view==='campaigns'||view==='databases')refreshCampaignData().catch(e=>toast(e.message,true));
}
window.openCampaignFromCluster=async function(campaignId,stage=''){
  if(!campaignId&&stage){
    try{
      const response=await api('/api/campaigns');const campaigns=Array.isArray(response)?response:response.campaigns||[];
      const selected=campaigns.find(c=>c.id===batchState.selectedId&&c.counts?.[stage]>0)||campaigns.find(c=>c.counts?.[stage]>0);
      if(selected)campaignId=selected.id;
      else toast('近期批次没有此阶段目标，可在批次选择器继续检查。');
    }catch(error){toast(error.message,true);}
  }
  if(campaignId){batchState.selectedId=campaignId;localStorage.setItem('foldspace.campaign',campaignId);}
  batchState.stage=stage;batchState.offset=0;navigate('campaigns');
};
// Stepping through the tasks in the order the list last showed them, as
// Linear's J and K move between issues: no trip back to the list to review
// one result after another. A task outside the current list has no neighbours.
function taskNeighbours() {
  const order=sortedJobsForTable(filteredJobs()).map(item=>item.id),index=state.job?order.indexOf(state.job.id):-1;
  return {order,index,previous:index>0?order[index-1]:null,next:index>=0&&index<order.length-1?order[index+1]:null};
}
function taskStepper(job) {
  const {order,index,previous,next}=taskNeighbours();
  const name=id=>{const item=state.jobs.find(entry=>entry.id===id);return item?item.name:'';};
  if(!job||order.length<2||index<0)return '';
  return `<div class="task-stepper" role="group" aria-label="在任务间切换"><button type="button" class="text-button" data-step-task="-1"${previous?'':' disabled'}${previous?` title="上一个任务（快捷键 k）：${escapeHTML(name(previous))}"`:''}>← 上一个</button><span class="task-step-position">${index+1} / ${order.length}</span><button type="button" class="text-button" data-step-task="1"${next?'':' disabled'}${next?` title="下一个任务（快捷键 j）：${escapeHTML(name(next))}"`:''}>下一个 →</button></div>`;
}
function stepTask(direction) {
  const {previous,next}=taskNeighbours(),target=direction<0?previous:next;
  if(target)selectJob(target);
  return target;
}
async function refreshEnvironment() {try{state.system=await api('/api/system');state.engines=state.system.engines||[];if(state.view==='environment')renderMain();}catch(e){toast(e.message,true);}}
// One request per click: cancel and retry actions disable themselves while
// in flight (the same busy-state guard campaign actions use) so a double
// click cannot send duplicate cancel/retry requests.
/* Deleting removes a task and its result files for good, so the question is
   asked on the spot, naming the task. A running task has no delete action:
   the service refuses it until the task is cancelled and the worker stops. */
/* Renaming keeps the reader in place: the name is edited on the spot and
   Enter saves, Escape or "保留" leaves it as it was. */
// Favorites (the star in Gmail, GitHub and Jira): a one-click, reversible mark
// that survives rename and keeps its place in time-ordered lists.
async function toggleFavorite(button){
  const id=button.dataset.favoriteRow||button.dataset.favoriteBar;
  const listed=state.jobs.find(j=>j.id===id),job=listed||(state.job?.id===id?state.job:null);
  if(!job||button.disabled||button.dataset.busy)return;
  // A disabled button loses focus in Chrome, so a row button shows busy with a flag instead.
  const next=!job.favorite;if(button.dataset.favoriteBar)button.disabled=true;else button.dataset.busy='1';
  try{
    const saved=await api(`/api/jobs/${encodeURIComponent(id)}/favorite`,{method:'POST',body:JSON.stringify({favorite:next})});
    if(listed)Object.assign(listed,{favorite:saved.favorite});
    if(state.job?.id===id)state.job={...state.job,favorite:saved.favorite};
    const bar=button.dataset.favoriteBar?button:null;
    if(bar){bar.textContent=next?'取消收藏':'收藏任务';bar.setAttribute('aria-pressed',next?'true':'false');bar.disabled=false;}
    const focused=document.activeElement===button;
    delete button.dataset.busy;
    refreshJobsTable();updateJobFilterCounts();
    if(focused&&!bar)$('#jobs-table-container')?.querySelector(`[data-favorite-row="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    // The filled or empty star is the confirmation; a toast for each click
    // would stack up the way it does in no mail client.
  }catch(error){button.disabled=false;delete button.dataset.busy;
    toast(error.status===404?'任务已不在任务列表中':'收藏状态未能保存，请重试。',true);
  }
}
function renameJob(button){
  const id=button.dataset.rename||button.dataset.renameRow,job=state.jobs.find(j=>j.id===id)||state.job;
  if(!job||button.disabled)return;
  const group=document.createElement('span');
  group.className='job-rename';group.setAttribute('role','group');group.setAttribute('aria-label','重命名任务');
  group.innerHTML=`<input type="text" class="job-rename-input" aria-label="任务名称" maxlength="120" value="${escapeHTML(job.name)}"><button type="button" class="text-button" data-rename-save>保存</button><button type="button" class="text-button" data-rename-keep>保留原名</button>`;
  // From the task list the editor opens beside the name, not in the narrow action column.
  const host=state.view==='jobs'?button.closest('tr')?.querySelector('.job-name'):null;
  button.hidden=true;(host||button).after(group);
  const input=group.querySelector('input'),close=()=>{group.remove();button.hidden=false;if(button.isConnected)button.focus();};
  const save=()=>runJobAction(group.querySelector('[data-rename-save]'),'正在保存…',async()=>{
    const name=input.value.trim();
    if(!name){input.focus();toast('任务名称不能为空',true);return;}
    if(name===job.name){close();return;}
    const updated=await api(`/api/jobs/${encodeURIComponent(id)}/name`,{method:'POST',body:JSON.stringify({name})});
    state.jobs=state.jobs.map(j=>j.id===id?{...j,name:updated.name}:j);
    if(state.view==='jobs')refreshJobsTable();
    if(state.job?.id===id)state.job={...state.job,name:updated.name};
    // The workbench itself is not rebuilt for a new name; only the title in its bar changes.
    const title=group.closest('.job-detail-bar')?.querySelector('strong');if(title)title.textContent=updated.name;
    // The browser tab names the open task as well.
    if(state.view==='studio'&&state.selectedId===id)document.title=documentTitle(views.studio[0],updated.name);
    close();
    await refreshJobs();
    toast(`已重命名为「${updated.name}」`);
  });
  group.querySelector('[data-rename-keep]').addEventListener('click',close);
  group.querySelector('[data-rename-save]').addEventListener('click',save);
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();save();}
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  });
  input.focus();input.select();
}
/* Deleting several tasks asks once, naming how many, then reports what happened
   to each: tasks removed elsewhere count as gone, and the rest are listed with
   the reason they stayed. */
/* Stopping several tasks asks once for the whole batch and says what it covers;
   one task that cannot be stopped does not hold back the others. */
function confirmBulkCancel(button){
  const ids=bulkStoppable();
  if(!ids.length||button.disabled)return;
  const running=ids.filter(id=>state.jobs.find(job=>job.id===id).status==='running').length,queued=ids.length-running;
  const covers=[running?`${running} 个正在运行`:null,queued?(queued===ids.length?'还在排队':`${queued} 个${queued===1?'还在':''}排队`):null].filter(Boolean).join('，');
  const group=document.createElement('span');
  group.className='job-delete-confirm job-cancel-confirm';group.setAttribute('role','group');group.setAttribute('aria-label','确认停止所选任务');
  group.innerHTML=`<span>停止所选的 ${ids.length} 个任务（${covers}）？正在进行的计算不会保留，之后可以重新运行。</span><button type="button" class="text-button" data-bulk-cancel-confirm>停止任务</button><button type="button" class="text-button" data-delete-keep>保留</button>`;
  button.hidden=true;button.after(group);
  group.querySelector('[data-delete-keep]').focus();
  const close=()=>{group.remove();button.hidden=false;if(button.isConnected)button.focus();};
  group.querySelector('[data-delete-keep]').addEventListener('click',close);
  group.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
  group.querySelector('[data-bulk-cancel-confirm]').addEventListener('click',()=>runJobAction(group.querySelector('[data-bulk-cancel-confirm]'),'正在取消…',async()=>{
    const reasons=new Map();let stopped=0;
    for(const id of ids){
      try{await api(`/api/jobs/${encodeURIComponent(id)}/cancel`,{method:'POST',body:'{}'});stopped++;}
      catch(e){if(e.status===404){stopped++;continue;}reasons.set(id,e.message);}
    }
    group.remove();
    await refreshJobs();refreshJobsTable();
    document.querySelector('#jobs-select-all')?.focus({preventScroll:true});
    if(stopped)toast(`已请求停止 ${stopped} 个任务`);
    if(reasons.size)toast(`有 ${reasons.size} 个任务未能停止：${[...new Set(reasons.values())].slice(0,2).join('；')}`,true);
  }));
}
function confirmBulkDelete(button){
  const ids=[...jobSelection].filter(id=>state.jobs.some(job=>job.id===id));
  if(!ids.length||button.disabled)return;
  const group=document.createElement('span');
  group.className='job-delete-confirm';group.setAttribute('role','group');group.setAttribute('aria-label','确认删除所选任务');
  group.innerHTML=`<span>删除所选的 ${ids.length} 个任务及其结果文件？无法恢复。</span><button type="button" class="text-button" data-bulk-confirm>确认删除</button><button type="button" class="text-button" data-delete-keep>保留</button>`;
  button.hidden=true;button.after(group);
  group.querySelector('[data-delete-keep]').focus();
  const close=()=>{group.remove();button.hidden=false;if(button.isConnected)button.focus();};
  group.querySelector('[data-delete-keep]').addEventListener('click',close);
  group.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
  group.querySelector('[data-bulk-confirm]').addEventListener('click',()=>runJobAction(group.querySelector('[data-bulk-confirm]'),'正在删除…',async()=>{
    const names=new Map(ids.map(id=>[id,state.jobs.find(job=>job.id===id)?.name||id]));
    const reasons=new Map();let gone=0;
    for(const id of ids){
      try{await api(`/api/jobs/${encodeURIComponent(id)}`,{method:'DELETE'});gone++;}
      catch(e){if(e.status===404){gone++;continue;}
        const reason=e.status===409?'任务仍在运行':e.message;reasons.set(id,reason);}
    }
    jobSelection=new Set(reasons.keys());
    const wasSelected=ids.includes(state.selectedId);
    if(wasSelected){state.selectionRequest++;state.selectedId=null;state.job=null;}
    group.remove();
    await refreshJobs();refreshJobsTable();
    rootFocus();
    if(gone)toast(`已删除 ${gone} 个任务`);
    if(reasons.size){const byReason=new Map();for(const [id,reason] of reasons)byReason.set(reason,[...(byReason.get(reason)||[]),names.get(id)]);
      toast(`有 ${reasons.size} 个任务未删除：`+[...byReason].map(([reason,names])=>`${reason}（${names.slice(0,3).join('、')}${names.length>3?' 等':''}）`).join('；'),true);}
  }));
  function rootFocus(){document.querySelector('#jobs-select-all')?.focus({preventScroll:true});}
}
/* Cancelling is asked about first (Jenkins and GitHub both confirm a stop that
   cannot be taken back), and the row says at once that the stop is on its way
   while the engine winds down. */
function confirmJobCancel(button){
  const id=button.dataset.cancelRow,job=state.jobs.find(j=>j.id===id);
  if(!job||button.disabled)return;
  const running=job.status==='running',name=job.name.length>40?job.name.slice(0,40)+'…':job.name;
  const group=document.createElement('span');
  group.className='job-delete-confirm job-cancel-confirm';group.setAttribute('role','group');group.setAttribute('aria-label','确认取消任务');
  group.innerHTML=`<span>${running?`停止「${escapeHTML(name)}」？正在进行的计算不会保留，之后可以重新运行。`:`取消排队中的「${escapeHTML(name)}」？`}</span><button type="button" class="text-button" data-cancel-confirm>取消任务</button><button type="button" class="text-button" data-cancel-keep>保留</button>`;
  const host=button.closest('tr')?.querySelector('.job-name');
  button.hidden=true;(host||button).after(group);
  group.querySelector('[data-cancel-keep]').focus();
  const close=()=>{group.remove();button.hidden=false;button.focus();};
  group.querySelector('[data-cancel-keep]').addEventListener('click',close);
  group.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
  group.querySelector('[data-cancel-confirm]').addEventListener('click',()=>runJobAction(group.querySelector('[data-cancel-confirm]'),'正在取消…',async()=>{
    const outcome=await api(`/api/jobs/${encodeURIComponent(id)}/cancel`,{method:'POST',body:'{}'})
      .then(()=>({note:running?`正在停止任务「${name}」，引擎结束后状态会变为已取消`:`已取消排队中的任务「${name}」`}))
      .catch(e=>{
        if(e.status===404)return{note:`任务「${name}」已不在任务列表中`};
        throw e;
      });
    group.remove();
    toast(outcome.note);
    await refreshJobs();
  }));
}
function confirmJobDelete(button){
  const id=button.dataset.delete||button.dataset.deleteRow,job=state.jobs.find(j=>j.id===id)||state.job;
  if(!job||button.disabled)return;
  const group=document.createElement('span');
  group.className='job-delete-confirm';group.setAttribute('role','group');group.setAttribute('aria-label','确认删除任务');
  group.innerHTML=`<span>删除「${escapeHTML(job.name)}」及其结果文件？无法恢复。</span><button type="button" class="text-button" data-delete-confirm>确认删除</button><button type="button" class="text-button" data-delete-keep>保留</button>`;
  // From the task list the question is asked beside the name, not in the narrow action column.
  const host=button.dataset.deleteRow?button.closest('tr')?.querySelector('.job-name'):null;
  button.hidden=true;(host||button).after(group);
  group.querySelector('[data-delete-keep]').focus();
  const close=()=>{group.remove();button.hidden=false;button.focus();};
  group.querySelector('[data-delete-keep]').addEventListener('click',close);
  group.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
  group.querySelector('[data-delete-confirm]').addEventListener('click',()=>runJobAction(group.querySelector('[data-delete-confirm]'),'正在删除…',async()=>{
    // Another tab may have removed the task already, and the service refuses a
    // running one; both are reported in the reader's own words.
    const outcome=await api(`/api/jobs/${encodeURIComponent(id)}`,{method:'DELETE'})
      .then(()=>({note:`已删除任务「${job.name}」`}))
      .catch(e=>{
        if(e.status===404)return{note:`任务「${job.name}」已不在任务列表中`};
        if(e.status===409)throw Object.assign(new Error('任务仍在运行，请先取消并等待它停止后再删除。'),{status:409});
        throw e;
      });
    group.remove();
    toast(outcome.note);
    const wasSelected=state.selectedId===id;
    // Drop the selection first, so no refresh in flight goes looking for the task.
    if(wasSelected){state.selectionRequest++;state.selectedId=null;state.job=null;}
    await refreshJobs();
    if(wasSelected){
      // The list simply loses the row; only the workbench has to move to another task.
      if(state.view==='studio'){
        const next=state.jobs.find(j=>j.status==='completed')||state.jobs[0];
        if(next)await selectJob(next.id);
        else{state.view='jobs';location.hash='jobs';renderMain();focusPageHeading();}
      }
    }
  }));
}
async function runJobAction(button,busyLabel,action){
  if(!button||button.dataset.busy==='true')return;
  const previous=button.textContent;
  button.dataset.busy='true';button.disabled=true;button.textContent=busyLabel;button.setAttribute('aria-busy','true');
  try{await action();}
  catch(e){toast(e.message,true);}
  finally{button.dataset.busy='';button.disabled=false;button.removeAttribute('aria-busy');if(button.isConnected)button.textContent=previous;}
}
// The list is wired by the table refresh and again by the view wiring. One
// listener per element and event keeps a click from opening several editors.
// A row opens its task on click, except for a click inside the row's own inline
// editor or delete question: "保存" and "保留" must not also open the task.
function listenOnce(el,type,handler){const key='bound'+type;if(el.dataset[key])return;el.dataset[key]='1';el.addEventListener(type,handler);}
function bindViewEvents() {
  // The task list is drawn by the page render; its controls are wired by refreshJobsTable.
  // Run it here too, so the list works the moment it appears instead of after the next poll.
  if(state.view==='jobs'&&$('#jobs-table-container'))refreshJobsTable();
  if(state.view==='cluster'&&window.bindClusterEvents)window.bindClusterEvents();
  if(state.view==='storage'&&window.bindStorageEvents)window.bindStorageEvents();
  bindCampaignViewEvents();
  document.querySelectorAll('[data-goto]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.goto)));
  document.querySelectorAll('[data-new-job]').forEach(el=>el.addEventListener('click',openJobDialog));
  document.querySelectorAll('[data-job-id]').forEach(el=>listenOnce(el,'click',event=>{if(!event.target.closest('.job-rename,.job-delete-confirm,.job-cancel-confirm'))selectJob(el.dataset.jobId);}));
  document.querySelectorAll('[data-cancel]').forEach(el=>el.addEventListener('click',()=>runJobAction(el,'正在取消…',async()=>{await api(`/api/jobs/${el.dataset.cancel}/cancel`,{method:'POST',body:'{}'});toast('已请求取消任务');await refreshJobs();})));
  document.querySelectorAll('[data-favorite-bar]').forEach(el=>el.addEventListener('click',()=>toggleFavorite(el)));
  // Rows of the task list are one tab stop each. Arrow keys move between
  // tasks, Enter opens the focused one and Space ticks it, as in mail clients.
  // bindViewEvents runs again for every page render, so the handler is attached once.
  if(!rowKeysBound){rowKeysBound=true;document.addEventListener('keydown',event=>{
    // The row actions sit outside the page tab order and are reached with the
    // arrow keys, one composite with a single tab stop (WAI-ARIA roving
    // tabindex, as in the APG grid pattern).
    const action=event.target.closest?.('#jobs-table-container tr[data-job-id] .row-action');
    const row=event.target.closest?.('#jobs-table-container tr[data-job-id]');
    if(!row||event.target!==row&&event.target!==action)return;
    const rows=[...row.parentElement.querySelectorAll('tr[data-job-id]')],index=rows.indexOf(row);
    const actions=[...row.querySelectorAll('.row-action:not([hidden]):not([disabled])')],at=actions.indexOf(action);
    const moveTo=target=>{if(!target)return;event.preventDefault();rows.forEach(item=>item.setAttribute('tabindex',item===target?'0':'-1'));target.focus();};
    if(event.key==='ArrowRight'){event.preventDefault();(action?actions[at+1]:actions[0])?.focus();}
    else if(event.key==='ArrowLeft'&&action){event.preventDefault();(actions[at-1]||row).focus();}
    else if(event.key==='ArrowDown')moveTo(rows[index+1]);
    else if(event.key==='ArrowUp')moveTo(rows[index-1]);
    else if(event.key==='Home')moveTo(rows[0]);
    else if(event.key==='End')moveTo(rows[rows.length-1]);
    else if(event.key==='Escape'&&action){event.preventDefault();moveTo(row);}
    else if(event.key==='Enter'&&row===event.target){event.preventDefault();selectJob(row.dataset.jobId);}
    else if(event.key===' '&&row===event.target){event.preventDefault();row.querySelector('[data-select-job]')?.click();}
  });}
  document.querySelectorAll('[data-prefill]').forEach(el=>el.addEventListener('click',()=>prefillJobDialog(el.dataset.prefill)));
  document.querySelectorAll('[data-rename]').forEach(el=>el.addEventListener('click',()=>renameJob(el)));
  document.querySelectorAll('[data-favorite-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();toggleFavorite(el);}));
  document.querySelectorAll('[data-rename-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();renameJob(el);}));
  document.querySelectorAll('[data-delete-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();confirmJobDelete(el);}));
  document.querySelectorAll('[data-cancel-row]').forEach(el=>listenOnce(el,'click',event=>{event.stopPropagation();confirmJobCancel(el);}));
  document.querySelectorAll('[data-delete]').forEach(el=>el.addEventListener('click',()=>confirmJobDelete(el)));
  document.querySelectorAll('[data-retry]').forEach(el=>el.addEventListener('click',()=>runJobAction(el,'正在重新提交…',async()=>{const job=await api(`/api/jobs/${el.dataset.retry}/retry`,{method:'POST',body:'{}'});toast('已重新提交任务');await refreshJobs();await selectJob(job.id||el.dataset.retry);})));
  $('#toggle-logs')?.addEventListener('click',()=>$('#inline-logs').classList.toggle('hidden'));
  $('#sequence-download')?.addEventListener('click',()=>{const job=state.job;if(!job)return;downloadBlob(new Blob([sequenceFastaText(job)+'\n'],{type:'text/plain;charset=utf-8'}),`${job.id||'foldspace'}.fasta`);toast('已下载 FASTA 文件');});
  $('#sequence-copy')?.addEventListener('click',async()=>{const button=$('#sequence-copy'),status=$('#sequence-copy-status');const ok=await copyTextToClipboard(sequenceFastaText());if(!ok){toast('复制失败，请手动选择序列',true);return;}button.textContent='已复制';if(status)status.textContent='序列已复制为 FASTA';toast('已复制 FASTA 序列');setTimeout(()=>{button.textContent='复制 FASTA';if(status)status.textContent='';},1600);});
  $('#export-job')?.addEventListener('click',()=>downloadJSON(state.job,`${state.job.id}.json`));
  document.querySelectorAll('[data-step-task]').forEach(el=>listenOnce(el,'click',()=>stepTask(Number(el.dataset.stepTask))));
  $('#copy-job-link')?.addEventListener('click',async()=>{const job=state.job,button=$('#copy-job-link');if(!job)return;const link=`${location.origin}${location.pathname}#job/${encodeURIComponent(job.id)}`;const ok=await copyTextToClipboard(link);if(!ok){toast('复制失败，请手动复制地址栏链接',true);return;}button.textContent='已复制';toast('已复制任务链接');setTimeout(()=>{if(button.isConnected)button.textContent='复制链接';},1600);});
  $('#export-interface-csv')?.addEventListener('click',()=>{if(state.job?.result)downloadInterfaceCsv(state.job);});
  window.SampleAgreement?.bind();
  window.InterfaceBonds?.bind();
  window.InterfaceArea?.bind();
  window.InterfaceOverview?.bind();
  window.Clash?.bind();
  window.ChainShape?.bind();
  window.ChainFit?.bind();
  window.Ligands?.bind();
  window.Helix?.bind();
  window.Sasa?.bind();
  window.Contact?.bind();
  window.SSBond?.bind();
  window.SourcesView?.bind();
  window.AnalysisGrid?.bind();
  window.Domains?.bind();
  window.Cavity?.bind();
  window.Rama?.bind();
  $('#dockq-ref')?.addEventListener('change',e=>{state.dockqRefId=e.target.value||null;});
  $('#dockq-receptor')?.addEventListener('change',e=>{const v=e.target.value;if(!v)return;if(v===state.dockqLig){state.dockqLig=state.dockqRec;const sel=$('#dockq-ligand');if(sel)sel.value=state.dockqLig;}state.dockqRec=v;});
  $('#dockq-ligand')?.addEventListener('change',e=>{const v=e.target.value;if(!v)return;if(v===state.dockqRec){state.dockqRec=state.dockqLig;const sel=$('#dockq-receptor');if(sel)sel.value=state.dockqRec;}state.dockqLig=v;});
  $('#dockq-run')?.addEventListener('click',async()=>{
    try{const r=await computeDockqComparison(state.dockqRefId,state.dockqRec,state.dockqLig);state.dockqResult={...r,jobId:state.job?.id||null};renderMain();}
    catch(e){toast(e.message,true);}
  });
  $('#export-jobs')?.addEventListener('click',()=>downloadJSON(filteredJobs(),'foldspace-filtered-jobs.json'));
  $('#export-jobs-csv')?.addEventListener('click',()=>downloadCSV(jobsCsv(filteredJobs()),'foldspace-filtered-jobs.csv'));
  $('#job-search')?.addEventListener('input',e=>{state.search=e.target.value;refreshJobsTable();syncJobsListHash(false);refreshJobViews();});
  $('#job-search')?.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.value){e.preventDefault();e.target.value='';state.search='';refreshJobsTable();syncJobsListHash(false);refreshJobViews();}});
  $('[data-clear-job-filters]')?.addEventListener('click',clearJobFilters);
  $('[data-empty-new-job]')?.addEventListener('click',openJobDialog);
  $('#job-filter')?.addEventListener('change',e=>{state.filter=e.target.value;refreshJobsTable();syncJobsListHash(true);refreshJobViews();});
  bindJobViews();
  document.querySelectorAll('[data-style]').forEach(el=>el.addEventListener('click',()=>{state.style=el.dataset.style;if(state.style==='surface'&&state.lowConf)toast('Surface 模式不参与低置信区域显示');document.querySelectorAll('[data-style]').forEach(b=>{b.classList.toggle('active',b===el);b.setAttribute('aria-pressed',String(b===el));});applyViewerStyle();}));
  $('#color-mode')?.addEventListener('change',e=>{state.color=e.target.value;applyViewerStyle();});
  $('#lir-apply')?.addEventListener('click',()=>{
    state.lirFillGaps=clampLirParam($('#lir-fill-gaps')?.value,0,50,10);
    state.lirMinSeg=clampLirParam($('#lir-min-seg')?.value,1,50,3);
    renderMain();
  });
  $('#lir-cutoff-apply')?.addEventListener('click',async()=>{
    const paeCutoff=clampCutoffParam($('#lir-pae-cutoff')?.value,1,30,12),
          contactCutoff=clampCutoffParam($('#lir-contact-cutoff')?.value,1,20,8);
    try{
      const rows=await applyLirCutoffs(paeCutoff,contactCutoff);
      state.lirCutoffPae=paeCutoff;state.lirCutoffContact=contactCutoff;
      state.lirCutoffActive=true;state.lirCutoffRows=rows;state.lirCutoffJobId=state.job?.id||null;
      toast(rows.length?`已按口径 PAE<${paeCutoff} Å / Cα≤${contactCutoff} Å 复算 LIR 显示与读数（存储分数保持 12/8 口径）`:`口径 PAE<${paeCutoff} Å 下无置信格，LIR 显示按空集处理`);
      renderMain();
    }catch(e){toast(e.message,true);}
  });
  $('#lir-cutoff-reset')?.addEventListener('click',()=>{
    state.lirCutoffActive=false;state.lirCutoffRows=null;state.lirCutoffJobId=null;
    renderMain();
  });
  $('#lir-cxc')?.addEventListener('click',()=>{
    const partial=state.lirExportMode==='partial';
    const text=buildCxcScript({partial});
    if(!text){toast('当前结果无 LIR 区间，不导出脚本');return;}
    downloadBlob(new Blob([text],{type:'text/plain'}),`${vizStructureFilename(partial?'-lir':'').replace(/\.(pdb|cif)$/,'')}.cxc`);
  });
  $('#lir-pml')?.addEventListener('click',()=>{
    const partial=state.lirExportMode==='partial';
    const text=buildPmlScript({partial});
    if(!text){toast('当前结果无 LIR 区间，不导出脚本');return;}
    downloadBlob(new Blob([text],{type:'text/plain'}),`${vizStructureFilename(partial?'-lir':'').replace(/\.(pdb|cif)$/,'')}.pml`);
  });
  $('#lir-export-mode')?.addEventListener('change',e=>{state.lirExportMode=e.target.value;renderMain();});
  $('#lir-struct')?.addEventListener('click',async()=>{
    const keep=buildLirKeepMap();
    if(!keep){toast('当前结果无 LIR 区间，不导出结构');return;}
    try{
      const info=viewerModelInfo();
      const response=await fetch(appUrl(info.url));
      if(!response.ok)throw new Error('结构文件读取失败');
      const text=await response.text();
      const trimmed=info.format==='cif'||info.format==='mmcif'?trimCifText(text,keep):trimPdbText(text,keep);
      downloadBlob(new Blob([trimmed],{type:'text/plain'}),vizStructureFilename('-lir'));
    }catch(e){toast(e.message,true);}
  });
  $('#lowconf-toggle')?.addEventListener('click',()=>{
    const next=(state.lowConf+1)%3, threshold=next===1?70:50;
    if(next&&state.style==='surface'){toast('Surface 模式不参与低置信区域显示');return;}
    if(next&&!lowConfidenceSelection(threshold)){toast('当前视图无逐残基置信度，无法切换低置信显示');return;}
    state.lowConf=next;
    $('#lowconf-toggle').textContent=`低置信显示：${next===1?'淡化 <70':next===2?'隐藏 <50':'关'}`;
    applyViewerStyle();
  });
  $('#iface-toggle')?.addEventListener('click',()=>{
    if(state.style==='surface'){toast('Surface 模式不参与界面残基高亮');return;}
    state.iface=!state.iface;
    $('#iface-toggle').textContent=`界面残基：${state.iface?'高亮':'关'}`;
    applyViewerStyle();
  });
  $('#contactlines-toggle')?.addEventListener('click',()=>{
    if(state.style==='surface'){toast('Surface 模式不参与接触线');return;}
    state.contactLines=!state.contactLines;
    $('#contactlines-toggle').textContent=`接触线：${state.contactLines?'显示':'关'}`;
    applyViewerStyle();
  });
  $('#model-select')?.addEventListener('change',e=>switchViewerModel(Number(e.target.value)));
  const scoreMatrixRefresh=()=>{const body=$('#score-matrix-body');if(body)body.innerHTML=scoreMatrixGridHtml(state.job,state.job.result);};
  $('#score-matrix-ll')?.addEventListener('change',e=>{state.scoreMatrixLL=e.target.value;scoreMatrixRefresh();});
  $('#score-matrix-ur')?.addEventListener('change',e=>{state.scoreMatrixUR=e.target.value;scoreMatrixRefresh();});
  document.querySelectorAll('[data-view-model]').forEach(el=>el.addEventListener('click',()=>switchViewerModel(Number(el.dataset.viewModel))));
  // renderMain re-runs this per render for fresh per-element bindings; the
  // document-level delegation listeners must register once or every render
  // stacks another copy and a single click fires N times.
  if(!bindViewEvents.bound){bindViewEvents.bound=true;
  document.addEventListener('click',e=>{const sort=e.target.closest('[data-jobs-sort]');if(!sort)return;const key=sort.dataset.jobsSort,cur=state.jobsSort||'recent';if(key==='confidence'||key==='status'){state.jobsSort=cur===key?'recent':key;}else{const first=key==='name'?key+'-asc':key+'-desc',second=key==='name'?key+'-desc':key+'-asc';if(cur===first)state.jobsSort=second;else if(cur===second)state.jobsSort='recent';else state.jobsSort=first;}saveJobsSort(state.jobsSort);refreshJobsTable();syncJobsListHash(true);refreshJobViews();const statusEl=$('#jobs-result-status');if(statusEl){const next=state.jobsSort||'recent',label=key==='confidence'?'置信度':key==='status'?'状态':key==='name'?'任务名称':'创建时间';statusEl.textContent=next==='recent'?'已恢复任务默认顺序':key==='status'?'已按状态排序：运行中、排队中、失败、已取消、已完成':`已按${label}${next.endsWith('-asc')?'升序':'降序'}排序`;}});
  document.addEventListener('click',e=>{const focus=e.target.closest('.iface-focus-btn');if(focus)focusInterfacePair(focus.dataset.a,focus.dataset.b,focus);});}
  $('#rotate-view')?.addEventListener('click',()=>{state.spinning=!state.spinning;state.viewer?.spin(state.spinning?'y':false,.3);$('#rotate-view').classList.toggle('active',state.spinning);$('#rotate-view').setAttribute('aria-pressed',String(state.spinning));});
  $('#reset-view')?.addEventListener('click',()=>{state.viewer?.zoomTo();state.viewer?.render();});
  $('#light-view')?.addEventListener('click',()=>{state.light=!state.light;state.viewer?.setBackgroundColor(state.light?'#edf1e9':'#102a34');$('#viewer-container').classList.toggle('light-viewer',state.light);state.viewer?.render();});
  $('#snapshot-view')?.addEventListener('click',()=>{if(!state.viewer)return;const link=document.createElement('a');link.href=state.viewer.pngURI();link.download=`${state.job?.name||'protein'}-structure.png`;link.click();toast('三维视图已导出');});
  $('#fullscreen-view')?.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('#viewer-container').requestFullscreen();setTimeout(()=>state.viewer?.resize(),150);}catch{toast('当前浏览器未允许全屏');}});
  document.querySelectorAll('[data-residue]').forEach(el=>el.addEventListener('click',()=>{const i=Number(el.dataset.residue),r=getResidues()[i];highlightSequence(i);if(!r||!state.viewer)return;const selection={chain:r.chain||'A',resi:r.residueNumber??r.index??r.resi??i+1};const atoms=state.viewer.getModel()?.selectedAtoms(selection)||[];const atom=atoms.find(a=>a.atom==='CA')||atoms[0];if(atom){selectAtom(atom);state.viewer.zoomTo(selection,600);state.viewer.render();}}));
  $('#refresh-environment')?.addEventListener('click',refreshEnvironment);
}

function parseFASTA(text) {const rows=text.trim().split(/\r?\n/);if(!rows.some(r=>r.trim().startsWith('>')))return [{id:'A',sequence:text.replace(/\s+/g,'').toUpperCase()}];const chains=[];let current=null;for(const line of rows){if(line.trim().startsWith('>')){current={id:String.fromCharCode(65+chains.length),label:line.trim().slice(1).trim(),sequence:''};chains.push(current);}else if(line.trim()){if(!current)throw new Error('FASTA 序列必须位于标题行之后');current.sequence+=line.replace(/\s+/g,'').toUpperCase();}}return chains;}
const STANDARD_AA='ACDEFGHIKLMNPQRSTVWY';
function invalidResidueChars(chains){let count=0;const seen=new Set(),chars=[];for(const chain of chains)for(const ch of chain.sequence){if(!STANDARD_AA.includes(ch)){count++;if(!seen.has(ch)){seen.add(ch);chars.push(ch);}}}return {count,chars};}
function formatBadChars(chars){return chars.slice(0,8).map(c=>c===' '?'空格':c).join('、')+(chars.length>8?' 等':'');}
function maxResiduesLimit(){const limit=Number(state.system?.pipeline?.maxResiduesPerTarget);return Number.isInteger(limit)&&limit>0?limit:null;}
function updateResidueCount() {
  const meta=$('#input-residue-count');if(!meta)return;
  try {
    const chains=parseFASTA($('#sequence-input').value),total=chains.reduce((n,c)=>n+c.sequence.length,0);
    const batch=$('#input-mode')?.value==='batch',limit=maxResiduesLimit();
    if(!total){meta.textContent='0 个残基';meta.classList.remove('is-invalid');return;}
    const label=`${total} 个残基 · ${chains.length} ${batch?'个独立任务':'条链'}`;
    const empty=chains.find(c=>!c.sequence),invalid=invalidResidueChars(chains);
    const overLimit=limit?(batch?chains.find(c=>c.sequence.length>limit):(total>limit?{length:total}:null)):null;
    if(empty){meta.textContent=`${label} · 链 ${empty.label||empty.id} 缺少序列`;meta.classList.add('is-invalid');}
    else if(invalid.count){meta.textContent=`${label} · 含 ${invalid.count} 个不支持字符：${formatBadChars(invalid.chars)}`;meta.classList.add('is-invalid');}
    else if(overLimit){meta.textContent=batch?`${label} · 链 ${overLimit.label||overLimit.id} 长度 ${overLimit.sequence.length} 个残基，超过上限 ${limit}`:`${label} · 超过当前上限 ${limit} 个残基`;meta.classList.add('is-invalid');}
    else{meta.textContent=label;meta.classList.remove('is-invalid');}
  } catch { meta.textContent='请检查 FASTA 格式';meta.classList.add('is-invalid'); }
}
async function loadExample() {
  const initialSequence=$('#sequence-input').value;
  const button=$('#load-example-button');button.disabled=true;
  try {
    if(!state.example)state.example=await api('/api/examples/ubiquitin-afdb');
    // A delayed example must not overwrite text entered while the request was pending.
    if($('#sequence-input').value!==initialSequence)return;
    const example=state.example;
    $('#sequence-input').value=(example.chains||[]).map(c=>`>Chain_${c.id}\n${c.sequence}`).join('\n');
    if(!$('#job-name').value)$('#job-name').value=example.name||'Ubiquitin B · 参考结构';updateResidueCount();
  }catch(e){toast(e.message,true);}finally{button.disabled=false;}
}
function jobEngines() {
  const workerMode=state.system.pipeline?.predictionMode==='workers';
  const list=state.engines.length?state.engines:[{id:'reference',name:'参考结构',available:true},...['alphafold3','alphafold2','colabfold'].map(id=>({id,name:engineNames[id],available:false}))];
  return list.map(engine=>workerMode&&engine.id!=='reference'?{...engine,available:false,viaCampaign:true}:engine);
}
function saveEngineDraft() {
  if(!state.parametersEngine)return;
  state.engineDrafts[state.parametersEngine]={seeds:$('#job-seeds').value,samples:$('#job-samples').value,recycles:$('#job-recycles').value};
}
function renderSubmissionRoute() {
  const selected=jobEngines().find(e=>e.id===state.selectedEngine);
  const root=$('#submission-route');if(!root)return;
  const batch=$('#input-mode').value==='batch';
  if(selected?.viaCampaign||batch){
    root.innerHTML=`<div><strong>${selected?.viaCampaign?'常驻模型任务通过批次管线提交':'大规模任务使用批次管线'}</strong><p>${selected?.viaCampaign?'在那里选择序列库与 MSA 策略、执行位置，并跟踪每个目标。':'这里适合最多 200 条独立序列；更多目标可通过文件流式导入并逐项恢复。'} 当前表单内容会保留。</p></div><button type="button" class="button button-secondary" id="open-batch-route">打开批次管线 ↗</button>`;
    $('#open-batch-route').onclick=()=>{$('#job-dialog').close();navigate('campaigns');$('#campaign-name')?.focus();};
  }else if(selected&&!selected.available){
    root.innerHTML='<span>查看引擎缺少的配置与接入方式。</span><button type="button" class="button button-secondary" id="open-engine-route">查看运行环境 ↗</button>';
    $('#open-engine-route').onclick=()=>{$('#job-dialog').close();navigate('environment');};
  }else root.innerHTML='';
}
function renderEngineOptions() {
  const engines=jobEngines();
  $('#engine-options').innerHTML=engines.map(engine=>`<button type="button" class="engine-option ${state.selectedEngine===engine.id?'selected':''} ${!engine.available?'unavailable':''}" data-engine="${escapeHTML(engine.id)}" aria-pressed="${state.selectedEngine===engine.id}" title="${escapeHTML(engine.viaCampaign?'从批次管线提交到常驻模型节点':engine.description||'')}"><i class="engine-dot"></i><strong>${escapeHTML(engineNames[engine.id]||engine.name)}</strong><small>${engine.id==='reference'?'公开结果回放':engine.viaCampaign?'从批次管线提交':engine.available?'已配置运行器':'尚未配置'}</small></button>`).join('');
  $('#engine-options').querySelectorAll('[data-engine]').forEach(el=>el.addEventListener('click',()=>{
    if(state.submitting)return;
    saveEngineDraft();state.selectedEngine=el.dataset.engine;renderEngineOptions();
  }));
  const selected=engines.find(e=>e.id===state.selectedEngine);
  if(state.parametersEngine!==state.selectedEngine){
    const draft=state.engineDrafts[state.selectedEngine]||{seeds:'1',samples:selected?.defaultNumSamples||1,recycles:state.selectedEngine==='alphafold3'?10:3};
    $('#job-seeds').value=draft.seeds;$('#job-samples').value=draft.samples;$('#job-recycles').value=draft.recycles;
    state.parametersEngine=state.selectedEngine;
  }
  $('#job-samples').max=selected?.maxNumSamples||20;
  for(const id of ['job-samples','job-recycles','job-seeds'])$('#'+id).disabled=state.selectedEngine==='reference'||state.submitting;
  document.querySelector('label[for="job-samples"]').textContent=state.selectedEngine==='colabfold'?'每种子模型数量':state.selectedEngine==='alphafold3'?'每种子扩散样本数':state.selectedEngine==='alphafold2'?'每模型预测数':'参考结构数量';
  $('#engine-caption').textContent=state.system.pipeline?.predictionMode==='workers'?'当前为常驻节点模式':'按本地运行器配置';
  $('#engine-note').textContent=state.selectedEngine==='reference'?'参考体验读取已发布结构及真实置信度，支持内置示例的原始序列。使用“载入示例”即可体验完整流程。':selected?.viaCampaign?'真实模型由常驻节点连续处理批次目标。具体可用性由批次管线中的引擎和数据库预检给出。':selected?.available?'任务将由已配置的真实引擎执行，输入与参数随结果保存。':'此引擎尚未配置，可在运行环境中查看接入方式。';
  $('#submit-job-button').disabled=state.submitting||!selected?.available;
  renderSubmissionRoute();
}
// Job form errors (WCAG 3.3.1 / 3.3.3): the message sits in a role=alert summary
// that can take focus; the offending field also gets aria-invalid and
// aria-describedby so it is tied to the message, and focus moves to that field
// (or to the summary when no single field owns the error). Editing the field
// clears its invalid state.
function clearJobFormError() {
  for(const id of ['job-name','sequence-input','job-seeds','job-samples','job-recycles']){
    const field=$('#'+id);if(!field)continue;
    field.removeAttribute('aria-invalid');
    const base=field.dataset.baseDescribedby||'';if(base)field.setAttribute('aria-describedby',base);else field.removeAttribute('aria-describedby');
  }
  const error=$('#form-error');if(error){error.textContent='';error.removeAttribute('data-pending');}
}
/* The top-bar marker for a job submission or an import that is still running,
   so a dismissed dialog does not leave the page without any sign of work. */
function updatePendingRequest(){
 const marker=$('#pending-request');if(!marker)return;
 const label=state.submitting?'正在提交任务…':state.importing?'正在导入结构…':'';
 marker.hidden=!label;$('#pending-request-label').textContent=label;
}
function showJobFormError(message) {
  const error=$('#form-error');if(!error)return;
  const fieldId=/每种子|采样|模型预测数/.test(message)?'job-samples':/Recycles/.test(message)?'job-recycles':/随机种子/.test(message)?'job-seeds':/FASTA|序列|链/.test(message)?'sequence-input':/任务名称/.test(message)?'job-name':null;
  const apply=()=>{error.textContent=message;};
  if(error.textContent===message){error.textContent='';requestAnimationFrame(apply);}else apply();
  if(fieldId){
    const field=$('#'+fieldId);if(field){
      if(!('baseDescribedby' in field.dataset))field.dataset.baseDescribedby=field.getAttribute('aria-describedby')||'';
      field.setAttribute('aria-invalid','true');
      const base=field.dataset.baseDescribedby||'';field.setAttribute('aria-describedby',base?base+' form-error':'form-error');
      field.focus();return;
    }
  }
  error.focus();
}
// A task can seed a new one only when its input chains and sampling settings are on record.
function canRefill(job) {
  return !!job&&job.engine!=='import'&&Array.isArray(job.chains)&&job.chains.length>0&&Array.isArray(job.seeds)&&job.seeds.length>0;
}
// Copy a task's input into the new-prediction form without submitting, so the
// settings can be adjusted (a new seed, another engine) before running again.
function prefillJobDialog(id) {
  const job=state.jobs.find(item=>item.id===id)||(state.job?.id===id?state.job:null);
  if(!canRefill(job)){toast('这条任务没有可复用的序列和参数。',true);return;}
  const engines=jobEngines(),known=engines.some(engine=>engine.id===job.engine);
  const engine=known?job.engine:'reference';
  $('#job-name').value=`${job.name} 副本`.slice(0,120);
  $('#sequence-input').value=job.chains.map(chain=>`>Chain_${chain.id}\n${chain.sequence}`).join('\n');
  $('#job-priority').value=job.priority==='high'?'high':'normal';
  $('#input-mode').value='complex';
  state.engineDrafts[engine]={seeds:job.seeds.join(','),samples:String(job.numSamples||1),recycles:String(job.numRecycles||3)};
  state.selectedEngine=engine;state.parametersEngine=null;
  openJobDialog();updateResidueCount();
  if(!known||!engines.find(item=>item.id===job.engine)?.available)toast('这条任务使用的引擎当前不可用，可选择其他引擎后再提交。',true);
}
function openJobDialog() {clearJobFormError();renderEngineOptions();$('#job-dialog').showModal();$('#job-dialog').scrollTop=0;if(!$('#sequence-input').value)loadExample();setTimeout(()=>$('#job-name').focus(),50);}
async function showAcceptedJob(job,request) {
  state.jobs=[job,...state.jobs.filter(item=>item.id!==job.id)];
  if(request===state.selectionRequest){
    state.selectionRequest++;state.job=job;state.selectedId=job.id;
    localStorage.setItem('foldspace.selectedJob',job.id);
    state.view='studio';location.hash='studio';renderMain();focusPageHeading();
  }else if(state.view==='jobs')refreshJobsTable();
  try {await refreshJobs();}
  catch(error){setServiceState(error.message);toast(`任务 ${job.id.slice(0,12)} 已接收。列表暂未更新，恢复连接后继续跟踪。`,true);}
}
async function submitJob(event) {event.preventDefault();if(state.submitting||!jobEngines().find(e=>e.id===state.selectedEngine)?.available)return;clearJobFormError();const button=$('#submit-job-button'),submissionRequest=state.selectionRequest;state.submitting=true;updatePendingRequest();button.disabled=true;button.textContent='正在提交…';$('#job-form').setAttribute('aria-busy','true');try{const name=$('#job-name').value.trim();if(!name)throw new Error('请填写任务名称');const sequenceText=$('#sequence-input').value.trim();if(!sequenceText)throw new Error('请填写蛋白序列或多链 FASTA');const chains=parseFASTA(sequenceText),seeds=$('#job-seeds').value.split(/[,\s]+/).filter(Boolean).map(Number);
const emptyChain=chains.find(c=>!c.sequence);if(emptyChain)throw new Error(`链 ${emptyChain.label||emptyChain.id} 缺少氨基酸序列，请删除空白标题行或补充序列`);
const badResidues=invalidResidueChars(chains);if(badResidues.count)throw new Error(`序列中只能使用标准氨基酸字母（ACDEFGHIKLMNPQRSTVWY）；发现 ${badResidues.count} 个不支持字符：${formatBadChars(badResidues.chars)}。请删除后再试`);
if($('#input-mode').value!=='batch'&&chains.length>26)throw new Error('单个预测最多支持 26 条蛋白链，请拆分为多个任务或改用批量模式');
const residueLimit=maxResiduesLimit();
if(residueLimit){
  if($('#input-mode').value==='batch'){const over=chains.find(c=>c.sequence.length>residueLimit);if(over)throw new Error(`链 ${over.label||over.id} 长度 ${over.sequence.length} 个残基，超过当前上限 ${residueLimit}（PROTEIN_STUDIO_MAX_RESIDUES），请缩短或拆分序列`);}
  else{const total=chains.reduce((n,c)=>n+c.sequence.length,0);if(total>residueLimit)throw new Error(`序列总长度 ${total} 个残基，超过当前上限 ${residueLimit}（PROTEIN_STUDIO_MAX_RESIDUES），请拆分为多个任务或缩短序列`);}
}
if(!seeds.length||seeds.some(n=>!Number.isInteger(n)||n<0))throw new Error('随机种子需要是非负整数，用逗号分隔');
if(seeds.length>20)throw new Error(`随机种子最多 20 个，当前为 ${seeds.length} 个，请减少后重试`);
if(new Set(seeds).size!==seeds.length)throw new Error('随机种子不能重复，请删除重复值');
const selectedEngine=jobEngines().find(e=>e.id===state.selectedEngine),maxSamples=selectedEngine?.maxNumSamples||20;
const numSamples=Number($('#job-samples').value),numRecycles=Number($('#job-recycles').value);
if(!Number.isInteger(numSamples)||numSamples<1||numSamples>maxSamples)throw new Error(`每种子采样数需为 1–${maxSamples} 的整数`);
if(state.selectedEngine==='alphafold2'&&chains.length===1&&numSamples!==1)throw new Error('AlphaFold 2 单体预测每次只生成 1 个模型，请将每模型预测数设为 1，并通过多个随机种子增加结果');
if(!Number.isInteger(numRecycles)||numRecycles<1||numRecycles>50)throw new Error('Recycles 需为 1–50 的整数');
const payload={name,engine:state.selectedEngine,chains,seeds,numSamples,numRecycles,priority:$('#job-priority').value,preset:chains.length>1?'multimer':'monomer',example:'ubiquitin-afdb'};let job;if($('#input-mode').value==='batch'){if(chains.length>200)throw new Error('此表单每批最多 200 条序列，请使用“打开批次管线”流式导入文件');const batch=await api('/api/jobs/batch',{method:'POST',body:JSON.stringify({jobs:chains.map((chain,index)=>({...payload,name:`${payload.name.slice(0,80)} · ${chain.label?.slice(0,30)||index+1}`,chains:[{id:'A',sequence:chain.sequence}],preset:'monomer'}))})});job=batch.jobs[0];toast(`已提交 ${batch.count} 个独立预测任务`);}else{job=await api('/api/jobs',{method:'POST',body:JSON.stringify(payload)});toast('任务已提交，开始跟踪执行进展');}$('#job-dialog').close();await showAcceptedJob(job,submissionRequest);}catch(error){showJobFormError(error.message);
  // The error lives in the dialog. If the reader dismissed it while the request
  // was in flight, bring it back so the failure is not written where nobody sees it.
  const dialog=$('#job-dialog');if(state.submitting&&dialog&&!dialog.open)dialog.showModal();}finally{state.submitting=false;updatePendingRequest();$('#job-form').removeAttribute('aria-busy');button.innerHTML=icon('play')+'提交任务';renderEngineOptions();}}

const IMPORT_STRUCTURE_EXT=/\.(pdb|cif|mmcif)$/i,IMPORT_CONFIDENCE_EXT=/\.(json|npz|npy)$/i,IMPORT_ENTRY_LIMIT=10*1024*1024,IMPORT_DECOMPRESSED_TOTAL=40*1024*1024;
async function decompressBytes(bytes,format) {
  // Native Compression Streams (Baseline since May 2023 per MDN):
  // blob.stream().pipeThrough(new DecompressionStream(format)).
  if(typeof DecompressionStream==='undefined')throw new Error('当前浏览器不支持原生解压（DecompressionStream），请先解压后上传');
  try {
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }catch(error){throw new Error('解压失败，压缩数据可能已损坏：'+(error&&error.message?error.message:''));}
}
async function gunzipBytes(bytes) {
  if(!(bytes[0]===0x1f&&bytes[1]===0x8b))throw new Error('不是有效的 gzip 文件（缺少 1f 8b 魔数）');
  return decompressBytes(bytes,'gzip');
}
function zipCentralEntries(bytes) {
  // Walks the archive exactly as the PKWARE APPNOTE prescribes: locate the
  // end-of-central-directory record, then read central-directory entries —
  // scanning local headers is invalid. Sizes come from the central copy, so
  // flag-bit-3 (data-descriptor) archives whose local sizes are zero decode
  // correctly. ZIP64 sentinels and multi-volume archives refuse honestly.
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>view.getUint16(o,true),u32=o=>view.getUint32(o,true);
  let eocd=-1;const floor=Math.max(0,bytes.length-(22+65535));
  for(let i=bytes.length-22;i>=floor;i--)if(u32(i)===0x06054b50){eocd=i;break;}
  if(eocd<0)throw new Error('不是有效的 zip 归档（找不到结束目录记录）');
  if(u16(eocd+4)!==0||u16(eocd+6)!==0)throw new Error('多分卷 zip 不支持，请合并后再上传');
  const entries=u16(eocd+10),cdSize=u32(eocd+12),cdOffset=u32(eocd+16);
  if(entries===0xffff||cdSize===0xffffffff||cdOffset===0xffffffff)throw new Error('ZIP64 归档暂不支持，请解压后再上传');
  if(cdOffset+cdSize>bytes.length)throw new Error('zip 中央目录越界，归档可能已损坏');
  const out=[];let p=cdOffset;
  for(let n=0;n<entries;n++) {
    if(p+46>bytes.length||u32(p)!==0x02014b50)throw new Error('zip 中央目录损坏');
    const flags=u16(p+8),method=u16(p+10),csize=u32(p+20),usize=u32(p+24),nameLen=u16(p+28),extraLen=u16(p+30),commentLen=u16(p+32),disk=u16(p+34),local=u32(p+42);
    if(disk===0xffff||local===0xffffffff)throw new Error('ZIP64 归档暂不支持，请解压后再上传');
    if(disk!==0)throw new Error('多分卷 zip 不支持，请合并后再上传');
    const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nameLen));
    p+=46+nameLen+extraLen+commentLen;
    if(name.endsWith('/'))continue;
    out.push({name,flags,method,csize,usize,local});
  }
  return out;
}
async function readZipEntry(bytes,entry) {
  // Data offset comes from the LOCAL header (its name/extra lengths may differ
  // from the central copy) while the byte count comes from the central
  // directory. Store = method 0, DEFLATE = method 8 (raw RFC 1951 stream).
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(entry.local+30>bytes.length||view.getUint32(entry.local,true)!==0x04034b50)throw new Error('zip 本地头损坏：'+entry.name);
  const start=entry.local+30+view.getUint16(entry.local+26,true)+view.getUint16(entry.local+28,true);
  if(start+entry.csize>bytes.length)throw new Error('zip 条目数据越界：'+entry.name);
  const data=bytes.subarray(start,start+entry.csize);
  if(entry.method===0)return data;
  if(entry.method===8)return decompressBytes(data,'deflate-raw');
  throw new Error('zip 条目使用了不支持的压缩方式（method '+entry.method+'）：'+entry.name);
}
function bindStructureDrop() {
  const overlay=$('#drop-overlay');if(!overlay)return;
  let depth=0;
  const hasFiles=event=>Array.from(event.dataTransfer?.types||[]).includes('Files');
  const blocked=()=>[...document.querySelectorAll('dialog[open]')].some(dialog=>dialog.id!=='import-dialog');
  const hide=()=>{depth=0;overlay.classList.remove('is-active');};
  // On the campaign page a dropped FASTA/JSONL belongs to the batch import form,
  // so it fills #campaign-file and triggers the existing preview instead of
  // being rejected by the structure-only import path.
  const CAMPAIGN_DROP_EXT=/\.(fa|fasta|faa|fas|jsonl|ndjson)$/i;
  const campaignDrop=file=>state.view==='campaigns'&&CAMPAIGN_DROP_EXT.test(file?.name||'');
  const syncOverlayHint=()=>{
    const hint=$('#drop-overlay-hint');if(!hint)return;
    hint.textContent=campaignDropAllowed()
      ?'支持 .fa / .fasta / .faa / .jsonl 批次文件，或 .pdb / .cif / .mmcif / .zip / .gz 结构文件'
      :'支持 .pdb / .cif / .mmcif / .zip / .gz（10 MiB 以内），在浏览器本地解析';
  };
  const campaignDropAllowed=()=>state.view==='campaigns'&&!!document.querySelector('#campaign-file')&&!document.querySelector('#campaign-file').disabled;
  document.addEventListener('dragenter',event=>{
    if(!hasFiles(event))return;
    event.preventDefault();
    if(blocked())return;
    syncOverlayHint();
    depth++;overlay.classList.add('is-active');
  });
  document.addEventListener('dragover',event=>{
    if(!hasFiles(event))return;
    event.preventDefault();
    if(blocked())return;
    event.dataTransfer.dropEffect='copy';
  });
  document.addEventListener('dragleave',event=>{
    if(!hasFiles(event))return;
    depth=Math.max(0,depth-1);
    if(!depth)overlay.classList.remove('is-active');
  });
  document.addEventListener('drop',event=>{
    if(!hasFiles(event))return;
    event.preventDefault();hide();
    if(blocked())return;
    const files=Array.from(event.dataTransfer?.files||[]);
    if(!files.length)return;
    if(files.length>1){toast(campaignDropAllowed()?'一次只能拖入一个文件，请单独拖入':'一次只能导入一个结构文件，请单独拖入 .pdb / .cif / .mmcif 或压缩包',true);return;}
    if(campaignDrop(files[0])){
      const input=$('#campaign-file');
      if(input&&!input.disabled){
        try{input.files=event.dataTransfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));toast(`已将 ${files[0].name} 填入批次文件，确认预览后提交`);return;}catch{}
      }else{toast('批次正在导入，请稍候再拖入文件',true);return;}
    }
    prepareImport(files[0]);
  });
  window.addEventListener('dragend',hide);
  window.addEventListener('blur',hide);
}
async function prepareImport(file) {
  if(!file)return;
  if(file.size>10*1024*1024){toast('结构文件超过10 MiB，请通过运行器接入较大结果',true);return;}
  if(!IMPORT_STRUCTURE_EXT.test(file.name)&&!/\.(zip|gz)$/i.test(file.name)){toast('仅支持 .pdb / .cif / .mmcif 结构文件或 .zip / .gz 压缩包',true);return;}
  let structureFile=file,confidenceFiles=[],members=[];
  try {
    if(/\.zip$/i.test(file.name)) {
      const bytes=new Uint8Array(await file.arrayBuffer()),entries=zipCentralEntries(bytes);
      const structures=entries.filter(e=>IMPORT_STRUCTURE_EXT.test(e.name));
      if(!structures.length)throw new Error('zip 内未找到结构文件（.pdb/.cif/.mmcif）'+(entries.some(e=>/\.gz$/i.test(e.name))?'，且内含 .gz 嵌套压缩需先解压该层':''));
      if(structures.length>1)throw new Error('zip 内有多个结构文件（'+structures.map(e=>e.name).join('、')+'），请只保留一个');
      const wanted=new Set([...structures,...entries.filter(e=>IMPORT_CONFIDENCE_EXT.test(e.name))]);
      let total=0;
      for(const entry of entries) {
        if(!wanted.has(entry))continue;
        if(entry.flags&0x1)throw new Error('zip 内条目已加密，请解密后再上传：'+entry.name);
        const out=await readZipEntry(bytes,entry);
        total+=out.length;
        if(total>IMPORT_DECOMPRESSED_TOTAL)throw new Error('解压总量超过 40 MiB 上限，已中止');
        if(out.length>IMPORT_ENTRY_LIMIT)throw new Error(entry.name+' 解压后超过 10 MiB，请通过运行器接入较大结果');
        if(entry===structures[0])structureFile=new File([out],entry.name);
        else confidenceFiles.push(new File([out],entry.name));
        members.push(entry.name);
      }
    }else if(/\.gz$/i.test(file.name)) {
      const out=await gunzipBytes(new Uint8Array(await file.arrayBuffer()));
      if(out.length>IMPORT_ENTRY_LIMIT)throw new Error('结构解压后超过 10 MiB，请通过运行器接入较大结果');
      const inner=file.name.replace(/\.gz$/i,'');
      if(/\.zip$/i.test(inner))throw new Error('暂不支持嵌套压缩（.zip.gz），请先解压外层');
      if(!IMPORT_STRUCTURE_EXT.test(inner))throw new Error('解压后的 '+inner+' 不是结构文件（.pdb/.cif/.mmcif）');
      structureFile=new File([out],inner);members.push(inner);
    }
  }catch(error){toast(error.message,true);return;}
  state.importFile=structureFile;state.importConfidenceFiles=confidenceFiles;
  $('#import-filename').textContent=structureFile.name;
  const jobName=importedJobName(structureFile);
  $('#import-jobname').textContent=jobName!==structureFile.name?`，任务名称：${jobName}`:'';
  $('#import-members').textContent=members.length>1?`（压缩包内 ${members.length} 个文件：${members.slice(0,8).join('、')}${members.length>8?' 等':''}）`:'';
  $('#import-source').value='unknown';$('#confidence-files').value='';$('#import-error').textContent='';$('#import-dialog').showModal();$('#import-source').focus();$('#structure-file').value='';
}
/* An imported job is named after its file without the structure extension, so
   "1CRN.pdb" becomes "1CRN" and "model.pdb.gz" becomes "model". */
function importedJobName(file){
  let name=String(file?.name||'').trim();
  for(let pass=0;pass<2&&/\.(pdb|cif|mmcif|gz|zip)$/i.test(name);pass++)name=name.replace(/\.(pdb|cif|mmcif|gz|zip)$/i,'');
  return name.trim()||String(file?.name||'').trim()||'导入结构';
}
function showImportError(message) {
  const error=$('#import-error');if(!error)return;
  const apply=()=>{error.textContent=message;};
  if(error.textContent===message){error.textContent='';requestAnimationFrame(apply);}else apply();
  error.focus();
}
async function importStructure(event) {
  event.preventDefault();const file=state.importFile;if(!file)return;const button=$('#confirm-import'),submissionRequest=state.selectionRequest;if(button.disabled)return;button.disabled=true;state.importing=true;updatePendingRequest();$('#import-form').setAttribute('aria-busy','true');const errorEl=$('#import-error');if(errorEl)errorEl.textContent='';
  try {
    const text=await file.text(),format=/\.(cif|mmcif)$/i.test(file.name)?'mmcif':'pdb';
    let confidence=null;const binaries=[];
    // Confidence files come from the input element plus any entries extracted
    // from a zip upload in prepareImport; .gz items decompress on the fly.
    const attachments=[...$('#confidence-files').files,...(state.importConfidenceFiles||[])];
    for(const item of attachments){
      if(item.size>10*1024*1024)throw new Error('单个置信度文件超过10 MiB');
      let name=item.name,bytes=null;
      if(/\.gz$/i.test(name)){
        bytes=await gunzipBytes(new Uint8Array(await item.arrayBuffer()));
        if(bytes.length>IMPORT_ENTRY_LIMIT)throw new Error(name+' 解压后超过10 MiB');
        name=name.replace(/\.gz$/i,'');
      }
      if(/\.(npz|npy)$/i.test(name)){
        // Boltz pae_*.npz / Chai-1 or generic NumPy .npy PAE matrix, parsed
        // server-side from the official numpy.lib.format layout; the base64
        // round trip keeps the existing JSON import API unchanged.
        const buffer=bytes||new Uint8Array(await item.arrayBuffer());let binary='';
        for(let i=0;i<buffer.length;i+=0x8000)binary+=String.fromCharCode(...buffer.subarray(i,i+0x8000));
        binaries.push({name,data:btoa(binary)});
        continue;
      }
      let data;try{data=JSON.parse(bytes?new TextDecoder().decode(bytes):await item.text());}catch{throw new Error(name+' 不是有效的 JSON 文件');}
      if(Array.isArray(data))data=data[0];
      if(!data||typeof data!=='object'||Array.isArray(data))throw new Error(name+' 应为置信度对象或单对象数组');
      confidence={...(confidence||{}),...data};
    }
    if(binaries.length>1)throw new Error('最多选择一个 PAE 矩阵文件（.npy / .npz）');
    const payload={name:importedJobName(file),structureText:text,format,source:$('#import-source').value,...(confidence?{confidence}:{}),...(binaries.length?{confidenceBinary:binaries}:{})};
    const body=JSON.stringify(payload);if(new Blob([body]).size>12*1024*1024)throw new Error('结构与置信度的合计请求超过12 MiB，请通过模型运行器接入');
    const job=await api('/api/import',{method:'POST',body});$('#import-dialog').close();state.importFile=null;state.importConfidenceFiles=null;toast('结构与可用分析结果已导入');await showAcceptedJob(job,submissionRequest);
  }catch(error){showImportError(error.message);
  // As for the job dialog: an error after the reader dismissed the dialog would
  // otherwise be written where nobody sees it.
  const dialog=$('#import-dialog');if(state.importing&&dialog&&!dialog.open){dialog.showModal();$('#import-error')?.focus();}}finally{state.importing=false;updatePendingRequest();$('#import-form').removeAttribute('aria-busy');button.disabled=false;}
}

// A task that ends while the person is somewhere else gets one message with a
// way to open the result (Carbon and Fluent: a system message about something
// that finished elsewhere carries a call to action). The first poll only
// records what is running; a task open in the studio speaks for itself.
let knownJobs=null;
const TASK_ENDED=new Set(['completed','failed','cancelled']);
function notifyFinishedTasks(before,jobs){
  if(!before||!$('#toast-container'))return;
  const ended=before.filter(old=>(old.status==='running'||old.status==='queued')).map(old=>jobs.find(job=>job.id===old.id))
    .filter(job=>job&&TASK_ENDED.has(job.status)&&!(state.view==='studio'&&state.selectedId===job.id));
  if(!ended.length)return;
  if(ended.length>3){
    const failed=ended.filter(job=>job.status==='failed').length;
    toast(`${ended.length} 个任务已结束${failed?`，其中 ${failed} 个失败`:''}`,false,{label:'查看',run:()=>navigate('jobs')});
    return;
  }
  const word={completed:'已完成',failed:'失败',cancelled:'已取消'};
  for(const job of ended){
    const name=job.name.length>40?job.name.slice(0,40)+'…':job.name;
    toast(`任务「${name}」${word[job.status]}`,job.status==='failed',{label:'查看',run:()=>selectJob(job.id)});
  }
}
async function refreshJobs() {
  const response=await api('/api/jobs');const jobs=Array.isArray(response)?response:response.jobs||[];const listChanged=JSON.stringify(state.jobs.map(j=>[j.id,j.status,j.updatedAt,j.name,j.cancelRequested]))!==JSON.stringify(jobs.map(j=>[j.id,j.status,j.updatedAt,j.name,j.cancelRequested]));state.jobs=jobs;$('#nav-job-count').textContent=String(jobs.length);notifyFinishedTasks(knownJobs,jobs);knownJobs=jobs;showBusyIcon(jobs.some(job=>job.status==='running'||job.status==='queued'));
  if(state.view==='jobs'&&listChanged)refreshJobsTable();
  if(state.selectedId){const listed=jobs.find(j=>j.id===state.selectedId);if(listed&&(!state.job||listed.updatedAt!==state.job.updatedAt||listed.status!==state.job.status)){const selectedId=state.selectedId,request=state.selectionRequest;// A task deleted while this refresh was in flight is simply no longer selected.
      const job=await api(`/api/jobs/${encodeURIComponent(selectedId)}`).catch(e=>{if(e.status===404)return null;throw e;});if(job&&state.selectedId===selectedId&&state.selectionRequest===request){state.job=job;if(state.view==='studio')renderMain();}}}
}
function setServiceState(error=null) {
  state.error=error;
  $('#connection-dot').classList.toggle('off',Boolean(error));
  $('#connection-label').textContent=error?'连接暂时中断':'本地服务已连接';
  $('#service-notice').classList.toggle('hidden',!error);
  $('#service-notice-text').textContent=error?'暂时无法更新服务数据，当前内容保留。系统会自动重连，也可立即重试。 '+error:'';
}
async function pollWorkspace() {
  if(state.polling)return;
  state.polling=true;const reconnect=$('#reconnect-service');reconnect.disabled=true;
  try {
    if(state.error){state.system=await api('/api/system');state.engines=state.system.engines||[];window.configurePublicDemo?.(state.system.publicDemo);if($('#job-dialog').open)renderEngineOptions();}
    await refreshJobs();
    if(!state.job&&state.jobs.length){
      const chosen=state.jobs.find(j=>j.status==='completed')||state.jobs[0];
      const request=state.selectionRequest;
      const job=await api(`/api/jobs/${encodeURIComponent(chosen.id)}`);
      if(!state.job&&request===state.selectionRequest){state.selectedId=chosen.id;state.job=job;renderMain();}
    }
    if(state.view==='campaigns'||state.view==='databases')await refreshCampaignData();
    setServiceState();
  }catch(error){setServiceState(error.message);}finally{state.polling=false;reconnect.disabled=false;}
}
async function initialize() {
  hydrateIcons();state.view=views[location.hash.slice(1)]?location.hash.slice(1):/^#jobs\?/.test(location.hash||'')&&readJobsListHash()?'jobs':/^#campaigns\?/.test(location.hash||'')&&readBatchListHash(location.hash.slice(11),true)?'campaigns':'studio';renderMain();
  document.querySelectorAll('.nav-item').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.view)));document.querySelector('.skip-link')?.addEventListener('click',e=>{e.preventDefault();$('#content')?.focus();});
  $('#new-job-button').addEventListener('click',()=>{if(['campaigns','cluster'].includes(state.view)){navigate('campaigns');$('#campaign-name')?.focus();}else openJobDialog();});
  $('#job-form').addEventListener('input',event=>{if(event.target?.getAttribute?.('aria-invalid')==='true')clearJobFormError();});$('#job-form').addEventListener('submit',submitJob);$('#load-example-button').addEventListener('click',loadExample);$('#sequence-input').addEventListener('input',updateResidueCount);$('#input-mode').addEventListener('change',()=>{updateResidueCount();renderSubmissionRoute();});
  // While a submission is in flight the dialog stays open (form-pattern guidance
   // for long operations): Escape and the close buttons wait for the request.
  // Dismissing a dialog mid-request hides its busy button, so say that the
  // request is still running; the result arrives as a toast or a reopened dialog.
  document.querySelectorAll('[data-close-dialog]').forEach(el=>el.addEventListener('click',()=>$('#job-dialog').close()));$('#help-button').addEventListener('click',openHelp);$('[data-close-help]').addEventListener('click',()=>$('#help-dialog').close());
  // Keyboard navigation following the Gmail / GitHub / Linear "g then key"
  // convention: G then 1-9 jumps to the matching sidebar view, ? opens this
  // help dialog. Ignored while typing, with modifiers, or with a dialog open.
  let goPending=false,goTimer=null;
  const resetGo=()=>{goPending=false;if(goTimer)clearTimeout(goTimer);goTimer=null;};
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
    const target=event.target;if(target&&target.closest&&target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(document.querySelector('dialog[open]')){resetGo();return;}
    const order=[...document.querySelectorAll('.nav-item')].map(el=>el.dataset.view);
    if(goPending){
      const digit=/^[1-9]$/.test(event.key)&&!event.shiftKey?Number(event.key):0;resetGo();
      if(digit&&order[digit-1]){event.preventDefault();navigate(order[digit-1]);}
      return;
    }
    if(event.key==='g'&&!event.shiftKey){goPending=true;goTimer=setTimeout(resetGo,1500);return;}
    if(event.key==='/'&&!event.shiftKey){event.preventDefault();const localSearch=document.getElementById(state.view==='cluster'?'cluster-search':state.view==='sources'?'source-search':state.view==='campaigns'?'campaign-overview-search':'');if(localSearch){localSearch.focus();localSearch.select();return;}if(state.view!=='jobs')navigate('jobs');const input=$('#job-search');if(input){input.focus();if(input.value)input.select();}return;}
    // J and K step to the next and previous task on a task page, as in Linear.
    const step=event.key.length===1?event.key.toLowerCase():'';
    if((step==='j'||step==='k')&&state.view==='studio'&&state.job){event.preventDefault();stepTask(step==='j'?1:-1);return;}
    if(event.key==='n'&&!event.shiftKey){event.preventDefault();$('#new-job-button')?.click();return;}
    if(event.key==='?'){event.preventDefault();openHelp();}
  });
  $('#import-form').addEventListener('submit',importStructure);// Same rule as the job dialog: an import in flight keeps its dialog open.
  document.querySelectorAll('[data-close-import]').forEach(el=>el.addEventListener('click',()=>$('#import-dialog').close()));$('#import-button').addEventListener('click',()=>$('#structure-file').click());$('#structure-file').addEventListener('change',e=>prepareImport(e.target.files[0]));
  bindStructureDrop();
  window.addEventListener('hashchange',()=>{const jobHash=jobIdFromHash();
    const list=/^#jobs(\?.*)?$/.exec(location.hash||'');
    if(list){
      // The event reports the address as it is now, so typing just before it
      // arrives must not turn our own change into a foreign one.
      const own=ownJobsListHash&&(location.hash===ownJobsListHash||ownJobsListHash==='#jobs'||location.hash.startsWith(ownJobsListHash+'&'));
      if(own){ownJobsListHash="";return;}
      // An address without a query shows the whole list; one with a query restores it.
      let changed=list[1]!==undefined&&readJobsListHash();
      if(list[1]===undefined){changed=!!state.search||state.filter!=='all';state.search='';state.filter='all';}
      const entering=state.view!=='jobs';if(entering){state.selectionRequest++;state.view='jobs';}
      if(entering||changed){renderMain();focusPageHeading();}
      return;
    }const batch=/^#campaigns(\?.*)?$/.exec(location.hash||'');
     if(batch){
       // An address with a query restores the list it was written from; the sidebar's plain one keeps the list as it is.
       if(batch[1]!==undefined){readBatchListHash(batch[1].slice(1));if(state.view==='campaigns')return refreshCampaignData().catch(e=>toast(e.message,true));}
       const entering=state.view!=='campaigns';if(entering){state.selectionRequest++;state.view='campaigns';renderMain();focusPageHeading();}
       if(entering)refreshCampaignData().catch(e=>toast(e.message,true));return;
     }if(jobHash){if(state.selectedId!==jobHash||state.view!=='studio')selectJob(jobHash);return;}const view=location.hash.slice(1);if(views[view]&&state.view!==view){state.selectionRequest++;state.view=view;renderMain();focusPageHeading();if(view==='campaigns'||view==='databases')refreshCampaignData().catch(e=>toast(e.message,true));}});
  try {
    const [,system]=await Promise.all([api('/api/health'),api('/api/system')]);state.system=system;state.engines=system.engines||[];window.configurePublicDemo?.(system.publicDemo);setServiceState();
    fetch(appUrl('/sources.json')).then(r=>r.ok?r.json():null).then(data=>{const list=Array.isArray(data)?data:data?.sources;state.sources=Array.isArray(list)?list:[];if(state.view==='sources')renderMain();}).catch(()=>{});
    await refreshJobs();
    await refreshCampaignData();
    if(!state.jobs.length){state.autoSeeded=true;state.example=await api('/api/examples/ubiquitin-afdb');const job=await api('/api/jobs',{method:'POST',body:JSON.stringify({name:state.example.name||'Ubiquitin B · 公开参考',engine:'reference',chains:state.example.chains,example:'ubiquitin-afdb',seeds:[1],numSamples:1})});await refreshJobs();state.selectedId=job.id;localStorage.setItem('foldspace.selectedJob',job.id);state.job=await api(`/api/jobs/${job.id}`);renderMain();}
    else {const deep=jobIdFromHash();const previous=localStorage.getItem('foldspace.selectedJob');const chosen=state.jobs.find(j=>j.id===deep)||state.jobs.find(j=>j.id===previous)||state.jobs.find(j=>j.status==='completed')||state.jobs[0];state.selectedId=chosen.id;state.job=await api(`/api/jobs/${chosen.id}`);renderMain();
      if(deep&&deep!==chosen.id){toast('链接指向的任务不存在，已显示最近任务。',true);location.hash='studio';}}
  } catch(error){setServiceState(error.message);renderMain();}
  $('#reconnect-service').addEventListener('click',pollWorkspace);
  setInterval(()=>{if(!document.hidden)pollWorkspace();},2500);
}
initialize();
