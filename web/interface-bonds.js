/* Interface bonds card: salt bridges and polar contacts between chains of
   the displayed structure. PDBsum's interface pages list exactly these two
   interaction types for a chain pair; here they are computed on request in
   the browser from the structure file, cached per structure, listed with
   distances and drawn in the 3D viewer on click. All criteria live in
   interface-bonds-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const STYLE = {salt:{color:'#f47230', label:'盐桥'}, polar:{color:'#257de0', label:'极性接触'}, phosphate:{color:'#f47230', label:'磷酸盐桥'}, base:{color:'#257de0', label:'碱基接触'}, 'phosphate-h':{color:'#257de0', label:'磷酸氢键'}, 'base-pair':{color:'#0f9d8a', label:'配对氢键'}};
  // Hydrogen-bond geometry of a polar contact (ChimeraX hbonds: the precise
  // criteria, the same relaxed by tolerances, or not judgeable).
  const GEOMETRY = {precise:{label:'满足', hint:'满足氢键几何'}, relaxed:{label:'宽松', hint:'仅在放宽判据内满足'}, poor:{label:'不满足', hint:'距离在范围内但几何不满足'}, unknown:{label:'—', hint:'无法判断：氢原子位置不固定或缺少相邻残基'}};
  const geometryOf = row => row.type !== 'polar' || !row.geometry ? 'unknown' : row.geometry.grade;
  const geometryTitle = row => {
    const geo = row.geometry;
    if (row.type === 'phosphate') return '盐桥不按氢键几何分级';
    if (row.type === 'base-pair') return '碱基配对的氢键：只按距离判断，不判断几何';
    if (row.type === 'base' || row.type === 'phosphate-h') return '只按距离判断：文件里没有氢原子，不判断几何';
    if (row.type !== 'polar') return '盐桥不按氢键几何分级';
    if (!geo) return GEOMETRY.unknown.hint;
    return `${GEOMETRY[geo.grade].hint}：D–H···A 角 ${geo.angle.toFixed(1)}°，H···A ${geo.hDistance.toFixed(2)} Å`;
  };
  const active = {url:null, mode:null, index:null}; // current highlight
  const lineAtoms = []; // [start, end] of every highlight line drawn
  const residue = atom => `${atom.resn} ${atom.chain}${atom.resi}`;
  const fixed = value => (Number.isFinite(value) ? value : 0).toFixed(2);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  // Every hydrogen bond of every base pair of the file (base-pair-core.js, after DSSR), on one chain or two.
  function pairBonds(text, api) {
    const pairs = window.FoldspaceBasePairs;
    return pairs ? pairs.hydrogenBonds(pairs.compute(api.parseHeavyAtoms(text, sniffFormat(text), api.NUCLEOTIDES)).rows) : [];
  }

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
      const text = await fetchText(url), api = window.FoldspaceInterfaceBonds;
      const result = api.compute(api.parseHeavyAtoms(text, sniffFormat(text))); // amino acids only, as before
      result.nucleic = api.computeNucleic(api.parseHeavyAtoms(text, sniffFormat(text), api.NUCLEOTIDES)); // the same file read with the nucleotides
      result.pairs = pairBonds(text, api); // and the base pairs between them
      cache.set(url, {status: 'done', result});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '界面相互作用计算失败'});
    }
    renderMain();
  }

  function heading() {
    const withPairs = Boolean(cache.get(currentUrl())?.result?.pairs?.length); // base pairs may join two chains or sit inside one
    return `<div class="panel-heading"><h3>${icon('chain')}界面盐桥与极性接触</h3><span class="subtle">跨链${withPairs ? ' + 碱基配对' : ''} · 重原子判据</span></div>`;
  }
  function noteHtml(extra = '') {
    return `<p class="ib-note">盐桥：带电 N（Lys、Arg）与带电 O（Asp、Glu）距离 ≤ 4.0 Å（Barlow & Thornton 1983）。极性接触：供体与受体重原子距离 ≤ 3.5 Å。预测结构未加氢。主链酰胺的极性接触按氢键几何分级（ChimeraX hbonds 的精确判据与放宽容差 distSlop 0.4 Å、angleSlop 20°）：满足 = H···A ≤ 2.5 Å 且 D–H···A 角 ≥ 120°；宽松 = 仅在放宽判据内满足。侧链羟基等氢原子位置不固定的接触只按距离判断。只统计不同链之间、标准氨基酸之间的原子对。结构里有核酸链时，同一张表还列出蛋白质–核酸接触：Lys、Arg 的带电氮与磷酸基的氧（O1P/O2P）距离 ≤ 4.0 Å 记为磷酸盐桥；其它蛋白质供体（Ser、Thr、Tyr 的羟基，Asn、Gln、His、Trp 的侧链，主链酰胺氮）与磷酸基的氧距离 ≤ 3.5 Å 记为磷酸氢键，已成盐桥的残基对不重复列出；蛋白质的供体或受体与碱基的供体或受体（A、G、C、U/T 的 Watson–Crick 边和 Hoogsteen 边上的 N、O）距离 ≤ 3.5 Å 记为碱基接触，只按距离判断。只算连成链的核苷酸，孤立的核苷酸按配体处理。${extra}</p>`;
  }
  function rowHtml(row, index) {
    const style = STYLE[row.type];
    const isActive = active.url === currentUrl() && (active.mode === 'all' || active.index === index);
    return `<tr data-bond="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这一对相互作用"><td><span class="ib-type ib-${row.type}">${style.label}</span></td><th scope="row">${escapeHTML(residue(row.first))} ↔ ${escapeHTML(residue(row.second))}</th><td>${escapeHTML(row.atoms)}</td><td>${fixed(row.distance)}</td><td><span class="ib-geo" data-grade="${geometryOf(row)}" title="${escapeHTML(geometryTitle(row))}">${GEOMETRY[geometryOf(row)].label}</span></td></tr>`;
  }
  function tableHtml(result) {
    const nucleic = result.nucleic?.rows || [], pairs = result.pairs || [], total = result.rows.length + result.truncated + nucleic.length + (result.nucleic?.truncated || 0) + pairs.length;
    if (!total) return '<p class="ib-note">在这组链之间没有发现盐桥、极性接触或碱基配对。</p>';
    const shown = result.rows.length + nucleic.length + pairs.length, caption = total > shown ? `仅列出前 ${shown} 个（共 ${total} 个）` : '';
    return `<div class="ib-tools"><button type="button" class="text-button" id="interface-bonds-all" aria-pressed="${active.mode === 'all' && active.url === currentUrl()}">显示全部</button><button type="button" class="text-button" id="interface-bonds-clear">清除高亮</button><span class="ib-caption">${caption || '点击一行在 3D 视图中高亮'}</span></div><div class="ib-wrap"><table id="interface-bonds-matrix" aria-label="链间盐桥、极性接触与碱基配对氢键"><thead><tr><th scope="col">类型</th><th scope="col">残基对</th><th scope="col">原子</th><th scope="col">距离 (Å)</th><th scope="col">氢键几何</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}${nucleic.map((row, i) => rowHtml(row, result.rows.length + i)).join('')}${pairs.map((row, i) => rowHtml(row, result.rows.length + nucleic.length + i)).join('')}</tbody></table></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const entry = cache.get(currentUrl());
    if (!entry) return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}${noteHtml()}<button type="button" class="text-button" id="interface-bonds-run">计算界面相互作用</button></section>`;
    if (entry.status === 'busy') return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<p class="ib-note" role="status">正在读取并分析结构…</p><button type="button" class="text-button" id="interface-bonds-run" disabled>计算中…</button></section>`;
    if (entry.status === 'error') return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<p class="ib-error" id="interface-bonds-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="interface-bonds-run">重试</button></section>`;
    const {result} = entry;
    return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<div class="ib-stats"><dl><div data-stat="salt"><dt>盐桥</dt><dd><b>${result.salt}</b></dd></div><div data-stat="polar"><dt>极性接触</dt><dd><b>${result.polar}</b></dd></div><div data-stat="precise"><dt>几何满足</dt><dd><b>${result.precise}</b></dd></div>${result.nucleic?.rows.length ? `<div data-stat="phosphate"><dt>磷酸盐桥</dt><dd><b>${result.nucleic.phosphate}</b></dd></div><div data-stat="phosphate-h"><dt>磷酸氢键</dt><dd><b>${result.nucleic.phosphateH}</b></dd></div><div data-stat="base"><dt>碱基接触</dt><dd><b>${result.nucleic.base}</b></dd></div>` : ''}${result.pairs?.length ? `<div data-stat="base-pair"><dt>配对氢键</dt><dd><b>${result.pairs.length}</b></dd></div>` : ''}</dl><p class="ib-note ib-geo-sum">主链酰胺接触中：几何满足 ${result.precise} 个 · 宽松 ${result.relaxed} 个 · 不满足 ${result.poor} 个 · 无法判断 ${result.unknown} 个。所有接触都列出，分级不改变计数。</p></div>${tableHtml(result)}${noteHtml()}</section>`;
  }

  // Highlight lines are imperative shapes: cleared and redrawn whenever the
  // viewer reloads or is restyled, exactly like the PAE contact lines.
  function clearHighlight(viewer) {
    viewer.removeAllShapes();
    state.interfaceBondLines = 0;
    lineAtoms.length = 0;
  }
  function drawRow(viewer, row) {
    const color = STYLE[row.type].color;
    [row.first, row.second].forEach(atom => viewer.setStyle({model:0, chain:atom.chain, resi:atom.resi}, {...state.baseStyle, stick:{radius:.18, color}, sphere:{scale:.22, color}}));
    lineAtoms.push([row.first, row.second, color]);
    viewer.addCylinder({start:{x:row.first.xyz[0], y:row.first.xyz[1], z:row.first.xyz[2]}, end:{x:row.second.xyz[0], y:row.second.xyz[1], z:row.second.xyz[2]}, radius:.1, color});
    state.interfaceBondLines = (state.interfaceBondLines || 0) + 1;
  }
  const allRows = entry => [...entry.result.rows, ...(entry.result.nucleic?.rows || []), ...(entry.result.pairs || [])];
  function rowsFor(entry) {
    if (active.mode === 'all') return allRows(entry);
    return active.index === null ? [] : [allRows(entry)[active.index]].filter(Boolean);
  }
  // Called after the viewer loaded the structure and after every restyle
  // (which removes all shapes and atom styles).
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    if (!viewer || entry?.status !== 'done') return;
    state.interfaceBondLines = 0;
    if (active.url !== currentUrl() || active.mode === null) return;
    rowsFor(entry).forEach(row => drawRow(viewer, row));
    viewer.render();
  }
  function setActive(mode, index) {
    active.url = currentUrl(); active.mode = mode; active.index = index;
    const viewer = state.viewer;
    if (viewer) { applyViewerStyle(); } // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    const card = document.querySelector('#interface-bonds-card');
    card?.querySelectorAll('#interface-bonds-matrix tbody tr[data-bond]').forEach(tr => {
      const on = active.mode === 'all' || +tr.dataset.bond === active.index;
      if (on) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
    const all = card?.querySelector('#interface-bonds-all');
    if (all) all.setAttribute('aria-pressed', String(active.mode === 'all'));
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !allRows(entry)[index]) return;
    setActive(active.mode === 'one' && active.index === index ? null : 'one', index);
    syncRows();
  }
  function bind() {
    document.querySelector('#interface-bonds-run')?.addEventListener('click', run);
    document.querySelector('#interface-bonds-all')?.addEventListener('click', () => { setActive(active.mode === 'all' ? null : 'all', null); syncRows(); });
    document.querySelector('#interface-bonds-clear')?.addEventListener('click', () => { setActive(null, null); syncRows(); });
    document.querySelectorAll('#interface-bonds-matrix tbody tr[data-bond]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.bond));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.bond);
      });
    });
  }
  // The overview card computes every interface analysis at once and hands the results to this card.
  const seed = (url, result) => cache.set(url, {status: 'done', result});
  window.InterfaceBonds = {render, bind, redraw, seed};
})();
