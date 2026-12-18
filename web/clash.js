/* Steric clash card: heavy-atom pairs that sit too close, found on request
   in the browser from the structure file, cached per structure, listed with
   their overlap and drawn in the 3D viewer on click. All criteria live in
   clash-core.js (ChimeraX Clashes/Contacts rules). */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const COLOR = '#ec4647';
  const active = {url: null, mode: null, index: null}; // current highlight
  const residue = atom => `${atom.resn} ${atom.chain}${atom.resi}`;
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const fixed = (value, digits = 2) => (Number.isFinite(value) ? value : 0).toFixed(digits);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');

  async function fetchText(url) {
    let response;
    try { response = await fetch(appUrl(url)); } catch { throw new Error('结构文件读取失败'); }
    if (!response.ok) throw new Error('结构文件读取失败');
    return response.text();
  }
  function eligible(job) {
    return job?.status === 'completed' && Boolean(job.result?.structureUrl);
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      cache.set(url, {status: 'done', result: window.FoldspaceClash.compute(window.FoldspaceInterfaceBonds.parseHeavyAtoms(text, sniffFormat(text), window.FoldspaceInterfaceBonds.NUCLEOTIDES), {nucleic:true})});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '空间冲突检查失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('shield')}空间冲突检查</h3><span class="subtle">重原子 · 范德华重叠</span></div>`;
  }
  function noteHtml(result) {
    const extra = result?.truncated ? `只列出重叠最大的 ${result.rows.length} 对（共 ${result.total} 对）。` : '';
    return `<p class="ib-note">两个原子的范德华重叠 = 半径之和 − 距离，重叠 ≥ 0.6 Å 记为冲突（ChimeraX Clashes/Contacts 的默认阈值）。N、O、S 之间的供体–受体对先扣除 0.4 Å 的氢键容差；同一残基内、以及相隔 ≤ 5 个键以内的原子对不计。只检查标准氨基酸重原子；核酸链上的核苷酸也计入（单个核苷酸算配体，按糖磷酸骨架计键），不含氢、配体和水，所以只涉及氢原子的冲突看不到。相隔 4 个键的 ChimeraX 默认值会把脯氨酸的正常构象（前一个残基的 C 与 CD 约 2.5 Å）全部报为冲突，因此这里用 5。${extra}</p>`;
  }
  function rowHtml(row, index) {
    const isActive = active.url === currentUrl() && (active.mode === 'all' || active.index === index);
    return `<tr data-clash="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这一对原子所在的残基"><th scope="row">${escapeHTML(residue(row.first))} ↔ ${escapeHTML(residue(row.second))}</th><td>${escapeHTML(row.atoms)}</td><td>${fixed(row.distance)}</td><td><b>${fixed(row.overlap)}</b></td></tr>`;
  }
  function tableHtml(result) {
    if (!result.rows.length) return '<p class="ib-note">没有发现重原子空间冲突。</p>';
    const caption = result.truncated ? `按重叠从大到小排列，仅列出前 ${result.rows.length} 对` : '按重叠从大到小排列';
    return `<div class="ib-tools"><button type="button" class="text-button" id="clash-all" aria-pressed="${active.mode === 'all' && active.url === currentUrl()}">显示全部</button><button type="button" class="text-button" id="clash-clear">清除高亮</button><span class="ib-caption">${caption}</span></div><div class="ib-wrap"><table id="clash-matrix" aria-label="重原子空间冲突"><thead><tr><th scope="col">残基对</th><th scope="col">原子</th><th scope="col">距离 (Å)</th><th scope="col">重叠 (Å)</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}</tbody></table></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel clash-card" id="clash-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${noteHtml()}<button type="button" class="text-button" id="clash-run">检查空间冲突</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在检查原子间距…</p><button type="button" class="text-button" id="clash-run" disabled>检查中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="clash-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="clash-run">重试</button>`);
    const {result} = entry;
    const stats = result.total ? `<div class="ib-stats"><dl><div data-stat="total"><dt>冲突原子对</dt><dd><b>${result.total}</b></dd></div><div data-stat="rate"><dt>每千重原子</dt><dd><b>${fixed(result.perThousand, 1)}</b></dd></div></dl></div>` : '<p class="ib-note" role="status">结构干净：没有重原子空间冲突。</p>';
    return card(`${stats}${tableHtml(result)}${noteHtml(result)}`);
  }

  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the interface-bond highlights.
  function rowsFor(entry) {
    if (active.mode === 'all') return entry.result.rows;
    return active.index === null ? [] : [entry.result.rows[active.index]].filter(Boolean);
  }
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.clashLines = 0;
    if (!viewer || entry?.status !== 'done' || active.url !== currentUrl() || active.mode === null) return;
    rowsFor(entry).forEach(row => {
      [row.first, row.second].forEach(atom => viewer.setStyle({model:0, chain:atom.chain, resi:atom.resi}, {...state.baseStyle, stick:{radius:.18, color:COLOR}, sphere:{scale:.22, color:COLOR}}));
      state.clashLines = (state.clashLines || 0) + 1;
    });
    viewer.render();
  }
  function setActive(mode, index) {
    active.url = currentUrl(); active.mode = mode; active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#clash-matrix tbody tr[data-clash]').forEach(tr => {
      if (active.mode === 'all' || +tr.dataset.clash === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
    document.querySelector('#clash-all')?.setAttribute('aria-pressed', String(active.mode === 'all'));
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.result.rows[index]) return;
    setActive(active.mode === 'one' && active.index === index ? null : 'one', index);
    syncRows();
  }
  function bind() {
    document.querySelector('#clash-run')?.addEventListener('click', run);
    document.querySelector('#clash-all')?.addEventListener('click', () => { setActive(active.mode === 'all' ? null : 'all', null); syncRows(); });
    document.querySelector('#clash-clear')?.addEventListener('click', () => { setActive(null, null); syncRows(); });
    document.querySelectorAll('#clash-matrix tbody tr[data-clash]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.clash));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.clash);
      });
    });
  }
  // The overview card computes every interface analysis at once and hands the results to this card.
  const seed = (url, result) => cache.set(url, {status: 'done', result});
  window.Clash = {render, bind, redraw, seed};
})();
