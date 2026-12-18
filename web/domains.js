/* Rigid-unit card: the PAE matrix partitioned into groups of residues whose
   relative positions the network is confident about (web/domains-core.js).
   Computed on request in the browser, cached per structure and cutoff. Each
   unit is painted in its own color in the 3D viewer; loose residues keep the
   base coloring. The definition follows phenix.process_predicted_model
   (PAE parsing): mutual PAE under a cutoff, greedy modularity communities. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL | cutoff -> {status:'busy'|'done'|'error', ...}
  const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];
  const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'];
  const MIN_UNIT = 10; // residues; smaller groups are listed as loose and not painted
  const ui = {url: '', cutoff: null}; // the cutoff is chosen per structure; null = the core default
  const core = () => window.FoldspaceDomains;
  function cutoff() {
    const url = currentUrl();
    if (ui.url !== url) { ui.url = url; ui.cutoff = null; }
    return ui.cutoff ?? core().CUTOFF;
  }

  // An inline PAE matrix with one row per listed residue, as the interface scores require.
  function input(job) {
    const result = job?.status === 'completed' ? job.result : null;
    if (!result) return null;
    const {pae, residues} = result;
    if (!Array.isArray(pae) || !Array.isArray(residues)) return null;
    const n = residues.length;
    if (n < 2 || pae.length !== n || !Array.isArray(pae[0]) || pae[0].length !== n) return null;
    return {pae, residues};
  }
  const eligible = job => Boolean(input(job)) && Boolean(core());
  const currentUrl = () => (state.job ? viewerModelInfo().url : '');
  const cacheKey = () => `${currentUrl()}|${cutoff()}`;

  function compute({pae, residues}) {
    const groups = core().communities(pae, {cutoff: cutoff()});
    let painted = 0;
    const units = groups.map(members => {
      const segments = [];
      let seg = null, previous = null;
      members.forEach(index => {
        const r = residues[index], chain = r?.chain || 'A', number = Number(r?.residueNumber);
        if (seg && seg.chain === chain && previous && previous.chain === chain && previous.index === index - 1 && previous.number === number - 1) seg.end = number;
        else { seg = {chain, start: number, end: number}; segments.push(seg); }
        previous = {chain, index, number};
      });
      const size = members.length, small = size < MIN_UNIT, color = small || painted >= LIGHT.length ? null : painted++;
      return {segments, size, small, color};
    });
    const kept = units.filter(u => !u.small);
    return {units, count: kept.length, largest: kept.length ? kept[0].size : 0, loose: units.filter(u => u.small).reduce((s, u) => s + u.size, 0), cutoff: cutoff()};
  }

  const label = unit => unit.segments.map(s => s.start === s.end ? `${s.chain} ${s.start}` : `${s.chain} ${s.start}–${s.end}`).join(' · ');
  const swatch = unit => unit.color === null ? '' : `<span class="dm-dot" style="background:${(state.light ? LIGHT : DARK)[unit.color]}"></span>`;
  function rowHtml(unit, index) {
    const focused = active.key === cacheKey() && active.index === index;
    return `<tr data-unit="${index}"${unit.small ? ' data-small="1"' : ''}${focused ? ' aria-current="true"' : ''} tabindex="0" title="${focused ? '再次点击恢复原来的视角' : '在 3D 视图中聚焦这个单元'}"><td class="dm-swatch">${swatch(unit)}</td><td>${escapeHTML(label(unit))}</td><td>${unit.size}</td></tr>`;
  }
  const selectHtml = () => `<label class="subtle">PAE &lt; <select id="domains-cutoff" aria-label="PAE 阈值">${[3, 5, 8].map(v => `<option value="${v}"${v === cutoff() ? ' selected' : ''}>${v} Å</option>`).join('')}</select></label>`;
  const heading = () => `<div class="panel-heading"><h3>${icon('grid')}刚性单元</h3>${selectHtml()}</div>`;
  const statsHtml = result => `<div class="ib-stats"><dl><div data-stat="units"><dt>刚性单元</dt><dd><b>${result.count}</b></dd></div><div data-stat="largest"><dt>最大单元</dt><dd><b>${result.largest}</b> 残基</dd></div><div data-stat="small"><dt>零散残基</dt><dd><b>${result.loose}</b></dd></div></dl></div>`;
  const tableHtml = result => `<div class="dm-wrap"><table id="domains-list"><thead><tr><th scope="col">颜色</th><th scope="col">残基区间</th><th scope="col">残基数</th></tr></thead><tbody>${result.units.map(rowHtml).join('')}</tbody></table></div>`;
  // The rule, with its reading and its limits (Oeffner et al. 2022; DPAM: Zhang et al. 2023).
  const noteHtml = () => '<p class="ib-note">两个残基的双向 PAE 取较低值，低于阈值即连一条边；再用贪心模块度把图分成「相对位置确定」的残基组，做法与 phenix.process_predicted_model 的 PAE 划分相同（Oeffner et al., IUCrJ 2022）。组可以是一个结构域，也可以是一个置信的亚基或整个复合物。它找的是一起运动的单元，不是进化意义上的结构域：两个贴得很紧的结构域会并成一组。低于 10 个残基的组按零散残基列出、不在三维结构上着色；不足 10 Å 的 PAE 仍有一半概率跨结构域（DPAM 在 18,759 个模型上的统计，PAE &lt; 8 Å 时同域概率约 50%），阈值调低分得更细。PAE 非内联或与残基表不对齐时不做划分。</p>';
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel domains-card" id="domains-card">${heading()}${body}</section>`;
    const entry = cache.get(cacheKey());
    if (!entry) return card('<button type="button" class="text-button" id="domains-run">划分刚性单元</button>');
    if (entry.status === 'busy') return card('<p class="ib-note">划分中…</p>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="domains-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="domains-run">重试</button>`);
    return card(`${statsHtml(entry.result)}${tableHtml(entry.result)}${noteHtml()}`);
  }
  // Focusing one unit, as Mol* and ChimeraX focus a selection: 3Dmol
  // zoomTo(sel) centres on the selection's bounding box. The view from
  // before the first focus is kept and put back when the row is clicked
  // again, so the scene returns to exactly where it was.
  const active = {key: null, index: null}; // focused row, and the view to restore
  let savedView = null;
  function focus(index) {
    const viewer = state.viewer, entry = cache.get(cacheKey()), unit = entry?.status === 'done' ? entry.result.units[index] : null;
    if (!viewer || !unit || viewerModelInfo().index > 0) return;
    const key = cacheKey(), same = active.key === key && active.index === index;
    if (same) {
      state.domainsFocus = null;
      if (savedView) viewer.setView(savedView); else viewer.zoomTo();
    } else {
      const sel = {predicate: atom => unit.segments.some(s => s.chain === String(atom.chain || 'A') && atom.resi >= s.start && atom.resi <= s.end)};
      if (!(viewer.selectedAtoms?.(sel) || []).length) return; // no such residues in the model: never zoom to an empty selection
      if (active.index === null || active.key !== key) savedView = viewer.getView();
      state.domainsFocus = index;
      viewer.zoomTo(sel);
    }
    active.key = key; active.index = state.domainsFocus;
    viewer.render();
    document.querySelectorAll('#domains-list tr[data-unit]').forEach(tr => {
      const on = +tr.dataset.unit === active.index;
      tr.setAttribute('title', on ? '再次点击恢复原来的视角' : '在 3D 视图中聚焦这个单元');
      if (on) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function run() {
    state.domainsFocus = null;
    const data = input(state.job);
    if (!data) return;
    cache.set(cacheKey(), {status: 'busy'}); renderMain();
    // Let the button change before the synchronous computation starts.
    setTimeout(() => {
      let entry;
      try { entry = {status: 'done', result: compute(data)}; }
      catch (error) { entry = {status: 'error', message: error?.message || '刚性单元划分失败'}; }
      cache.set(cacheKey(), entry); renderMain();
      if (entry.status === 'done' && state.viewer) applyViewerStyle(); // restyles the structure, then paints the units
    }, 0);
  }
  function setCutoff(value) {
    ui.cutoff = value;
    // A new cutoff re-partitions a structure the user has already partitioned.
    const asked = [...cache.keys()].some(key => key.startsWith(`${currentUrl()}|`));
    if (asked) run(); else renderMain();
  }
  // Painting adds a style layer after the base representation, the way the
  // secondary-structure card colors its segments; it is reapplied after every
  // restyle.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(cacheKey());
    state.domainsPainted = 0;
    if (!viewer || entry?.status !== 'done' || state.style === 'surface') return;
    const colors = state.light ? LIGHT : DARK;
    for (const unit of entry.result.units) {
      if (unit.color === null) continue;
      const color = colors[unit.color];
      const style = state.style === 'stick' ? {stick: {radius: .13, color}} : {cartoon: {thickness: .5, style: 'rectangle', color}};
      // One selection per residue: a residue-range selection colors its end residues only.
      for (const s of unit.segments) {
        for (let resi = s.start; resi <= s.end; resi++) viewer.addStyle({model: 0, chain: s.chain, resi}, style);
        state.domainsPainted += s.end - s.start + 1;
      }
    }
    viewer.render();
  }
  function bind() {
    document.querySelector('#domains-run')?.addEventListener('click', run);
    document.querySelector('#domains-cutoff')?.addEventListener('change', event => setCutoff(+event.target.value));
    // Keyboard users reach a row by Tab and press Enter or Space; Space must not scroll the page.
    const activate = event => { const tr = event.target.closest('#domains-list tr[data-unit]'); if (tr) focus(+tr.dataset.unit); };
    document.querySelector('#domains-list')?.addEventListener('click', activate);
    document.querySelector('#domains-list')?.addEventListener('keydown', event => { if (event.key !== 'Enter' && event.key !== ' ') return; const tr = event.target.closest('#domains-list tr[data-unit]'); if (!tr) return; event.preventDefault(); focus(+tr.dataset.unit); });
    // The palette has a light and a dark set; restyle when the viewer theme changes.
    // app.js toggles the flag in its own click handler, which runs after this one is bound.
    document.querySelector('#light-view')?.addEventListener('click', () => { if (state.viewer) setTimeout(applyViewerStyle, 0); });
  }
  window.Domains = {render, bind, redraw};
})();
