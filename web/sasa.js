/* Solvent-accessibility card: per-chain relative solvent accessibility
   computed on request in the browser from the structure file, cached per
   structure. A threshold dial selects the residues counted as buried;
   clicking a chain shows those residues in the 3D viewer. The method lives
   in sasa-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const COLOR = '#3b5bdb';
  const DEFAULT_THRESHOLD = 25, MAX_ROWS = 200;
  const ui = {threshold: DEFAULT_THRESHOLD, url: null, chain: null}; // threshold and highlighted chain
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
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
    ui.url = null; ui.chain = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceSasa.parseAtoms(text, sniffFormat(text));
      if (!atoms.length) throw new Error('结构文件中没有可分析的标准氨基酸原子。');
      cache.set(url, {status: 'done', result: window.FoldspaceSasa.compute(atoms)});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '溶剂可及性计算失败'});
    }
    renderMain();
  }
  const below = (chain, threshold) => chain.residues.filter(residue => residue.rsa < threshold / 100).length;
  const percent = value => Math.round(value * 100) + '%';
  const area = value => Math.round(value).toLocaleString('en-US');

  const heading = () => `<div class="panel-heading"><h3>${icon('target')}溶剂可及性</h3><span class="subtle">Shrake-Rupley · Tien 归一化</span></div>`;
  function noteHtml() {
    return '<p class="ib-note">按 Shrake-Rupley 数值法计算：每个重原子周围取 92 个探针点（探针半径 1.4 Å，Bondi 范德华半径），不被其他原子遮挡的点的比例乘以球面积即为该原子的可及面积。相对可及性 = 残基可及面积 ÷ 该氨基酸的最大可及面积（Tien 等 2013 的 Gly-X-Gly 三肽上限）。该上限用 DSSP 测得，这里的数值与 DSSP 接近但不相同；链末端的相对可及性可能超过 100%。只计算标准氨基酸的重原子：水、配体和离子不遮挡表面，紧邻配体的残基会被高估。</p>';
  }
  function rowHtml(chain, index, result) {
    const isActive = ui.url === currentUrl() && ui.chain === index;
    return `<tr data-sasa="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中标出这条链里相对可及性低于阈值的残基"><th scope="row">${escapeHTML(chain.chain)}</th><td>${chain.residues.length}</td><td><b>${percent(chain.mean)}</b></td><td data-under>${below(chain, ui.threshold)}</td></tr>`;
  }
  function tableHtml(result) {
    if (!result.chains.length) return '<p class="ib-note" role="status">没有可计算的残基。</p>';
    const shown = result.chains.slice(0, MAX_ROWS);
    const extra = result.chains.length > MAX_ROWS ? `<p class="ib-note">链超过 ${MAX_ROWS} 条（共 ${result.chains.length} 条），只列出前 ${MAX_ROWS} 条。</p>` : '';
    return `<div class="ib-wrap"><table id="sasa-matrix" aria-label="每条链的溶剂可及性"><thead><tr><th scope="col">链</th><th scope="col">残基数</th><th scope="col">平均相对可及性</th><th scope="col">低于阈值的残基</th></tr></thead><tbody>${shown.map((chain, index) => rowHtml(chain, index, result)).join('')}</tbody></table></div>${extra}`;
  }
  function toolsHtml() {
    return `<div class="ib-tools sa-tools"><label for="sasa-threshold">相对可及性低于 <output id="sasa-threshold-value">${ui.threshold}%</output></label><input type="range" id="sasa-threshold" min="5" max="95" step="5" value="${ui.threshold}"><button type="button" class="text-button" id="sasa-clear">清除标注</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel sasa-card" id="sasa-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="sasa-run">计算溶剂可及性</button>`);
    if (entry.status === 'busy') return card(`<p class="ib-note" role="status">正在计算溶剂可及性…</p><button type="button" class="text-button" id="sasa-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="sasa-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="sasa-run">重试</button>`);
    const {result} = entry, residues = result.chains.reduce((sum, chain) => sum + chain.residues.length, 0);
    const stats = `<div class="ib-stats"><dl><div data-stat="total"><dt>总可及面积 (Å²)</dt><dd><b>${area(result.total)}</b></dd></div><div data-stat="residues"><dt>蛋白质残基</dt><dd><b>${residues}</b></dd></div><div data-stat="buried"><dt>低于阈值的残基</dt><dd><b data-under-total>${result.chains.reduce((sum, chain) => sum + below(chain, ui.threshold), 0)}</b></dd></div></dl></div>`;
    return card(`${stats}${tableHtml(result)}${toolsHtml()}${noteHtml()}`);
  }
  // The threshold dial updates the counts in place so the slider keeps focus.
  function setThreshold(value) {
    const entry = cache.get(currentUrl());
    ui.threshold = value;
    document.getElementById('sasa-threshold-value').textContent = value + '%';
    if (entry?.status !== 'done') return;
    document.querySelectorAll('#sasa-matrix tbody tr[data-sasa]').forEach(tr => { tr.querySelector('[data-under]').textContent = below(entry.result.chains[+tr.dataset.sasa], value); });
    document.querySelector('#sasa-card [data-under-total]').textContent = entry.result.chains.reduce((sum, chain) => sum + below(chain, value), 0);
    if (ui.chain !== null) applyViewerStyle(); // redraws the highlight with the new set
  }
  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.sasaMarked = 0;
    if (!viewer || entry?.status !== 'done' || ui.url !== currentUrl() || ui.chain === null) return;
    const chain = entry.result.chains[ui.chain];
    chain.residues.filter(residue => residue.rsa < ui.threshold / 100).forEach(residue => {
      viewer.setStyle({model:0, chain:residue.chain, resi:residue.resi}, {...state.baseStyle, stick:{radius:.18, color:COLOR}, sphere:{scale:.22, color:COLOR}});
      state.sasaMarked += 1;
    });
    viewer.render();
  }
  function setChain(index) {
    ui.url = currentUrl(); ui.chain = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
    syncRows();
  }
  function syncRows() {
    document.querySelectorAll('#sasa-matrix tbody tr[data-sasa]').forEach(tr => {
      if (+tr.dataset.sasa === ui.chain) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function bind() {
    document.querySelector('#sasa-run')?.addEventListener('click', run);
    document.querySelector('#sasa-clear')?.addEventListener('click', () => setChain(null));
    document.getElementById('sasa-threshold')?.addEventListener('input', event => setThreshold(+event.target.value));
    document.querySelectorAll('#sasa-matrix tbody tr[data-sasa]').forEach(tr => {
      const pick = () => setChain(+tr.dataset.sasa === ui.chain ? null : +tr.dataset.sasa);
      tr.addEventListener('click', pick);
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick();
      });
    });
  }
  window.Sasa = {render, bind, redraw};
})();
