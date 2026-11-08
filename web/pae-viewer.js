'use strict';

// Keep one result's preview and one exact window in memory. Original matrices
// remain downloadable artifacts; opening a target record never fetches them.
(()=>{
  const limit=256,tileLimit=128;
  let active=null,cache=null,generation=0;
  // Map color scales (LIVIA map-colors convention): every palette maps
  // reliability r (1 = most confident: PAE 0 Å / LIS conf 1.0, drawn dark)
  // to a color; r = 0 is the least reliable end. The default "green" is
  // this tool's own two-stop ramp, pixel-identical to the previous fixed
  // colors. bwr ports LIVIA _mapBwr; blues carries the matplotlib Blues
  // anchors LIVIA uses; viridis/greys are the same endpoint stops LIVIA
  // lists. Each matrix view (pae / lis / clis) remembers its own choice.
  const scaleStops={green:[[236,240,197],[28,83,65]],bwr:[[255,0,0],[255,255,255],[0,0,255]],blues:[[247,251,255],[107,174,214],[8,48,107]],viridis:[[253,231,37],[94,201,98],[33,145,140],[59,82,139],[68,1,84]],greys:[[255,255,255],[0,0,0]]};
  const scaleLabels={green:'绿 · 默认',bwr:'蓝-白-红',blues:'Blues',viridis:'Viridis',greys:'灰阶'};
  function scaleRamp(stops){const seg=stops.length-1;return r=>{const t=Math.max(0,Math.min(1,r)),f=t*seg,i=Math.min(seg-1,Math.floor(f)),u=f-i,a=stops[i],b=stops[i+1];return [Math.round(a[0]+(b[0]-a[0])*u),Math.round(a[1]+(b[1]-a[1])*u),Math.round(a[2]+(b[2]-a[2])*u)];};}
  function bwrColor(r){const t=Math.max(0,Math.min(1,r));if(t>0.5){const s=(1-t)*2;return [Math.round(s*255),Math.round(s*255),255];}const s=t*2;return [255,Math.round(s*255),Math.round(s*255)];}
  function loadScale(kind){try{const name=localStorage.getItem('foldspace.'+kind+'Scale');return scaleStops[name]?name:'green';}catch{return 'green';}}
  const scales={pae:loadScale('pae'),lis:loadScale('lis'),clis:loadScale('clis')};
  function scaleColor(name,r){return name==='bwr'?bwrColor(r):scaleRamp(scaleStops[name])(r);}
  function scaleLegendCss(name){const stops=scaleStops[name].slice().reverse().map(c=>`rgb(${c[0]}, ${c[1]}, ${c[2]})`);return `linear-gradient(90deg, ${stops.join(', ')})`;}
  const text=value=>escapeHTML(value);
  const positive=value=>Number.isInteger(value)&&value>0;
  const finite=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
  function localUrl(value){
    if(typeof value!=='string'||!value)return null;
    try{const url=new URL(appUrl(value),location.href);return url.origin===location.origin&&url.pathname.startsWith(appUrl('/api/'))?url:null;}catch{return null;}
  }
  function spec(result={}){
    result=result||{};
    const d=result.paeArtifact;
    if(d){const ids=d.axisMetadata?.token_chain_ids;return {descriptor:d,rows:d.rows,cols:d.cols,axisKind:d.axisKind||'unknown',available:d.status==='available'&&positive(d.rows)&&positive(d.cols),key:`${d.sha256||''}|${d.previewUrl||''}|${d.rows}|${d.cols}`,max:finite(result.maxPae)&&result.maxPae>0?result.maxPae:null,chains:d.axisKind==='token'&&Array.isArray(ids)&&ids.length===d.rows&&ids.length===d.cols&&ids.every(x=>typeof x==='string'&&x.length>0&&x.length<=128)?ids:null};}
    const matrix=Array.isArray(result.pae)&&result.pae.length?result.pae:null;
    return {inline:matrix,rows:matrix?.length||0,cols:matrix?.[0]?.length||0,axisKind:'unknown',available:!!matrix&&positive(matrix[0]?.length),key:matrix,max:finite(result.maxPae)&&result.maxPae>0?result.maxPae:null};
  }
  function axis(s){return s.axisKind==='token'?'模型 token':s.axisKind==='residue'?'残基索引':'模型索引';}
  // Residue identity for tooltips/linked highlighting. Inline matrices reach
  // this panel only after the import guard proved row-for-residue alignment;
  // descriptors must declare a residue axis of matching size - an axis kind of
  // "unknown" is trusted for inline data only. Token axes never resolve to
  // residues, so they stay index-only (chain label when known).
  function residueIdentity(spec,residues){
    if(spec.axisKind==='token')return null;
    if(spec.axisKind!=='residue'&&!spec.inline)return null;
    if(!Array.isArray(residues)||residues.length!==spec.rows||spec.rows!==spec.cols)return null;
    return residues;
  }
  function downloads(s){const d=s.descriptor||{},url=localUrl(d.downloadUrl),binary=localUrl(d.binaryDownloadUrl);return `${url?`<a class="text-button pae-download" href="${text(url.pathname+url.search)}" download>下载矩阵来源 JSON ↗</a>`:''}${binary?`<a class="text-button pae-download" href="${text(binary.pathname+binary.search)}" download>下载矩阵制品 ↗</a>`:''}`;}
  function dimension(s){return positive(s.rows)&&positive(s.cols)?`${s.rows.toLocaleString('zh-CN')} × ${s.cols.toLocaleString('zh-CN')}`:'尺寸未提供';}
  function renderInspector(result){
    const s=spec(result);if(!s.descriptor&&!s.inline)return '';
    return `<section class="campaign-inspect-section pae-inspector-summary"><h3>PAE 矩阵制品</h3><p><strong>${dimension(s)}</strong> · ${axis(s)} · ${s.available?'可按需查看':'当前不可预览'}</p><p class="campaign-inspect-hint">此详情仅读取矩阵元数据。打开结构视图后，可加载采样预览或查看局部原始值。</p>${downloads(s)}${!s.available&&s.descriptor?.reason?`<p class="campaign-inspect-hint">${text(s.descriptor.reason)}</p>`:''}</section>`;
  }
  function renderAvailability(item){
    const info=item?.resultAvailability;if(info?.status!=='legacy-large-result')return '';
    const url=localUrl(info.downloadUrl||item.resultJsonUrl),size=finite(info.bytes)?`${(info.bytes/1024/1024).toFixed(1)} MiB`:'';
    return `<section class="panel pae-legacy-result"><span class="eyebrow">PUBLISHED RESULT</span><h3>结果已交付 · 旧版大型结果文件</h3><p>${text(info.message||'该结果采用旧版内联矩阵格式，详情不自动载入完整文件。')}</p>${size?`<p class="pae-legacy-size">原始结果文件 ${size}</p>`:''}${url?`<a class="button button-secondary" href="${text(url.pathname+url.search)}" download>下载原始结果 JSON ↗</a>`:''}<p>下载保留原始结果；此处没有重新运行预测。</p></section>`;
  }
  function render(result){
    const s=spec(result),intro=`<div class="panel-heading"><h3>${icon('grid')}相对位置误差</h3><span class="subtle">PAE · Å</span></div><div class="analysis-title-note">原始行列顺序 · 不作对称化</div>`;
    if(!s.available)return `<section class="panel analysis-panel pae-panel">${intro}<div class="empty-analysis">${icon('grid')}<strong>${s.descriptor?'PAE 暂不可预览':'暂无 PAE 数据'}</strong><p>${text(s.descriptor?.reason||'预测输出包含 PAE 后可显示；不从三维坐标推算。')}</p></div><div class="pae-downloads">${downloads(s)}</div></section>`;
    return `<section class="panel analysis-panel pae-panel" id="pae-panel">${intro}<div class="pae-metadata"><strong>${dimension(s)}</strong><span>${axis(s)} · 原始矩阵</span></div><div id="pae-idle" class="pae-idle"><span class="pae-idle-grid" aria-hidden="true">${icon('grid')}</span><p>按显示像素读取有界预览。<br>完整矩阵保留在结果文件中。</p><button class="button button-primary" type="button" id="pae-load-preview">${icon('play')}加载矩阵预览</button></div><p id="pae-error" class="pae-error" role="alert" hidden></p><div id="pae-plot" hidden><div class="pae-plot-mode"><strong id="pae-mode-label"></strong><div class="segmented pae-mode-switch" role="group" aria-label="矩阵视图模式"><button type="button" data-pae-mode="pae" aria-pressed="true">PAE Å</button><button type="button" data-pae-mode="lis" aria-pressed="false" title="LIS 逐格置信视图（AFM-LIS/LIVIA 口径，Kim & Perrimon 2026）：conf=1−PAE/12，PAE&gt;12 Å 的格不计入 LIS、灰显排除；绿色=可信，与 PAE 视图同色带语言">LIS conf</button><button type="button" data-pae-mode="clis" aria-pressed="false" hidden title="cLIS 接触过滤视图（LIVIA cLIR 口径）：仅 Cα≤8 Å 跨链接触格按 conf 着色，非接触格灰显不计入">cLIS 接触</button></div><select id="pae-scale" class="color-select" aria-label="矩阵色带" title="矩阵色带（LIVIA map colors 惯例）：绿=默认（暗=可信，本工具原色带）；蓝-白-红=低 PAE 蓝、高 PAE 红（LIVIA bwr）；Blues/Viridis/灰阶=matplotlib/ColorBrewer 锚点；PAE 与 LIS/cLIS 视图各自记忆选择">${Object.keys(scaleStops).map(name=>`<option value="${name}" ${scales.pae===name?'selected':''}>${scaleLabels[name]}</option>`).join('')}</select><button type="button" class="text-button" id="pae-overview" hidden>返回全图</button><button type="button" class="text-button" id="pae-dividers" hidden aria-pressed="true" title="链边界分隔线（ChimeraX dividerLines 惯例）；线可能遮挡个别链末端残基">链边界</button></div><div class="pae-wrap"><span class="pae-axis-y">行 · ${axis(s)}</span><div class="pae-plot-area"><canvas id="pae-canvas" class="pae-canvas" width="256" height="256" aria-label="PAE 原始行列顺序矩阵"></canvas><div id="pae-chain-overlay" class="pae-chain-overlay" hidden role="img" aria-label="链边界分隔线"></div><div id="pae-selection" class="pae-selection" hidden></div></div><div class="pae-bottom">列 · ${axis(s)}</div><div class="pae-legend"><span id="pae-color-min">0 Å</span><span class="pae-gradient"></span><span id="pae-color-max"></span></div></div><div class="plot-tooltip" id="pae-tooltip">移动指针查看实际采样点</div><div id="pae-selection-note" class="pae-selection-note" hidden></div><p class="pae-method-note" id="pae-method-note"></p><div class="pae-missing-key"><i></i>灰色：缺失值</div><form id="pae-window-form" class="pae-window-form"><div class="pae-window-heading">查看局部原始值 <span>坐标从 1 开始</span></div><label>起始行<input id="pae-row" type="number" min="1" max="${s.rows}" step="1" value="1" required></label><label>起始列<input id="pae-col" type="number" min="1" max="${s.cols}" step="1" value="1" required></label><label>窗口大小<select id="pae-window-size"><option value="32">32 × 32</option><option value="64" selected>64 × 64</option><option value="128">128 × 128</option></select></label><button type="submit" class="button button-secondary" id="pae-load-window">读取局部</button><div class="pae-window-nav" aria-label="原始矩阵窗口导航"><button type="button" data-pae-move="up" aria-label="上一行窗口">↑</button><button type="button" data-pae-move="left" aria-label="上一列窗口">←</button><button type="button" data-pae-move="right" aria-label="下一列窗口">→</button><button type="button" data-pae-move="down" aria-label="下一行窗口">↓</button></div></form></div><div class="pae-downloads">${downloads(s)}</div><p class="pae-source-note">PAE 是模型误差估计，预览不产生新的预测结果。</p></section>`;
  }
  function stop(){generation++;active?.controller?.abort();active=null;window.setPAEHover?.(null);window.setPAESelection?.(null);}
  function validData(data,s,exact){
    if(!data||data.method!==(exact?'exact':'nearest-center')||data.unit!=='angstrom')throw new Error('矩阵响应的方法或单位不匹配');
    const h=data.rowIndices?.length,w=data.colIndices?.length,max=exact?tileLimit:limit;
    if(!positive(h)||!positive(w)||h>max||w>max||!Array.isArray(data.values)||data.values.length!==h)throw new Error('矩阵响应超过窗口上限或尺寸无效');
    const checkIndices=(items,n)=>items.every((v,i)=>Number.isInteger(v)&&v>=0&&v<n&&(!i||v>items[i-1]));
    if(!checkIndices(data.rowIndices,s.rows)||!checkIndices(data.colIndices,s.cols))throw new Error('矩阵索引与原始尺寸不匹配');
    if(exact&&(!data.rowIndices.every((v,i)=>v===data.rowIndices[0]+i)||!data.colIndices.every((v,i)=>v===data.colIndices[0]+i)))throw new Error('原始窗口索引不连续');
    if(data.sourceShape&&(data.sourceShape[0]!==s.rows||data.sourceShape[1]!==s.cols))throw new Error('矩阵来源尺寸已变化，请刷新结果');
    if(data.shape&&(data.shape[0]!==h||data.shape[1]!==w))throw new Error('矩阵预览形状不匹配');
    if(!data.values.every(row=>Array.isArray(row)&&row.length===w&&row.every(v=>v===null||finite(v))))throw new Error('矩阵包含非法值或不完整的行');
    return data;
  }
  function inlineData(s,options){
    const exact=options.rowStart!=null,h=exact?options.rows:Math.min(s.rows,options.maxSize),w=exact?options.cols:Math.min(s.cols,options.maxSize);
    const rows=Array.from({length:h},(_,i)=>exact?options.rowStart+i:Math.floor((i+.5)*s.rows/h));
    const cols=Array.from({length:w},(_,i)=>exact?options.colStart+i:Math.floor((i+.5)*s.cols/w));
    return {sourceShape:[s.rows,s.cols],shape:[h,w],method:exact?'exact':'nearest-center',unit:'angstrom',rowIndices:rows,colIndices:cols,values:rows.map(r=>cols.map(c=>finite(s.inline[r]?.[c])?s.inline[r][c]:null))};
  }
  async function boundedJson(response){
    if(!response.ok){const info=await response.json().catch(()=>({}));throw new Error(info.error||`矩阵读取失败 (${response.status})`);}
    const reader=response.body.getReader(),chunks=[];let bytes=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4*1024*1024)throw new Error('矩阵响应超过 4 MiB 上限');chunks.push(value);}}finally{await reader.cancel();}
    const all=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}return JSON.parse(new TextDecoder().decode(all));
  }
  function showError(session,message){if(active!==session||!session.root.isConnected)return;const el=session.root.querySelector('#pae-error');el.textContent=message;el.hidden=!message;}
  function busy(session,value){session.root.setAttribute('aria-busy',String(value));for(const id of ['pae-load-preview','pae-load-window'])session.root.querySelector('#'+id).disabled=value;}
  async function load(session,options){
    session.controller?.abort();const controller=new AbortController();session.controller=controller;const request=++session.request;showError(session,'');busy(session,true);
    const exact=options.rowStart!=null;
    try{
      let data;
      if(session.spec.inline)data=inlineData(session.spec,options);
      else{const url=localUrl(exact?session.spec.descriptor.tileUrl:session.spec.descriptor.previewUrl);if(!url)throw new Error('此结果未提供可用的本地矩阵接口');url.search='';for(const [key,value]of Object.entries(options))url.searchParams.set(key,value);data=await boundedJson(await fetch(url.pathname+url.search,{signal:controller.signal}));}
      if(active!==session||request!==session.request||controller.signal.aborted)return;
      data=validData(data,session.spec,exact);session.data=data;
      if(exact)cache.tile=data;else{cache.preview=data;cache.tile=null;}
      paint(session,data);
    }catch(error){if(error.name!=='AbortError'&&active===session&&request===session.request)showError(session,error.message);}
    finally{if(active===session&&request===session.request)busy(session,false);}
  }
  function previewSize(root){return Math.max(1,Math.min(limit,Math.ceil((root.getBoundingClientRect().width-54)*Math.min(devicePixelRatio||1,2))));}
  // Chain-boundary divider lines (ChimeraX "alphafold pae" dividerLines default,
  // PAE Viewer chain labels): a line sits between consecutive sampled/tile indices
  // whose chain id changes. DOM lines keep canvas pixels untouched and are
  // assertable; sampled previews may skip very short chains (honest, noted below).
  function chainLines(session,data){
    const ids=session.spec.chains;if(!ids)return null;
    const distinct=new Set(ids).size;if(distinct<2||distinct>128)return null;
    const v=[],h=[];
    for(let x=1;x<data.colIndices.length;x++)if(ids[data.colIndices[x]]!==ids[data.colIndices[x-1]])v.push(x);
    for(let y=1;y<data.rowIndices.length;y++)if(ids[data.rowIndices[y]]!==ids[data.rowIndices[y-1]])h.push(y);
    return v.length||h.length?{v,h}:null;
  }
  function paintOverlay(session,data){
    const el=session.root.querySelector('#pae-chain-overlay'),toggle=session.root.querySelector('#pae-dividers');if(!el||!toggle)return;
    const lines=chainLines(session,data),fragment=document.createDocumentFragment();
    if(lines){
      for(const x of lines.v){const line=document.createElement('div');line.className='pae-chain-line-v';line.style.left=x/data.colIndices.length*100+'%';fragment.append(line);}
      for(const y of lines.h){const line=document.createElement('div');line.className='pae-chain-line-h';line.style.top=y/data.rowIndices.length*100+'%';fragment.append(line);}
    }
    el.replaceChildren(fragment);
    el.hidden=!lines||!session.dividers;
    toggle.hidden=!lines;
    toggle.setAttribute('aria-pressed',String(session.dividers));
    return lines;
  }
  function paint(session,data){
    const root=session.root,canvas=root.querySelector('#pae-canvas'),h=data.rowIndices.length,w=data.colIndices.length,ctx=canvas.getContext('2d');canvas.width=w;canvas.height=h;
    const mode=session.mode||'pae',clis=mode==='clis',contacts=session.contacts;
    let max=session.spec.max||cache.colorMax;
    if(mode==='pae'&&!max){max=0;for(const row of data.values)for(const v of row)if(finite(v))max=Math.max(max,v);max=max||1;cache.colorMax=max;}
    // LIS/cLIS views (AFM-LIS/LIVIA, Kim & Perrimon 2026): per-cell
    // conf=1-PAE/12 on the fixed 0-12 Å scale, so the color keeps the PAE
    // ramp direction (green = reliable). Cells with PAE>12 Å are excluded
    // from LIS and render as the same missing gray; cLIS additionally
    // colors only Cα≤8 Å contact cells (non-contact cells gray).
    const img=ctx.createImageData(w,h);
    const scaleName=scales[mode]||scales.pae;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=data.values[y][x],k=(y*w+x)*4;let t=null;
      if(mode==='pae'){if(v!==null)t=1-Math.max(0,Math.min(1,v/max));}
      else{const contact=!clis||!contacts||contacts.has(data.rowIndices[y]+'|'+data.colIndices[x])||contacts.has(data.colIndices[x]+'|'+data.rowIndices[y]);if(v!==null&&v<=12&&contact)t=1-v/12;}
      if(t===null){img.data[k]=196;img.data[k+1]=201;img.data[k+2]=198;}else{const c=scaleColor(scaleName,t);img.data[k]=c[0];img.data[k+1]=c[1];img.data[k+2]=c[2];}img.data[k+3]=255;}ctx.putImageData(img,0,0);
    root.querySelector('#pae-idle').hidden=true;root.querySelector('#pae-plot').hidden=false;
    const scaleSelect=root.querySelector('#pae-scale');if(scaleSelect)scaleSelect.value=scaleName;
    const gradient=root.querySelector('.pae-gradient');if(gradient)gradient.style.background=scaleName==='green'?'':scaleLegendCss(scaleName);
    const exact=data.method==='exact';root.querySelector('#pae-mode-label').textContent=(exact?'局部原始矩阵':`${h} × ${w} 采样预览`)+(mode==='lis'?' · LIS conf 视图':mode==='clis'?' · cLIS 接触视图':'');
    root.querySelector('#pae-overview').hidden=!exact;
    root.querySelector('#pae-color-min').textContent=mode==='pae'?'0 Å':'conf 1.0';
    root.querySelector('#pae-color-max').textContent=mode==='pae'?`${Number(max.toPrecision(4))} Å`:'conf 0.0';
    const missingEl=root.querySelector('.pae-missing-key');if(missingEl)missingEl.textContent=`灰色：缺失${mode==='lis'?' / 排除（PAE>12 Å）':mode==='clis'?' / 排除（PAE>12 Å 或非接触格）':''}`;
    const lines=paintOverlay(session,data);
    const range=`行 ${data.rowIndices[0]+1}–${data.rowIndices.at(-1)+1} / 列 ${data.colIndices[0]+1}–${data.colIndices.at(-1)+1}`;
    root.querySelector('#pae-method-note').textContent=(exact?`${range}。逐格保留原始值。`:'每像素取对应区间中心的原始点；不是区间平均，细小区域可能未被采样。点击图中位置可读取附近原始窗口。')+(session.spec.max?'':` 色标上限来自已加载预览（${Number(max.toPrecision(4))} Å），不代表完整矩阵最大值。`)+(mode==='lis'?' LIS 视图：逐格 conf=1−PAE/12（AFM-LIS/LIVIA 口径，Kim & Perrimon 2026），PAE>12 Å 的格不计入 LIS、灰显排除；绿色=可信。':mode==='clis'?' cLIS 视图：仅 Cα≤8 Å 跨链接触格按 conf 着色（LIVIA cLIR 接触过滤口径），非接触格灰显不计入。':'')+(lines?` 链边界线画在链 ID 变化的采样/窗口索引之间（ChimeraX dividerLines 惯例），可能遮挡个别链末端残基；采样下短链边界可能未被显示，可点「链边界」切换。`:'');
    root.querySelector('#pae-tooltip').textContent=session.tip=exact?`${range} · 移动指针查看原始值`:'移动指针查看实际采样点';
    session.data=data;
  }
  function point(session,event){const rect=session.root.querySelector('#pae-canvas').getBoundingClientRect(),d=session.data;if(!d)return null;const y=Math.max(0,Math.min(d.rowIndices.length-1,Math.floor((event.clientY-rect.top)/rect.height*d.rowIndices.length))),x=Math.max(0,Math.min(d.colIndices.length-1,Math.floor((event.clientX-rect.left)/rect.width*d.colIndices.length)));return {row:d.rowIndices[y],col:d.colIndices[x],value:d.values[y][x]};}
  function windowOptions(session){const root=session.root,row=Number(root.querySelector('#pae-row').value)-1,col=Number(root.querySelector('#pae-col').value)-1,size=Number(root.querySelector('#pae-window-size').value);if(!Number.isInteger(row)||row<0||row>=session.spec.rows||!Number.isInteger(col)||col<0||col>=session.spec.cols||![32,64,128].includes(size))throw new Error('请输入原始矩阵范围内的整数坐标');return {rowStart:row,colStart:col,rows:Math.min(size,session.spec.rows-row),cols:Math.min(size,session.spec.cols-col)};}
  function mount(result){
    stop();const root=document.getElementById('pae-panel');if(!root)return;const s=spec(result);if(!s.available)return;
    if(!cache||cache.key!==s.key)cache={key:s.key,preview:null,tile:null,colorMax:null};
    const session={root,spec:s,request:0,controller:null,data:null,generation,dividers:true,residues:result.residues,tip:'移动指针查看实际采样点',mode:'pae'};active=session;
    // cLIS contact filter (LIVIA cLIR convention): only cells whose residue
    // pair is a backend-computed Cα≤8 Å cross-chain contact may color. The
    // contact indices are residue indices, so the mode additionally requires
    // the proved row-for-residue alignment - token axes never resolve.
    const lines=Array.isArray(result.interfaceLines)?result.interfaceLines.filter(l=>l&&Number.isInteger(l.i)&&Number.isInteger(l.j)):[];
    session.contacts=lines.length?new Set(lines.flatMap(l=>[l.i+'|'+l.j,l.j+'|'+l.i])):null;
    session.clisOk=!!session.contacts&&!!residueIdentity(session.spec,session.residues);
    const clisButton=root.querySelector('[data-pae-mode="clis"]');if(clisButton)clisButton.hidden=!session.clisOk;
    root.querySelector('#pae-load-preview').addEventListener('click',()=>load(session,{maxSize:previewSize(root)}));
    root.querySelector('#pae-overview').addEventListener('click',()=>{session.controller?.abort();session.request++;busy(session,false);if(cache.preview)paint(session,cache.preview);else load(session,{maxSize:previewSize(root)});});
    root.querySelector('#pae-dividers').addEventListener('click',()=>{session.dividers=!session.dividers;if(session.data)paintOverlay(session,session.data);});
    root.querySelectorAll('[data-pae-mode]').forEach(button=>button.addEventListener('click',()=>{session.mode=button.dataset.paeMode;root.querySelectorAll('[data-pae-mode]').forEach(b=>{const on=b===button;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});if(session.data)paint(session,session.data);}));
    const scaleSelect=root.querySelector('#pae-scale');if(scaleSelect)scaleSelect.addEventListener('change',()=>{const mode=session.mode||'pae';scales[mode]=scaleSelect.value;try{localStorage.setItem('foldspace.'+mode+'Scale',scaleSelect.value);}catch{}if(session.data)paint(session,session.data);});
    root.querySelector('#pae-window-form').addEventListener('submit',event=>{event.preventDefault();try{load(session,windowOptions(session));}catch(error){showError(session,error.message);}});
    root.querySelectorAll('[data-pae-move]').forEach(button=>button.addEventListener('click',()=>{const size=Number(root.querySelector('#pae-window-size').value),vertical=['up','down'].includes(button.dataset.paeMove),input=root.querySelector(vertical?'#pae-row':'#pae-col'),sign=['up','left'].includes(button.dataset.paeMove)?-1:1;input.value=Math.max(1,Math.min(vertical?s.rows:s.cols,Number(input.value)+sign*size));try{load(session,windowOptions(session));}catch(error){showError(session,error.message);}}));
    const canvas=root.querySelector('#pae-canvas');
    const cell=event=>{const rect=canvas.getBoundingClientRect(),d=session.data;if(!d)return null;const y=Math.max(0,Math.min(d.rowIndices.length-1,Math.floor((event.clientY-rect.top)/rect.height*d.rowIndices.length))),x=Math.max(0,Math.min(d.colIndices.length-1,Math.floor((event.clientX-rect.left)/rect.width*d.colIndices.length)));return {x,y};};
    let drag=null;
    const hideDragOverlay=()=>{const el=root.querySelector('#pae-selection');if(el)el.hidden=true;};
    const paintDrag=()=>{const el=root.querySelector('#pae-selection');if(!el||!session.data)return;const x0=Math.min(drag.x,drag.startX),x1=Math.max(drag.x,drag.startX),y0=Math.min(drag.y,drag.startY),y1=Math.max(drag.y,drag.startY);el.hidden=false;el.style.left=x0/session.data.colIndices.length*100+'%';el.style.width=(x1-x0+1)/session.data.colIndices.length*100+'%';el.style.top=y0/session.data.rowIndices.length*100+'%';el.style.height=(y1-y0+1)/session.data.rowIndices.length*100+'%';};
    const clearSelection=()=>{const note=root.querySelector('#pae-selection-note');if(note)note.hidden=true;hideDragOverlay();window.setPAESelection?.(null);};
    const finalizeSelection=(start,end)=>{const d=session.data;if(!d)return;const y0=Math.min(start.y,end.y),y1=Math.max(start.y,end.y),x0=Math.min(start.x,end.x),x1=Math.max(start.x,end.x);const rowFirst=d.rowIndices[y0],rowLast=d.rowIndices[y1],colFirst=d.colIndices[x0],colLast=d.colIndices[x1];let count=0,sum=0,confCount=0,confSum=0,contactCount=0;const mode=session.mode||'pae';for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const value=d.values[y][x];if(value===null||!Number.isFinite(value))continue;count++;sum+=value;if(mode!=='pae'&&value<=12){const contact=mode!=='clis'||!session.contacts||session.contacts.has(d.rowIndices[y]+'|'+d.colIndices[x])||session.contacts.has(d.colIndices[x]+'|'+d.rowIndices[y]);if(mode==='clis'&&contact)contactCount++;if(contact){confCount++;confSum+=1-value/12;}}}const residues=residueIdentity(session.spec,session.residues);const note=root.querySelector('#pae-selection-note');if(!note)return;const mean=mode==='pae'?(count?`平均 PAE ${(sum/count).toFixed(2)} Å`:'无有效数据'):mode==='lis'?(confCount?`平均 conf ${(confSum/confCount).toFixed(2)}（计入 ${confCount}/${count} 格）`:'无计入格（PAE≤12）'):(confCount?`接触格 ${contactCount} · 平均 conf ${(confSum/confCount).toFixed(2)}`:'选区内无计入接触格');const sampled=d.method==='exact'?'':'（采样格）';note.replaceChildren(Object.assign(document.createElement('span'),{textContent:`选区 行 ${rowFirst+1}–${rowLast+1}（对齐） × 列 ${colFirst+1}–${colLast+1}（打分） · ${count} 格 ${mean}${sampled}`}),Object.assign(document.createElement('button'),{type:'button',className:'text-button',id:'pae-clear-selection',textContent:'清除选区',onclick:clearSelection}));note.hidden=false;if(residues)window.setPAESelection?.({rows:[rowFirst,rowLast],cols:[colFirst,colLast]});};
    canvas.addEventListener('mousedown',event=>{if(event.button!==0)return;const c=cell(event);if(!c)return;drag={...c,startX:c.x,startY:c.y,px:event.clientX,py:event.clientY,moved:false};event.preventDefault();});
    canvas.addEventListener('mousemove',event=>{if(drag){const c=cell(event);if(!c)return;drag.x=c.x;drag.y=c.y;if(Math.abs(event.clientX-drag.px)>4||Math.abs(event.clientY-drag.py)>4)drag.moved=true;if(drag.moved){paintDrag();return;}}
      const p=point(session,event);if(!p)return;const residues=residueIdentity(session.spec,session.residues),chains=session.spec.chains;let identity='';if(residues){const label=index=>{const r=residues[index];if(!r)return '—';const chain=String(r.chain??'').trim()||'A',number=Number(r.residueNumber);return `${chain}:${Number.isInteger(number)?number:index+1} ${r.aa||r.resName||'X'}`;};identity=` · 行残基 ${label(p.row)} · 列残基 ${label(p.col)}`;}else if(chains&&chains[p.row]&&chains[p.col])identity=` · 行链 ${chains[p.row]} · 列链 ${chains[p.col]}`;
      const mode=session.mode||'pae',v=p.value;let valueText;
      if(v===null)valueText='数据缺失';
      else if(mode==='pae')valueText=String(v)+' Å';
      else{const contact=mode!=='clis'||!session.contacts||session.contacts.has(p.row+'|'+p.col)||session.contacts.has(p.col+'|'+p.row);
        if(!contact)valueText=`PAE ${v} Å · 非接触格（未计入 cLIS）`;
        else if(v>12)valueText=`PAE ${v} Å · >12 Å 不计入 LIS`;
        else valueText=`conf ${(1-v/12).toFixed(2)}（PAE ${v} Å${mode==='clis'?' · Cα≤8 Å 接触':''}）`;}
      root.querySelector('#pae-tooltip').textContent=`${session.data.method==='exact'?'原始值':'原始采样点'} · 行 ${p.row+1} / 列 ${p.col+1} · ${valueText}${identity}`;if(residues)window.setPAEHover?.({row:p.row,col:p.col});});
    canvas.addEventListener('mouseup',event=>{if(!drag)return;const wasDrag=drag.moved,start={x:drag.startX,y:drag.startY};drag=null;hideDragOverlay();if(wasDrag){finalizeSelection(start,cell(event)||start);return;}const p=point(session,event);if(!p)return;const half=Math.floor(Number(root.querySelector('#pae-window-size').value)/2);root.querySelector('#pae-row').value=Math.max(1,p.row-half+1);root.querySelector('#pae-col').value=Math.max(1,p.col-half+1);load(session,windowOptions(session));});
    canvas.addEventListener('mouseleave',()=>{window.setPAEHover?.(null);root.querySelector('#pae-tooltip').textContent=session.tip;if(drag){drag=null;hideDragOverlay();}});
    if(cache.preview)paint(session,cache.preview);else if(s.inline)load(session,{maxSize:previewSize(root)});
  }
  window.renderPAEPanel=render;window.mountPAEPanel=mount;window.stopPAEPanel=stop;window.renderPAEInspectorMetadata=renderInspector;window.renderResultAvailability=renderAvailability;
  // Escape clears the active rectangular selection (PAE Viewer convention).
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){const note=active.root.querySelector('#pae-selection-note');if(note&&!note.hidden){note.hidden=true;window.setPAESelection?.(null);}}});
})();
