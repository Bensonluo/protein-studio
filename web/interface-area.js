/* Interface area card: solvent-accessible area buried between each pair of
   chains, after ChimeraX `measure buriedarea`. Computed on request in the
   browser from the structure file, cached per structure, listed per chain
   pair with the interface residues, and highlighted in the 3D viewer on
   click. All geometry lives in interface-area-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const active = {url: null, index: null}; // current highlight
  const residue = entry => `${entry.resn} ${entry.chain}${entry.resi}`;
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const fixed = (value, digits = 0) => (Number.isFinite(value) ? value : 0).toFixed(digits);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');
  const hueOf = (result, chain) => HUES[Math.max(0, result.chains.indexOf(chain)) % HUES.length];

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
      await new Promise(resolve => setTimeout(resolve, 0)); // let the "computing" state paint before the synchronous geometry
      const api = window.FoldspaceInterfaceArea, api2 = window.FoldspaceInterfaceBonds, atoms = api2.parseHeavyAtoms(text, sniffFormat(text), api2.NUCLEOTIDES); // amino acids and nucleotides
      cache.set(url, {status: 'done', result: api.compute(atoms, {nucleic:true})});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '界面面积计算失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('chain')}界面埋藏面积</h3><span class="subtle">溶剂可及 · 按链对</span></div>`;
  }
  function noteHtml(result) {
    const extra = result?.truncated ? `链数超过 ${result.chains.length}，只分析前 ${result.chains.length} 条链。` : '';
    return `<p class="ib-note">界面面积 = ½ (SASA₁ + SASA₂ − SASA₁₂)，即两条链结合后失去的溶剂可及面积的一半（ChimeraX measure buriedarea 的定义）。SASA 用 Shrake–Rupley 算法，探针 1.4 Å，每个原子 240 个采样点；原子半径取 Bondi 值。只统计标准氨基酸重原子；核酸链上的核苷酸也计入（单个核苷酸算配体），不含氢、配体、离子和水，因此数值与使用其他半径或包含氢原子的工具会有差异。极性占比指界面面积中 N、O 原子所占的比例。只列出面积 ≥ 1 Å² 的链对；点击一行在 3D 视图中按链着色显示界面残基（埋藏 ≥ 1 Å²）。${extra}</p>`;
  }
  function residueHtml(entry, result) {
    const shown = entry.residues.map(item => `<span class="ia-residue"><i style="background-color:${hueOf(result, item.chain)}" aria-hidden="true"></i>${escapeHTML(residue(item))}</span>`).join('');
    const more = entry.residueCount > entry.residues.length ? `<span class="ib-caption">另有 ${entry.residueCount - entry.residues.length} 个未列出</span>` : '';
    return `<div class="ia-residues">${shown}${more}</div>`;
  }
  function rowHtml(pair, index, result) {
    const isActive = active.url === currentUrl() && active.index === index;
    const share = result.pairs[0].area > 0 ? pair.area / result.pairs[0].area : 0;
    return `<tr data-pair="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这一对链的界面残基"><th scope="row"><span class="ia-chain" style="--hue:${hueOf(result, pair.first)}">${escapeHTML(pair.first)}</span><span class="ia-link">↔</span><span class="ia-chain" style="--hue:${hueOf(result, pair.second)}">${escapeHTML(pair.second)}</span></th><td><div class="ia-amount"><span class="ia-track" aria-hidden="true"><span class="ia-fill" style="width:${fixed(share * 100, 1)}%;background-color:var(--hue,#257de0)"></span></span><b>${fixed(pair.area)} Å²</b></div></td><td>${fixed(pair.polar * 100)}%</td><td>${pair.residueCount}</td><td>${residueHtml(pair, result)}</td></tr>`;
  }
  function tableHtml(result) {
    if (!result.pairs.length) return '<p class="ib-note">没有链对的界面面积达到 1 Å²：这些链之间没有接触面。</p>';
    return `<div class="ib-tools"><button type="button" class="text-button" id="interface-area-clear">清除高亮</button><span class="ib-caption">按界面面积从大到小排列</span></div><div class="ib-wrap"><table id="interface-area-matrix" aria-label="链对界面埋藏面积"><thead><tr><th scope="col">链对</th><th scope="col">界面面积</th><th scope="col">极性占比</th><th scope="col">界面残基</th><th scope="col">残基列表</th></tr></thead><tbody>${result.pairs.map((pair, index) => rowHtml(pair, index, result)).join('')}</tbody></table></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel interface-area-card" id="interface-area-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${noteHtml()}<button type="button" class="text-button" id="interface-area-run">计算界面面积</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在计算溶剂可及面积…</p><button type="button" class="text-button" id="interface-area-run" disabled>计算中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="interface-area-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="interface-area-run">重试</button>`);
    return card(`<div class="ib-stats ia-stats"><dl><div data-stat="pairs"><dt>有界面的链对</dt><dd><b>${entry.result.pairs.length}</b></dd></div><div data-stat="largest"><dt>最大界面面积</dt><dd><b>${fixed(entry.result.pairs[0]?.area || 0)} Å²</b></dd></div></dl></div>${tableHtml(entry.result)}${noteHtml(entry.result)}`);
  }

  // Highlight sticks are imperative styles: re-applied whenever the viewer
  // reloads or is restyled (which resets every atom style).
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.interfaceAreaResidues = 0;
    if (!viewer || entry?.status !== 'done' || active.url !== currentUrl() || active.index === null) return;
    const pair = entry.result.pairs[active.index];
    if (!pair) return;
    pair.residues.forEach(item => viewer.setStyle({model:0, chain:item.chain, resi:item.resi}, {...state.baseStyle, stick:{radius:.18, color:hueOf(entry.result, item.chain)}, sphere:{scale:.22, color:hueOf(entry.result, item.chain)}}));
    state.interfaceAreaResidues = pair.residues.length;
    viewer.render();
  }
  function setActive(index) {
    active.url = currentUrl(); active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#interface-area-matrix tbody tr[data-pair]').forEach(tr => {
      if (+tr.dataset.pair === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.result.pairs[index]) return;
    setActive(active.index === index ? null : index);
    syncRows();
  }
  function bind() {
    document.querySelector('#interface-area-run')?.addEventListener('click', run);
    document.querySelector('#interface-area-clear')?.addEventListener('click', () => { setActive(null); syncRows(); });
    document.querySelectorAll('#interface-area-matrix tbody tr[data-pair]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.pair));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.pair);
      });
    });
  }
  // The overview card computes every interface analysis at once and hands the results to this card.
  const seed = (url, result) => cache.set(url, {status: 'done', result});
  window.InterfaceArea = {render, bind, redraw, seed};
})();
