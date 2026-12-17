/* Interface overview card: one record per chain pair, after ChimeraX
   `interfaces` — a chain network diagram plus a table with the buried area,
   interface residues, salt bridges, polar contacts and clashes of every pair.
   One click computes all four interface analyses (this card, bonds, area,
   clashes) and seeds the other three cards. Geometry lives in the *-core.js
   modules; the join lives in interface-overview-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const active = {url: null, index: null}; // current highlight
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const fixed = (value, digits = 0) => (Number.isFinite(value) ? value : 0).toFixed(digits);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');
  const hueOf = (result, chain) => HUES[Math.max(0, result.nodes.findIndex(node => node.chain === chain)) % HUES.length];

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
  function analyse(atoms) {
    const bonds = window.FoldspaceInterfaceBonds.compute(atoms), area = window.FoldspaceInterfaceArea.compute(atoms), clash = window.FoldspaceClash.compute(atoms);
    const chainSasa = {};
    for (const chain of area.chains) {
      const own = atoms.filter(atom => atom.chain === chain);
      chainSasa[chain] = window.FoldspaceInterfaceArea.sasaPerAtom(own).reduce((sum, value) => sum + value, 0);
    }
    // Size is a side result: a structure too large for it still gets the interface summary.
    let shape = null;
    try { shape = window.FoldspaceChainShape?.compute(atoms) || null; } catch { shape = null; }
    let fit = null;
    try { fit = window.FoldspaceChainFit?.compute(atoms) || null; } catch { fit = null; }
    return {bonds, area, clash, shape, fit, summary: window.FoldspaceInterfaceOverview.summarize({area, bonds, clash, chainSasa})};
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      await new Promise(resolve => setTimeout(resolve, 0)); // let the "computing" state paint before the synchronous geometry
      const outcome = analyse(window.FoldspaceInterfaceBonds.parseHeavyAtoms(text, sniffFormat(text)));
      cache.set(url, {status: 'done', ...outcome});
      window.InterfaceBonds?.seed(url, outcome.bonds);
      window.InterfaceArea?.seed(url, outcome.area);
      window.Clash?.seed(url, outcome.clash);
      if (outcome.shape) window.ChainShape?.seed(url, outcome.shape);
      if (outcome.fit) window.ChainFit?.seed(url, outcome.fit);
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '界面总览计算失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('chain')}界面总览</h3><span class="subtle">链对 · 一次计算</span></div>`;
  }
  function noteHtml(summary) {
    const extra = summary?.truncated ? `链数超过 ${summary.nodes.length}，只分析前 ${summary.nodes.length} 条链。` : '';
    return `<p class="ib-note">按链对汇总：界面面积（½ (SASA₁ + SASA₂ − SASA₁₂)，与 ChimeraX interfaces 相同的算法）、界面残基数（埋藏 ≥ ${summary?.residueCutoff ?? 15} Å²）、盐桥、极性接触和跨链空间冲突。ChimeraX interfaces 把埋藏面积 ≥ 300 Å² 的链对计为界面，图中虚线表示面积不到最大界面一半的链对。只统计标准氨基酸重原子。点击表中的一行，在 3D 视图中高亮这一对链的界面残基。${extra}</p>`;
  }
  // Nodes sit on a circle in chain order, sized by the chain's own surface.
  function networkHtml(summary) {
    const size = 220, center = size / 2, ring = 78, maxSasa = Math.max(1, ...summary.nodes.map(node => node.sasa));
    const placed = summary.nodes.map((node, index) => {
      const angle = -Math.PI / 2 + 2 * Math.PI * index / summary.nodes.length, x = center + ring * Math.cos(angle), y = center + ring * Math.sin(angle);
      return {...node, x, y, r: 7 + 13 * Math.sqrt(node.sasa / maxSasa), hue: hueOf(summary, node.chain)};
    });
    const largest = Math.max(summary.maxArea, 1), labelled = summary.edges.filter(edge => edge.area >= largest / 2).length;
    const edges = summary.edges.map((edge, index) => {
      const a = placed.find(node => node.chain === edge.first), b = placed.find(node => node.chain === edge.second);
      const dotted = edge.area < largest / 2;
      return `<line class="io-edge" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"${dotted ? ' stroke-dasharray="3 4"' : ''} stroke-width="${(1 + 2 * edge.area / largest).toFixed(2)}"/>${edge.area >= largest / 2 && labelled <= 12 ? `<text class="io-edge-label" x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 4).toFixed(1)}" text-anchor="middle">${fixed(edge.area)}</text>` : ''}`;
    }).join('');
    const nodes = placed.map(node => `<g class="io-node" data-chain="${escapeHTML(node.chain)}"><title>${escapeHTML(`链 ${node.chain}：表面积 ${fixed(node.sasa)} Å²，${node.interfaces} 个界面`)}</title><circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${node.r.toFixed(1)}" fill="${node.hue}" stroke="#ffffff" stroke-width="2"/><text class="io-node-label" x="${node.x.toFixed(1)}" y="${(node.y - node.r - 5).toFixed(1)}" text-anchor="middle">${escapeHTML(node.chain)}</text></g>`).join('');
    return `<svg class="io-network" viewBox="0 0 ${size} ${size}" role="img" aria-label="链间界面网络图：圆点是链，大小与链的表面积成正比；连线是链对，虚线表示面积不到最大界面一半">${edges}${nodes}</svg>`;
  }
  function rowHtml(edge, index, summary) {
    const isActive = active.url === currentUrl() && active.index === index;
    const share = summary.maxArea > 0 ? edge.area / summary.maxArea : 0;
    return `<tr data-edge="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这一对链的界面残基"><th scope="row"><span class="ia-chain" style="--hue:${hueOf(summary, edge.first)}">${escapeHTML(edge.first)}</span><span class="ia-link">↔</span><span class="ia-chain" style="--hue:${hueOf(summary, edge.second)}">${escapeHTML(edge.second)}</span></th><td><div class="ia-amount"><span class="ia-track" aria-hidden="true"><span class="ia-fill" style="width:${fixed(share * 100, 1)}%"></span></span><b>${fixed(edge.area)} Å²</b></div></td><td>${edge.residues}</td><td>${edge.salt}</td><td>${edge.polar}</td><td>${edge.clashes}</td><td>${edge.isInterface ? '是' : '否'}</td></tr>`;
  }
  function tableHtml(summary) {
    if (!summary.edges.length) return '<p class="ib-note">没有链对的界面面积达到 1 Å²：这些链之间没有接触面。</p>';
    return `<div class="ib-tools"><button type="button" class="text-button" id="interface-overview-clear">清除高亮</button><span class="ib-caption">按界面面积从大到小排列</span></div><div class="ib-wrap"><table id="interface-overview-matrix" aria-label="链对界面汇总"><thead><tr><th scope="col">链对</th><th scope="col">界面面积</th><th scope="col">界面残基</th><th scope="col">盐桥</th><th scope="col">极性接触</th><th scope="col">跨链冲突</th><th scope="col">计为界面</th></tr></thead><tbody>${summary.edges.map((edge, index) => rowHtml(edge, index, summary)).join('')}</tbody></table></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel interface-overview-card" id="interface-overview-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${noteHtml()}<button type="button" class="text-button" id="interface-overview-run">计算界面总览</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在计算界面面积、相互作用与空间冲突…</p><button type="button" class="text-button" id="interface-overview-run" disabled>计算中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="interface-overview-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="interface-overview-run">重试</button>`);
    const {summary} = entry;
    return card(`<div class="ib-stats"><dl><div data-stat="interfaces"><dt>界面数</dt><dd><b>${summary.interfaces}</b></dd></div><div data-stat="largest"><dt>最大界面面积</dt><dd><b>${fixed(summary.maxArea)} Å²</b></dd></div></dl></div><div class="io-body">${networkHtml(summary)}${tableHtml(summary)}</div>${noteHtml(summary)}`);
  }

  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.interfaceOverviewResidues = 0;
    if (!viewer || entry?.status !== 'done' || active.url !== currentUrl() || active.index === null) return;
    const edge = entry.summary.edges[active.index];
    if (!edge) return;
    edge.residueList.forEach(item => {
      const color = hueOf(entry.summary, item.chain);
      viewer.setStyle({model:0, chain:item.chain, resi:item.resi}, {...state.baseStyle, stick:{radius:.18, color}, sphere:{scale:.22, color}});
    });
    state.interfaceOverviewResidues = edge.residueList.length;
    viewer.render();
  }
  function setActive(index) {
    active.url = currentUrl(); active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#interface-overview-matrix tbody tr[data-edge]').forEach(tr => {
      if (+tr.dataset.edge === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.edges[index]) return;
    setActive(active.index === index ? null : index);
    syncRows();
  }
  function bind() {
    document.querySelector('#interface-overview-run')?.addEventListener('click', run);
    document.querySelector('#interface-overview-clear')?.addEventListener('click', () => { setActive(null); syncRows(); });
    document.querySelectorAll('#interface-overview-matrix tbody tr[data-edge]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.edge));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.edge);
      });
    });
  }
  window.InterfaceOverview = {render, bind, redraw};
})();
