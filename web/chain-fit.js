/* Same-sequence chain superposition card: Cα RMSD between chains whose
   residue names match position for position, computed on request in the
   browser from the structure file and cached per structure. The rules live
   in chain-fit-core.js. */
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
    if (job?.status !== 'completed' || !job.result?.structureUrl) return false;
    const ids = [...new Set((job.chains || []).map((c, i) => String(c.id || String.fromCharCode(65 + i)).trim()).filter(Boolean))];
    return ids.length >= 2;
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      cache.set(url, {status: 'done', result: window.FoldspaceChainFit.compute(window.FoldspaceInterfaceBonds.parseHeavyAtoms(text, sniffFormat(text)))});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '链叠合失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('layers')}同序列链叠合</h3><span class="subtle">Cα · 最小二乘刚体叠合</span></div>`;
  }
  function noteHtml(result) {
    const extra = result.truncated ? `链对超过 ${result.rows.length} 组，后面的链对没有叠合。` : '';
    return `<p class="ib-note">把一条链的 Cα 按残基顺序一一对应，用最小二乘刚体变换叠合到另一条链上（同 matchmaker 的拟合方式），报告全部 Cα 对的 RMSD。只比较残基名称逐位相同的链对，不做序列比对，也不剔除偏离的残基；长度不同或序列不同的链对不做叠合，列在下方。同源多聚体的各拷贝 RMSD 越小，说明预测出的亚基构象越一致。这里只给读数，不设合格线。${extra}</p>`;
  }
  const rowHtml = row => `<tr><th scope="row">链 ${escapeHTML(row.first)} ↔ 链 ${escapeHTML(row.second)}</th><td>${row.length}</td><td><b>${fixed(row.rmsd)}</b></td></tr>`;
  function tableHtml(result) {
    const body = result.rows.length ? `<div class="ib-wrap"><table id="chain-fit-matrix" aria-label="同序列链叠合"><thead><tr><th scope="col">链对</th><th scope="col">Cα 数</th><th scope="col">RMSD (Å)</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}</tbody></table></div>` : '';
    const skipped = result.skipped.length ? `<p class="ib-note">未叠合：${result.skipped.map(s => `链 ${escapeHTML(s.first)} ↔ 链 ${escapeHTML(s.second)}（${escapeHTML(s.reason)}）`).join('；')}。</p>` : '';
    return body + skipped;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel chain-fit-card" id="chain-fit-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="chain-fit-run">叠合同序列链</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在叠合链…</p><button type="button" class="text-button" id="chain-fit-run" disabled>叠合中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="chain-fit-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="chain-fit-run">重试</button>`);
    const {result} = entry;
    const stats = result.rows.length ? `<div class="ib-stats"><dl><div data-stat="pairs"><dt>叠合的链对</dt><dd><b>${result.rows.length}</b></dd></div><div data-stat="maxRmsd"><dt>最大 RMSD</dt><dd><b>${fixed(result.maxRmsd)} Å</b></dd></div><div data-stat="minRmsd"><dt>最小 RMSD</dt><dd><b>${fixed(result.minRmsd)} Å</b></dd></div></dl></div>` : '<p class="ib-note" role="status">没有残基名称逐位相同的链对。</p>';
    return card(`${stats}${tableHtml(result)}${noteHtml(result)}`);
  }
  function bind() {
    document.querySelector('#chain-fit-run')?.addEventListener('click', run);
  }
  // The overview card hands over a result computed for the same structure.
  const seed = (url, result) => cache.set(url, {status: 'done', result});
  window.ChainFit = {render, bind, seed};
})();
