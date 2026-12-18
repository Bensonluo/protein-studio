/* Disulfide-bond card: measured on request in the browser from the
   structure file, cached per structure. Clicking a bond marks its two
   cysteines in the 3D viewer. The definition lives in ssbond-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const COLOR = '#e8590c'; // highlight color, distinct from the structure's colors
  const ui = {url: null, index: null}; // highlighted bond
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');
  const core = () => window.FoldspaceSSBond;
  const residueLabel = residue => `${residue.resn} ${residue.chain}${residue.resi}`;

  async function fetchText(url) {
    let response;
    try { response = await fetch(appUrl(url)); } catch { throw new Error('结构文件读取失败'); }
    if (!response.ok) throw new Error('结构文件读取失败');
    return response.text();
  }
  function eligible(job) {
    return job?.status === 'completed' && Boolean(job.result?.structureUrl) && Boolean(core());
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    ui.url = null; ui.index = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = core().parseHeavyAtoms(text, sniffFormat(text));
      if (!atoms.length) throw new Error('结构文件中没有可分析的原子。');
      const result = core().compute(atoms);
      cache.set(url, {status: 'done', result});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '二硫键检查失败'});
    }
    renderMain();
  }
  const active = () => (ui.url === currentUrl() ? ui.index : null);

  const heading = () => `<div class="panel-heading"><h3>${icon('molecule')}二硫键</h3><span class="subtle">SG–SG ≤ ${core().SG_CUTOFF} Å</span></div>`;
  const noteHtml = () => '<p class="ib-note">两个半胱氨酸的 SG 距离不超过 2.5 Å 记为二硫键：坐标可靠时，2.5 Å 以内几乎一定成键、3 Å 以外多半没有键（D. A. Case，AMBER 邮件列表 2004；Chimera 把 2.44 Å 以内视为合理键长）。实验结构的文件通常带 SSBOND 记录，预测结构没有，所以这里直接量距离。「χ3」是 CB–SG–SG′–CB′ 二面角，多数二硫键在 ±90° 附近，偏向 0° 或 180° 说明张力较大。「游离」是不与任何半胱氨酸成键的半胱氨酸数。只取第一条模型、标准半胱氨酸（构象位置 A 或空），与非标准残基、配体或对称拷贝之间的键不在范围内。点表中的一行，会在 3D 视图标出这两个半胱氨酸。</p>';
  function rowHtml(bond, index) {
    return `<tr data-ssbond="${index}" tabindex="0" role="button" aria-pressed="${active() === index}" title="点击在 3D 视图标出这两个半胱氨酸"><th scope="row">${escapeHTML(residueLabel(bond.first))} ↔ ${escapeHTML(residueLabel(bond.second))}</th><td>${bond.interChain ? '链间' : '链内'}</td><td>${bond.distance.toFixed(2)} Å</td><td>${bond.dihedral === null ? '—' : `${bond.dihedral.toFixed(0)}°`}</td></tr>`;
  }
  function tableHtml(result) {
    if (!result.total) return '<p class="ib-note" role="status">没有二硫键。</p>';
    const rows = result.bonds.map(rowHtml).join('');
    const extra = result.truncated ? `<p class="ib-note">二硫键超过 ${result.bonds.length} 个（共 ${result.total} 个），只列前 ${result.bonds.length} 个。</p>` : '';
    return `<div class="ss-wrap"><table id="ssbond-list"><thead><tr><th scope="col">半胱氨酸对</th><th scope="col">位置</th><th scope="col">SG–SG</th><th scope="col">χ3</th></tr></thead><tbody>${rows}</tbody></table></div>${extra}`;
  }
  const toolsHtml = () => `<div class="ib-tools"><span id="ssbond-picked" class="subtle" role="status"></span><button type="button" class="text-button" id="ssbond-clear">清除标注</button></div>`;
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel ssbond-card" id="ssbond-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card('<button type="button" class="text-button" id="ssbond-run">检查二硫键</button>');
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在测量半胱氨酸间距…</p><button type="button" class="text-button" id="ssbond-run" disabled>检查中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="ssbond-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="ssbond-run">重试</button>`);
    const {result} = entry;
    const stats = `<div class="ib-stats"><dl><div data-stat="total"><dt>二硫键</dt><dd><b>${result.total}</b></dd></div><div data-stat="cysteines"><dt>半胱氨酸</dt><dd><b>${result.cysteines}</b></dd></div><div data-stat="free"><dt>游离</dt><dd><b>${result.free}</b></dd></div></dl></div>`;
    return card(`${stats}${tableHtml(result)}${result.total ? toolsHtml() : ''}${noteHtml()}`);
  }
  function sync() {
    const label = document.querySelector('#ssbond-picked');
    if (!label) return;
    const index = active(), entry = cache.get(currentUrl());
    const bond = index === null ? null : entry?.result?.bonds[index];
    label.textContent = bond ? `${residueLabel(bond.first)} ↔ ${residueLabel(bond.second)} · ${bond.distance.toFixed(2)} Å` : '';
  }
  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.ssbondMarked = 0;
    if (!viewer || entry?.status !== 'done') return;
    const index = active(), bond = index === null ? null : entry.result.bonds[index];
    if (bond) {
      [bond.first, bond.second].forEach(residue => {
        viewer.setStyle({model: 0, chain: residue.chain, resi: residue.resi}, {...state.baseStyle, stick: {radius: .18, color: COLOR}, sphere: {scale: .22, color: COLOR}});
        state.ssbondMarked += 1;
      });
    }
    viewer.render();
  }
  function setBond(index) {
    if (index !== null) ui.url = currentUrl();
    ui.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
    sync();
  }
  function bind() {
    document.querySelector('#ssbond-run')?.addEventListener('click', run);
    document.querySelector('#ssbond-clear')?.addEventListener('click', () => setBond(null));
    document.querySelectorAll('#ssbond-list tr[data-ssbond]').forEach(row => {
      const toggle = () => setBond(active() === +row.dataset.ssbond ? null : +row.dataset.ssbond);
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } });
    });
  }
  window.SSBond = {render, bind, redraw};
})();
