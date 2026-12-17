/* Chain size and shape card: radius of gyration and largest dimension per
   chain and for the whole complex, computed on request in the browser from
   the structure file and cached per structure. The definitions live in
   chain-shape-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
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
      cache.set(url, {status: 'done', result: window.FoldspaceChainShape.compute(window.FoldspaceInterfaceBonds.parseHeavyAtoms(text, sniffFormat(text)))});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '链尺寸计算失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('chain')}链尺寸与形状</h3><span class="subtle">回转半径 · 最大直径</span></div>`;
  }
  function noteHtml(result) {
    const extra = result.truncated ? `链超过 ${result.chains.length} 条，只列出前 ${result.chains.length} 条；整体一行仍包含全部链。` : '';
    return `<p class="ib-note">回转半径 Rg = √(Σ mᵢ·|rᵢ − r̃|² / Σ mᵢ)，按标准氨基酸重原子的原子质量加权，不含氢、配体和水，所以比含氢的实测值略小。最大直径 Dmax 是任意两个原子间的最长距离，也是小角散射常报告的最大尺寸。Dmax / Rg 与大小无关：均匀实心球为 ${fixed(result.sphere, 2)}（虚线位置），数值越大形状越舒展。这里只给读数，不设合格线。椭球轴是与该链有相同惯量的均匀实心椭球的三个半轴（a ≥ b ≥ c，对应 ChimeraX measure inertia 的显示），a / b 越大越细长，球为 1；所有原子共线或共面时 b 或 c 为 0。${extra}</p>`;
  }
  // The ratio bar spans 0-4; the sphere mark is a reference, not a target.
  const ratioHtml = ratio => ratio === null ? '<td>—</td>' : `<td><b>${fixed(ratio)}</b><span class="cs-bar" aria-hidden="true"><i style="width:${Math.min(100, ratio/4*100).toFixed(1)}%"></i><em style="left:${(2.582/4*100).toFixed(1)}%"></em></span></td>`;
  function rowHtml(row, isTotal) {
    return `<tr${isTotal ? ' class="cs-total"' : ` data-chain="${escapeHTML(row.chain)}"`}><th scope="row">${isTotal ? '整体' : `链 ${escapeHTML(row.chain)}`}</th><td>${row.residues}</td><td>${row.atoms}</td><td>${fixed(row.rg)}</td><td>${fixed(row.dmax)}</td>${ratioHtml(row.ratio)}<td>${row.a > 0 ? `${fixed(row.a)} / ${fixed(row.b)} / ${fixed(row.c)}` : '—'}</td><td>${row.elongation === null ? '—' : fixed(row.elongation)}</td>`;
  }
  function tableHtml(result) {
    return `<div class="ib-wrap"><table id="chain-shape-matrix" aria-label="链尺寸与形状"><thead><tr><th scope="col">链</th><th scope="col">残基</th><th scope="col">重原子</th><th scope="col">Rg (Å)</th><th scope="col">Dmax (Å)</th><th scope="col">Dmax / Rg</th><th scope="col">椭球轴 a / b / c (Å)</th><th scope="col">a / b</th></tr></thead><tbody>${result.chains.map(row => rowHtml(row)).join('')}${result.chains.length > 1 ? rowHtml(result.total, true) : ''}</tbody></table></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel chain-shape-card" id="chain-shape-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="chain-shape-run">计算链尺寸</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在计算原子间距…</p><button type="button" class="text-button" id="chain-shape-run" disabled>计算中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="chain-shape-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="chain-shape-run">重试</button>`);
    const {result} = entry;
    return card(`<div class="ib-stats"><dl><div data-stat="rg"><dt>整体 Rg</dt><dd><b>${fixed(result.total.rg)} Å</b></dd></div><div data-stat="dmax"><dt>整体 Dmax</dt><dd><b>${fixed(result.total.dmax)} Å</b></dd></div></dl></div>${tableHtml(result)}${noteHtml(result)}`);
  }
  function bind() {
    document.querySelector('#chain-shape-run')?.addEventListener('click', run);
  }
  // The overview card hands over a result computed for the same structure.
  const seed = (url, result) => cache.set(url, {status: 'done', result});
  window.ChainShape = {render, bind, seed};
})();
