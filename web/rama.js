/* Backbone-conformation card: phi and psi of every residue with both
   neighbours, classified with MolProbity's Ramachandran criteria, computed on
   request in the browser and cached per structure. A trace of C-alpha atoms
   only shows the C-alpha geometry check alone. One small plot per residue
   type present; clicking a point shows the residue in the 3D viewer.
   The definitions live in rama-core.js, the reference grids in rama-data.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const SIZE = 220, CELLS = 180, MAX_OUTLIERS = 20;
  // Class is a status: red is reserved for outliers and always comes with a
  // shape and a table entry, never color alone.
  const COLORS = {favored: '#adb5bd', allowed: '#f08c00', outlier: '#e03131'};
  const REGIONS = {favored: '#c3e6cd', allowed: '#ffe8cc'};
  const LABELS = {favored: 'favored（偏好区域）', allowed: 'allowed（允许区域）', outlier: 'outlier（离群）'};
  const COLOR = '#e8590c'; // highlight color of the residue in the viewer
  const ORDER = ['general', 'ileval', 'glycine', 'prepro', 'transpro', 'cispro'];
  const ui = {url: null, residue: null}; // highlighted residue
  const CABLAM = {outlier: '离群', disfavored: '不偏好', favored: '偏好'};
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
    ui.url = null; ui.residue = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceSasa.parseAtoms(text, sniffFormat(text));
      const result = window.FoldspaceRama.compute(atoms);
      // A C-alpha-only trace has no phi/psi or omega: the card then shows
      // MolProbity's C-alpha geometry check alone (Prisant et al. 2020).
      result.traceOnly = !result.residues.length;
      cache.set(url, {status: 'done', result});
      window.Cablam?.start(url, atoms, text, sniffFormat(text)); // scores the same atoms once its reference grids are in
    } catch (error) {
      window.Cablam?.reset(url);
      cache.set(url, {status: 'error', message: error?.message || '主链构象计算失败'});
    }
    renderMain();
  }
  const active = () => ui.url === currentUrl() ? ui.residue : null;

  const heading = () => `<div class="panel-heading"><h3>${icon('grid')}主链构象</h3><span class="subtle">${cache.get(currentUrl())?.result?.traceOnly ? 'MolProbity 判据 · Cα 几何（仅有 Cα 原子）' : 'MolProbity 判据 · ϕ / ψ'}</span></div>`;
  const traceNote = '<p class="ib-note">这个结构只有 Cα 原子，无法计算 ϕ / ψ 与肽键 ω，按 MolProbity 为 Cα-only 模型提供的 Cα 几何判据评估：每段 5 个相连残基的两个 Cα 虚拟二面角与虚拟键角对照 Top8000 参考分布，最低 0.5% 为离群（Williams et al. 2018, Protein Sci 27:293）。每条链首尾各两个残基未评分。参考数据来自 Duke 大学 Richardson 实验室（CC BY 4.0）。点击表里的行，会在 3D 视图标出该残基。</p>';
  function noteHtml() {
    if (cache.get(currentUrl())?.result?.traceOnly) return traceNote;
    return '<p class="ib-note">每个残基的主链二面角 ϕ、ψ 与 MolProbity 的 rama8000 参考分布比较（Williams et al. 2018, Protein Sci 27:293），按残基类型分成 favored（包含 98% 的参考残基）、allowed（离群 0.5% 以外）和离群三类，判据与 wwPDB 验证报告一致。只分析前后相邻残基都完整、肽键长度正常的残基，链首尾各少一个；参考数据来自 Duke 大学 Richardson 实验室（CC BY 4.0）。点击图上的点或表里的行，会在 3D 视图标出该残基。</p>';
  }
  function legendHtml() {
    return `<div class="rm-legend">${['favored', 'allowed', 'outlier'].map(name => `<span><i class="rm-swatch rm-${name}"></i>${LABELS[name]}</span>`).join('')}</div>`;
  }
  const x = phi => (phi + 180) / 360 * SIZE, y = psi => (180 - psi) / 360 * SIZE;
  // Background of the reference regions, one image pixel per grid cell.
  function background(type) {
    const image = new ImageData(CELLS, CELLS), rgb = {favored: [195, 230, 205], allowed: [255, 232, 204]};
    for (let row = 0; row < CELLS; row++) for (let column = 0; column < CELLS; column++) {
      const color = rgb[window.FoldspaceRama.regionAt(type, row, column)];
      if (!color) continue;
      const k = ((CELLS - 1 - column) * CELLS + row) * 4; // phi across, psi up
      image.data[k] = color[0]; image.data[k + 1] = color[1]; image.data[k + 2] = color[2]; image.data[k + 3] = 255;
    }
    const canvas = document.createElement('canvas');
    canvas.width = CELLS; canvas.height = CELLS;
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas.toDataURL();
  }
  function plotHtml(result, type, first) {
    const group = result.types[type];
    const points = group.residues.map(index => {
      const residue = result.residues[index], px = x(residue.phi).toFixed(1), py = y(residue.psi).toFixed(1);
      return residue.class === 'outlier'
        ? `<rect data-class="outlier" data-chain="${escapeHTML(residue.chain)}" data-resi="${residue.resi}" x="${(+px - 4).toFixed(1)}" y="${(+py - 4).toFixed(1)}" width="8" height="8"/>`
        : `<circle data-class="${residue.class}" data-chain="${escapeHTML(residue.chain)}" data-resi="${residue.resi}" cx="${px}" cy="${py}" r="${residue.class === 'allowed' ? 4 : 2.6}"/>`;
    }).join('');
    const ticks = [-180, -90, 0, 90, 180].map(v => `<text x="${x(v)}" y="${SIZE + 14}" text-anchor="middle">${v}</text><text x="${-6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('');
    return `<figure class="rm-plot"><svg class="rm-svg" ${first ? 'id="rama-plot"' : ''} data-type="${type}" data-residues="${group.residues.length}" width="${SIZE}" height="${SIZE}" viewBox="-40 0 ${SIZE + 48} ${SIZE + 26}" role="img" aria-label="${LABELS[type]}残基的 ϕ ψ 图，共 ${group.residues.length} 个残基，其中离群 ${group.outlier} 个"><image href="${background(type)}" x="0" y="0" width="${SIZE}" height="${SIZE}" image-rendering="pixelated"/><g class="rm-points" fill="${COLORS.favored}">${points}</g><g class="rm-axes">${ticks}<text x="${SIZE / 2}" y="${SIZE + 19}" text-anchor="middle">ϕ</text><text x="${-30}" y="${SIZE / 2}" text-anchor="middle" transform="rotate(-90 -30 ${SIZE / 2})">ψ</text></g></svg><figcaption>${window.FoldspaceRama.TYPES[type]} · ${group.residues.length} 个残基 · 离群 ${group.outlier}</figcaption></figure>`;
  }
  function plotsHtml(result) {
    const shown = ORDER.filter(type => result.types[type]);
    return `<div class="rm-plots">${shown.map((type, k) => plotHtml(result, type, k === 0)).join('')}</div>${legendHtml()}`;
  }
  // MolProbity's thresholds: cis non-prolines up to 0.05% are normal, up to
  // 0.1% worth a look; any twisted peptide is worth a look.
  const LEVELS = {ok: '✓ 正常', caution: '⚠ 注意', warning: '⚠ 警示'};
  const level = (count, total, good, caution) => (count <= good ? 'ok' : count / Math.max(total, 1) * 100 <= caution ? 'caution' : 'warning');
  function omegaHtml(result) {
    const {omega} = result;
    const share = (count, total) => total ? (count / total * 100).toFixed(2) : '0.00';
    const cisNonPro = level(omega.cisNonPro, omega.nonPro, 0, 0.1), twisted = level(omega.twisted, omega.total, 0, 0.1);
    const rows = [
      ['cispro', '顺式脯氨酸', omega.cisPro, omega.prolines, '常见，约 5% 的脯氨酸', null],
      ['cisnonpro', '顺式非脯氨酸', omega.cisNonPro, omega.nonPro, `正常不超过 0.05%（这里 ${share(omega.cisNonPro, omega.nonPro)}%）`, cisNonPro],
      ['twisted', '扭曲肽键', omega.twisted, omega.total, `偏离顺式和反式 30° 以上，应为 0（这里 ${share(omega.twisted, omega.total)}%）`, twisted]
    ];
    const listed = result.peptides.filter(peptide => peptide.type !== 'trans').slice(0, MAX_OUTLIERS);
    const list = listed.length ? `<tbody>${listed.map(peptide => `<tr data-chain="${escapeHTML(peptide.chain)}" data-resi="${peptide.resi}"><td>${escapeHTML(peptide.chain)} ${peptide.resi} ${escapeHTML(peptide.resn)}</td><td>${peptide.type === 'cis' ? (peptide.resn === 'PRO' ? '顺式脯氨酸' : '顺式非脯氨酸') : '扭曲肽键'}</td><td>${peptide.omega.toFixed(1)}°</td><td>${peptide.resn === 'PRO' && peptide.type === 'cis' ? '常见' : '值得核查'}</td></tr>`).join('')}</tbody>` : '';
    const more = result.peptides.filter(peptide => peptide.type !== 'trans').length > listed.length ? `<p class="ib-note">非反式肽键较多，只列出前 ${MAX_OUTLIERS} 个。</p>` : '';
    return `${more}<div class="rm-outliers" id="rama-omega"><table><caption>肽键 ω（MolProbity 判据：与顺式相差 30° 以内为顺式，150° 以外为反式，其间为扭曲）</caption><thead><tr><th>类别</th><th>数目 / 可测量</th><th>说明</th><th>评估</th></tr></thead><tbody>${rows.map(([kind, label, count, total, note, mark]) => `<tr data-kind="${kind}" data-count="${count}" data-total="${total}"><td>${label}</td><td>${count} / ${total}</td><td>${note}</td><td>${mark ? LEVELS[mark] : ''}</td></tr>`).join('')}</tbody>${list}</table></div>`;
  }
  function outliersHtml(result) {
    const rows = result.residues.filter(residue => residue.class === 'outlier').slice(0, MAX_OUTLIERS);
    if (!rows.length) return '<p class="ib-note" role="status">没有离群的残基。</p>';
    const more = result.outlier > rows.length ? `<p class="ib-note">离群残基共 ${result.outlier} 个，列出前 ${MAX_OUTLIERS} 个。</p>` : '';
    return `${more}<div class="rm-outliers" id="rama-outliers"><table><thead><tr><th>残基</th><th>类型</th><th>ϕ</th><th>ψ</th></tr></thead><tbody>${rows.map(residue => `<tr data-chain="${escapeHTML(residue.chain)}" data-resi="${residue.resi}"><td>${escapeHTML(residue.chain)} ${residue.resi} ${escapeHTML(residue.resn)}</td><td>${window.FoldspaceRama.TYPES[residue.type]}</td><td>${residue.phi.toFixed(1)}°</td><td>${residue.psi.toFixed(1)}°</td></tr>`).join('')}</tbody></table></div>`;
  }
  function toolsHtml() {
    return `<div class="ib-tools"><span id="rama-picked" class="subtle" role="status"></span><button type="button" class="text-button" id="rama-clear">清除标注</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel rama-card" id="rama-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="rama-run">分析主链构象</button>`);
    if (entry.status === 'busy') return card(`<p class="ib-note" role="status">正在分析主链构象…</p><button type="button" class="text-button" id="rama-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="rama-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="rama-run">重试</button>`);
    const {result} = entry, pct = name => Math.round(result[name] / result.residues.length * 1000) / 10;
    const stats = `<div class="ib-stats"><dl>${['favored', 'allowed', 'outlier'].map(name => `<div data-stat="${name}"><dt>${LABELS[name]}</dt><dd><b>${result[name]}</b> ${pct(name)}%</dd></div>`).join('')}</dl></div>`;
    if (result.traceOnly) return card(`${window.Cablam ? window.Cablam.section() : ''}${toolsHtml()}${noteHtml()}`);
    return card(`${stats}${plotsHtml(result)}${outliersHtml(result)}${omegaHtml(result)}${window.Cablam ? window.Cablam.section() : ''}${toolsHtml()}${noteHtml()}`);
  }
  function pickedText() {
    const residue = active();
    if (!residue) return '';
    if (residue.muIn !== undefined) return `残基 ${residue.chain} ${residue.resi} · CaBLAM ${CABLAM[residue.cablam]} · μin ${residue.muIn.toFixed(1)}° · μout ${residue.muOut.toFixed(1)}°${residue.nu === null ? '' : ` · ν ${residue.nu.toFixed(1)}°`} · Cα 几何分值 ${(residue.caScore * 100).toFixed(2)}%${residue.score === null ? '（无羰基氧）' : ''}`;
    return residue.phi === undefined ? `残基 ${residue.chain} ${residue.resi} · 前面的肽键 ω ${residue.omega.toFixed(1)}° · ${residue.type === 'cis' ? '顺式' : '扭曲'}`
      : `残基 ${residue.chain} ${residue.resi} · ϕ ${residue.phi.toFixed(1)}° · ψ ${residue.psi.toFixed(1)}° · ${LABELS[residue.class]}`;
  }
  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.ramaMarked = 0;
    if (!viewer || entry?.status !== 'done') return;
    const residue = active();
    if (residue) {
      viewer.setStyle({model: 0, chain: residue.chain, resi: residue.resi}, {...state.baseStyle, stick: {radius: .18, color: COLOR}, sphere: {scale: .22, color: COLOR}});
      state.ramaMarked = 1;
    }
    viewer.render();
  }
  function setResidue(residue) {
    if (residue) { ui.url = currentUrl(); ui.residue = residue; } else { ui.url = null; ui.residue = null; }
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
    const label = document.querySelector('#rama-picked');
    if (label) label.textContent = pickedText();
  }
  // Shows a residue or peptide in the viewer (other cards call this); a
  // second call for the same residue clears it.
  const same = (a, b) => Boolean(a && b) && a.chain === b.chain && a.resi === b.resi;
  function pick(item) {
    setResidue(item && same(ui.residue, item) ? null : item);
  }
  // A residue of a plot point, or failing that the residue after a listed peptide bond.
  const byResi = (result, chain, resi) => [result.residues, result.peptides].flat().find(item => item.chain === chain && item.resi === resi) || null;
  function bind() {
    document.querySelector('#rama-run')?.addEventListener('click', run);
    document.querySelector('#rama-clear')?.addEventListener('click', () => setResidue(null));
    const entry = () => cache.get(currentUrl());
    document.querySelectorAll('.rm-svg').forEach(svg => svg.addEventListener('click', event => {
      const mark = event.target.closest('[data-resi]');
      if (!mark || entry()?.status !== 'done') return;
      const residue = byResi(entry().result, mark.dataset.chain, +mark.dataset.resi);
      pick(residue);
    }));
    document.querySelectorAll('#rama-omega tbody tr[data-resi], #rama-outliers tr[data-resi]').forEach(row => row.addEventListener('click', () => {
      if (entry()?.status !== 'done') return;
      setResidue(byResi(entry().result, row.dataset.chain, +row.dataset.resi));
    }));
    window.Cablam?.bind();
  }
  window.Rama = {render, bind, redraw, pick};
})();
