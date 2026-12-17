/* Ligands card: small molecules, ions and other non-amino, non-water
   residues with the amino-acid residues around them, found on request in
   the browser from the structure file, cached per structure, listed with
   their nearest distance and drawn in the 3D viewer on click. The rules
   live in ligand-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const LIGAND = '#f47230', POCKET = '#008a17';
  const active = {url: null, index: null}; // highlighted row
  const residue = item => `${item.resn} ${item.chain}${item.resi}`;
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
    const typed = Number(document.querySelector('#ligand-cutoff')?.value);
    if (typed >= 2 && typed <= 10) cutoff = typed;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceLigand.parseAtoms(text, sniffFormat(text));
      cache.set(url, {status: 'done', atoms, result: window.FoldspaceLigand.compute(atoms, {cutoff})});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '配体结合残基计算失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('target')}配体与结合残基</h3><span class="subtle">非氨基酸残基 · 周围的氨基酸残基</span></div>`;
  }
  function noteHtml(result) {
    const extra = result.truncated ? `配体超过 ${result.rows.length} 个（共 ${result.total} 个），只列出前 ${result.rows.length} 个。` : '';
    return `<p class="ib-note">配体指既不是标准氨基酸也不是水的残基：小分子、离子、核苷酸和糖。结合残基是任一重原子落在配体重原子 ${fixed(result.cutoff, 1)} Å 以内的氨基酸残基（同 ChimeraX select zone 的 residues 规则：残基只要有一个原子进入范围即计入）。默认的 4.0 Å 是常用的口袋范围，可在上方调整。核酸和糖按配体列出，所以蛋白质–DNA 接触也在这里。只看重原子，不涉及氢。${extra}</p>`;
  }
  function pocketHtml(row) {
    if (!row.contacts.length) return '<td>—</td>';
    const shown = row.contacts.slice(0, 12).map(residue).map(escapeHTML).join('、');
    return `<td>${shown}${row.contacts.length > 12 ? ` 等 ${row.contacts.length} 个` : ''}</td>`;
  }
  function rowHtml(row, index) {
    const isActive = active.url === currentUrl() && active.index === index;
    return `<tr data-ligand="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这个配体及其结合残基"><th scope="row">${escapeHTML(row.resn)}</th><td>${escapeHTML(row.chain)}${escapeHTML(String(row.resi))}</td><td>${row.atoms}</td><td><b>${row.residues}</b></td><td>${row.nearest === null ? '—' : fixed(row.nearest)}</td>${pocketHtml(row)}</tr>`;
  }
  function tableHtml(result) {
    if (!result.rows.length) return '<p class="ib-note" role="status">结构中没有配体：所有残基都是标准氨基酸。</p>';
    return `<div class="ib-wrap"><table id="ligand-matrix" aria-label="配体与结合残基"><thead><tr><th scope="col">配体</th><th scope="col">位置</th><th scope="col">重原子</th><th scope="col">结合残基</th><th scope="col">最近距离 (Å)</th><th scope="col">结合残基列表</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}</tbody></table></div>`;
  }
  function toolsHtml() {
    return `<div class="ib-tools"><label>范围 <input type="number" id="ligand-cutoff" min="2" max="10" step="0.5" value="${fixed(cutoff, 1)}" aria-label="结合残基范围（Å）"></label> Å<button type="button" class="text-button" id="ligand-clear">清除高亮</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel ligand-card" id="ligand-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${toolsHtml()}<button type="button" class="text-button" id="ligand-run">查找配体</button>`);
    if (entry.status === 'busy') return card(`${toolsHtml()}<p class="ib-note" role="status">正在计算原子间距…</p><button type="button" class="text-button" id="ligand-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="ligand-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="ligand-run">重试</button>`);
    const {result} = entry;
    const stats = result.rows.length ? `<div class="ib-stats"><dl><div data-stat="ligands"><dt>配体</dt><dd><b>${result.total}</b></dd></div><div data-stat="bound"><dt>有结合残基的配体</dt><dd><b>${result.rows.filter(row => row.residues).length}</b></dd></div></dl></div>` : '';
    return card(`${toolsHtml()}${stats}${tableHtml(result)}${noteHtml(result)}`);
  }

  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the clash highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl()), row = entry?.status === 'done' ? entry.result.rows[active.index] : null;
    state.ligandLines = 0;
    if (!viewer || !row || active.url !== currentUrl() || active.index === null) return;
    const {chain, resi} = row;
    viewer.setStyle({model:0, chain, resi}, {stick:{radius:.22, color:LIGAND}, sphere:{scale:.26, color:LIGAND}});
    row.contacts.forEach(item => viewer.setStyle({model:0, chain:item.chain, resi:item.resi}, {...state.baseStyle, stick:{radius:.18, color:POCKET}, sphere:{scale:.22, color:POCKET}}));
    state.ligandLines = row.residues;
    viewer.render();
  }
  function setActive(index) {
    active.url = currentUrl(); active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#ligand-matrix tbody tr[data-ligand]').forEach(tr => {
      if (+tr.dataset.ligand === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.result.rows[index]) return;
    setActive(active.index === index ? null : index);
    syncRows();
  }
  // The range is one setting for the whole page: it is kept while jobs change.
  let cutoff = window.FoldspaceLigand.CUTOFF;
  function setChanged(value) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done') return;
    cutoff = value;
    entry.result = window.FoldspaceLigand.compute(entry.atoms, {cutoff});
    if (active.index !== null && !entry.result.rows[active.index]) setActive(null);
    renderMain();
    syncRows();
  }
  function bind() {
    document.querySelector('#ligand-run')?.addEventListener('click', run);
    document.querySelector('#ligand-clear')?.addEventListener('click', () => { setActive(null); syncRows(); });
    document.querySelector('#ligand-cutoff')?.addEventListener('change', event => {
      const value = Number(event.target.value);
      if (Number.isFinite(value) && value >= 2 && value <= 10) setChanged(value); else event.target.value = fixed(cutoff, 1);
    });
    document.querySelectorAll('#ligand-matrix tbody tr[data-ligand]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.ligand));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.ligand);
      });
    });
  }
  // The overview card computes every analysis at once and hands the results to this card.
  const seed = (url, result, atoms) => cache.set(url, {status: 'done', result, atoms});
  window.Ligands = {render, bind, redraw, seed};
})();
