/* 研究与依据 page: the sources are listed by project, as a curated list
   does (one section per topic), with a row of project buttons and a
   keyword box. The filter is remembered while the session is open, so a
   re-render does not drop it. UI only; the data comes from sources.json. */
(function(root){
'use strict';
const GROUPS=[
 ['af2','AlphaFold 2'],['af3','AlphaFold 3'],['colabfold','ColabFold'],
 ['proteinfold','nf-core/proteinfold'],['nextflow','Nextflow'],
 ['openfold','其他预测模型'],['protenix','其他预测模型'],['boltz','其他预测模型'],
 ['mmseqs2','MMseqs2'],['msa-search-nim','NVIDIA MSA-Search NIM'],
 ['3dmol','可视化工具'],['molstar','可视化工具'],['pae','可视化工具'],
 ['rcsb','参考结构'],['afdb','参考结构'],
 ['aliyun','部署与运行'],['systemd','部署与运行'],['ijson','部署与运行']
];
const ORDER=['AlphaFold 2','AlphaFold 3','ColabFold','其他预测模型','nf-core/proteinfold','Nextflow','MMseqs2','NVIDIA MSA-Search NIM','可视化工具','参考结构','部署与运行'];
const memory={group:'',query:''};
let slotItems=[]; // the item rendered in each slot, in DOM order (grouped, not file order)
function groupOf(id){
 const key=String(id||'');
 const hit=GROUPS.find(entry=>key===entry[0]||key.startsWith(entry[0]+'-'));
 return hit?hit[1]:'其他';
}
function filterSources(items,filter){
 // Space-separated terms are combined with AND, as in the job search.
 const terms=String(filter.query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
 return items.filter(item=>(!filter.group||groupOf(item.id)===filter.group)&&terms.every(term=>searchable(item).includes(term)));
}
/* Only the text a reader can see or would look for: never field names. */
function searchable(item){
 return ['title','url','description','supports','summary','code_license','weights_license','version_or_snapshot'].map(key=>String(item?.[key]??'')).join('\n').toLowerCase();
}
function text(value){return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
function counts(items){
 const out=new Map();items.forEach(item=>{const g=groupOf(item.id);out.set(g,(out.get(g)||0)+1);});
 return [...ORDER,'其他'].filter(g=>out.has(g)).map(g=>({group:g,count:out.get(g)}));
}
/* `card` builds one card's inner HTML; the page owns the card markup. */
/* Shared by the full render and by typing, so the clear action is always there. */
const EMPTY='<div class="section-note sources-empty"><p>没有匹配的来源。</p><button type="button" class="text-button" data-source-clear>清除关键词与筛选</button></div>';
function layout(items,card){
 const list=Array.isArray(items)?items:[],filter={...memory};
 const visible=filterSources(list,filter),byGroup=counts(list);
 // Chip counts are facet counts: how many cards in each group match the
 // keyword, so a group the keyword empties reads as 0 instead of its full size.
 const matched=filter.query?filterSources(list,{...filter,group:''}):list;
 const hits=counts(matched);
 const chips=[{group:'',count:matched.length},...byGroup.map(entry=>({group:entry.group,count:(hits.find(hit=>hit.group===entry.group)||{}).count||0}))].map(entry=>{
  const label=entry.group||'全部';
  return `<button type="button" class="source-group" data-group="${text(entry.group)}" aria-pressed="${entry.group===filter.group}">${text(label)}<span>${entry.count}</span></button>`;
 }).join('');
 const rendered=[];
 const sections=byGroup.map(entry=>{
  const rows=list.filter(item=>groupOf(item.id)===entry.group);
  if(filter.group&&filter.group!==entry.group)return '';
  const shown=rows.filter(item=>visible.includes(item));
  rendered.push(...rows);
  return `<section class="source-section" data-group="${text(entry.group)}" aria-label="${text(entry.group)}"${shown.length===0&&filter.query?' hidden':''}><h3>${text(entry.group)}<span>${filter.query?shown.length:rows.length}</span></h3><div class="source-grid">${rows.map(item=>`<div class="source-slot"${visible.includes(item)?'':' hidden'}>${card(item)}</div>`).join('')}</div></section>`;
 }).join('');
 slotItems=rendered;
 const empty=visible.length?'':EMPTY;
 return `<div class="source-filters"><div class="source-groups" role="group" aria-label="按项目筛选">${chips}</div><label class="source-search"><span>关键词</span><input type="search" id="source-search" placeholder="按标题、网址或许可证筛选，空格分隔多个关键词" value="${text(filter.query)}" autocomplete="off"></label></div><p class="sr-only" id="sources-filter-status" role="status" aria-live="polite">显示 ${visible.length} 条来源</p><div id="sources-list">${sections}${empty}</div>`;
}
function bind(){
 const onClick=event=>{
  const clear=event.target.closest('[data-source-clear]');
  if(clear&&document.getElementById('sources-list')){
   memory.group='';memory.query='';
   renderMain();
   root.document.getElementById('source-search')?.focus();
   return;
  }
  const button=event.target.closest('.source-group');
  if(!button||!document.getElementById('sources-list'))return;
  const group=memory.group=button.dataset.group||'';
  renderMain();
  // The group filter re-renders the page; keep keyboard focus on the pressed chip.
  [...root.document.querySelectorAll('.source-group')].find(el=>(el.dataset.group||'')===group)?.focus({preventScroll:true});
 };
 const onInput=event=>{
  if(event.target.id!=='source-search')return;
  const query=event.target.value;
  if(query===memory.query)return;
  memory.query=query;
  apply(memory);
 };
 if(!root.document)return;
 root.document.removeEventListener('click',root.document.__sourcesClick);
 root.document.removeEventListener('input',root.document.__sourcesInput);
 root.document.__sourcesClick=onClick;root.document.__sourcesInput=onInput;
 root.document.addEventListener('click',onClick);
 root.document.addEventListener('input',onInput);
}
/* Typing hides and shows cards without re-rendering, so the input keeps focus. */
function apply(filter){
 const list=root.document.getElementById('sources-list');
 if(!list)return;
 const slots=[...list.querySelectorAll('.source-slot')];
 let shown=0;
 slots.forEach((slot,index)=>{
  const hit=filterSources([slotItems[index]],filter).length===1;
  slot.hidden=!hit;if(hit)shown+=1;
 });
 list.querySelectorAll('.source-section').forEach(section=>{
  const visibleSlots=section.querySelectorAll('.source-slot:not([hidden])').length;
  section.hidden=visibleSlots===0&&!!String(filter.query||'').trim();
  const count=section.querySelector('h3 span');
  if(count)count.textContent=String(visibleSlots);
 });
 const empty=list.querySelector('.sources-empty');
 if(!shown&&!empty)list.insertAdjacentHTML('beforeend',EMPTY);
 else if(shown&&empty)empty.remove();
 // Chip counts are facet counts: update them as the keyword changes.
 const perGroup={};
 list.querySelectorAll('.source-section').forEach(section=>{perGroup[section.dataset.group||'']=section.querySelectorAll('.source-slot:not([hidden])').length;});
 list.parentElement.querySelectorAll('.source-group').forEach(button=>{
  const group=button.dataset.group||'',count=button.querySelector('span');
  if(count)count.textContent=String(group===''?shown:(perGroup[group]||0));
 });
 const status=root.document.getElementById('sources-filter-status');
 if(status)status.textContent=`显示 ${shown} 条来源`;
}
const api={GROUPS,ORDER,groupOf,filterSources,counts,layout,bind,apply,get filter(){return {...memory};}};
if(typeof module==='object'&&module.exports)module.exports=api;
root.SourcesView=api;
})(typeof window!=='undefined'?window:globalThis);
