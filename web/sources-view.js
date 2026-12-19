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
let listed=[]; // the items of the last layout, in card order
function groupOf(id){
 const key=String(id||'');
 const hit=GROUPS.find(entry=>key===entry[0]||key.startsWith(entry[0]+'-'));
 return hit?hit[1]:'其他';
}
function filterSources(items,filter){
 const query=String(filter.query||'').trim().toLowerCase();
 return items.filter(item=>(!filter.group||groupOf(item.id)===filter.group)&&(!query||searchable(item).includes(query)));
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
function layout(items,card){
 const list=Array.isArray(items)?items:[],filter={...memory};
 const visible=filterSources(list,filter),byGroup=counts(list);
 listed=list.filter(item=>!filter.group||groupOf(item.id)===filter.group);
 const chips=[{group:'',count:list.length},...byGroup].map(entry=>{
  const label=entry.group||'全部';
  return `<button type="button" class="source-group" data-group="${text(entry.group)}" aria-pressed="${entry.group===filter.group}">${text(label)}<span>${entry.count}</span></button>`;
 }).join('');
 const sections=byGroup.map(entry=>{
  const rows=list.filter(item=>groupOf(item.id)===entry.group);
  if(filter.group&&filter.group!==entry.group)return '';
  return `<section class="source-section" data-group="${text(entry.group)}" aria-label="${text(entry.group)}"${filter.group&&filter.group!==entry.group?' hidden':''}><h3>${text(entry.group)}<span>${rows.length}</span></h3><div class="source-grid">${rows.map(item=>`<div class="source-slot"${visible.includes(item)?'':' hidden'}>${card(item)}</div>`).join('')}</div></section>`;
 }).join('');
 const empty=visible.length?'':'<p class="section-note sources-empty">没有匹配的来源。</p>';
 return `<div class="source-filters"><div class="source-groups" role="group" aria-label="按项目筛选">${chips}</div><label class="source-search"><span>关键词</span><input type="search" id="source-search" placeholder="按标题、网址或许可证筛选" value="${text(filter.query)}" autocomplete="off"></label></div><div id="sources-list">${sections}${empty}</div>`;
}
function bind(){
 const onClick=event=>{
  const button=event.target.closest('.source-group');
  if(!button||!document.getElementById('sources-list'))return;
  memory.group=button.dataset.group||'';
  renderMain();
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
  const hit=filterSources([listed[index]],filter).length===1;
  slot.hidden=!hit;if(hit)shown+=1;
 });
 const empty=list.querySelector('.sources-empty');
 if(!shown&&!empty)list.insertAdjacentHTML('beforeend','<p class="section-note sources-empty">没有匹配的来源。</p>');
 else if(shown&&empty)empty.remove();
}
const api={GROUPS,ORDER,groupOf,filterSources,counts,layout,bind,apply,get filter(){return {...memory};}};
if(typeof module==='object'&&module.exports)module.exports=api;
root.SourcesView=api;
})(typeof window!=='undefined'?window:globalThis);
