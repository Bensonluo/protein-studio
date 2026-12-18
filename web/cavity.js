/* Enclosed-cavity card: internal cavities computed on request in the browser
   from the structure file, cached per structure. Clicking a cavity marks its
   lining residues in the 3D viewer. The definition lives in cavity-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const MAX_ROWS = 12, MAX_RESIDUES = 16; // cavities listed; lining residues named before "+ n"
  const COLOR = '#e8590c'; // highlight color, distinct from the structure's colors
  const ui = {url: null, index: null}; // highlighted cavity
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
    ui.url = null; ui.index = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceSasa.parseAtoms(text, sniffFormat(text));
      if (!atoms.length) throw new Error('结构文件中没有可分析的原子。');
      cache.set(url, {status: 'done', result: window.FoldspaceCavity.compute(atoms, window.FoldspaceSasa.HYDROPHOBIC)});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '空腔计算失败'});
    }
    renderMain();
  }
  const active = () => (ui.url === currentUrl() ? ui.index : null);

  const heading = () => `<div class="panel-heading"><h3>${icon('molecule')}封闭空腔</h3><span class="subtle">探针 1.4 Å · 网格 1 Å</span></div>`;
  const noteHtml = () => '<p class="ib-note">只报告与主体溶剂完全隔绝的内部空腔，不含表面的凹槽和裂隙。做法与 ChimeraX <code>measure volume</code>、CASTp 的封闭区域一致：把结构放在 1 Å 的网格上，探针中心（半径 1.4 Å）能与任何重原子（Bondi 范德华半径）重叠的格点算作实体，从网格边界灌入溶剂，灌不到的空格点就是空腔，相邻格点连成一个个腔。这里的体积是探针中心可达的体积，比文献中按范德华表面围成的空洞体积小（T4 溶菌酶 L99A 空腔文献值约 150 Å³，此处约 20 Å³）。「可容探针」是空腔最宽处能放下的最大探针半径，不小于 1.4 Å 才容得下一个水分子；「疏水」是内衬残基中疏水残基的占比。忽略氢原子，只取第一条模型；点表中的一行，会在 3D 视图标出该空腔的内衬残基。网格法对坐标和小缝隙敏感，贴着表面的空腔可能经窄缝与溶剂相通而不计入。</p>';
  function rowHtml(cavity, index) {
    const named = cavity.residues.slice(0, MAX_RESIDUES).map(residue => `${residue.resn} ${residue.resi}`).join(' ');
    const extra = cavity.residues.length > MAX_RESIDUES ? ` +${cavity.residues.length - MAX_RESIDUES}` : '';
    return `<tr data-cavity="${index}" tabindex="0" role="button" aria-pressed="${active() === index}" title="点击在 3D 视图标出这个空腔的内衬残基"><td>${index + 1}</td><td>${cavity.volume} Å³</td><td>${cavity.probeRadius.toFixed(1)} Å</td><td>疏水 ${cavity.hydrophobicCount}/${cavity.residues.length}</td><td>${named}${extra}</td></tr>`;
  }
  function listHtml(result) {
    if (!result.total) return '<p class="ib-note" role="status">没有封闭空腔。</p>';
    const shown = result.cavities.slice(0, MAX_ROWS), extra = result.total > MAX_ROWS ? `<p class="ib-note">空腔超过 ${MAX_ROWS} 个（共 ${result.total} 个），只列前 ${MAX_ROWS} 个。</p>` : '';
    return `<div class="cav-wrap"><table id="cavity-list"><thead><tr><th>空腔</th><th>体积</th><th>可容探针</th><th>内衬</th><th>内衬残基</th></tr></thead><tbody>${shown.map(rowHtml).join('')}</tbody></table></div>${extra}`;
  }
  const toolsHtml = () => `<div class="ib-tools"><span id="cavity-picked" class="subtle" role="status"></span><button type="button" class="text-button" id="cavity-clear">清除标注</button></div>`;
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel cavity-card" id="cavity-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card('<button type="button" class="text-button" id="cavity-run">计算封闭空腔</button>');
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在计算封闭空腔…</p><button type="button" class="text-button" id="cavity-run" disabled>计算中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="cavity-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="cavity-run">重试</button>`);
    const {result} = entry, largest = result.cavities[0] || {volume: 0, probeRadius: 0};
    const stats = `<div class="ib-stats"><dl><div data-stat="total"><dt>空腔数</dt><dd><b>${result.total}</b></dd></div><div data-stat="volume"><dt>总体积</dt><dd><b>${result.volume}</b> Å³</dd></div><div data-stat="largest"><dt>最大体积</dt><dd><b>${largest.volume}</b> Å³</dd></div><div data-stat="probe"><dt>最大可容探针</dt><dd><b>${largest.probeRadius.toFixed(1)}</b> Å</dd></div></dl></div>`;
    return card(`${stats}${listHtml(result)}${result.total ? toolsHtml() : ''}${noteHtml()}`);
  }
  function pickedText() {
    const index = active();
    if (index === null) return '';
    const cavity = cache.get(currentUrl()).result.cavities[index];
    return `空腔 ${index + 1} · ${cavity.volume} Å³ · ${cavity.residues.length} 个内衬残基`;
  }
  function sync() {
    const label = document.querySelector('#cavity-picked');
    if (label) label.textContent = pickedText();
  }
  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.cavityMarked = 0;
    if (!viewer || entry?.status !== 'done') return;
    const index = active();
    if (index !== null) {
      entry.result.cavities[index].residues.forEach(residue => {
        viewer.setStyle({model: 0, chain: residue.chain, resi: residue.resi}, {...state.baseStyle, stick: {radius: .18, color: COLOR}, sphere: {scale: .22, color: COLOR}});
        state.cavityMarked += 1;
      });
    }
    viewer.render();
  }
  function setCavity(index) {
    if (index !== null) ui.url = currentUrl();
    ui.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
    sync();
  }
  function bind() {
    document.querySelector('#cavity-run')?.addEventListener('click', run);
    document.querySelector('#cavity-clear')?.addEventListener('click', () => setCavity(null));
    document.querySelectorAll('#cavity-list tr[data-cavity]').forEach(row => {
      const toggle = () => setCavity(active() === +row.dataset.cavity ? null : +row.dataset.cavity);
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } });
    });
  }
  window.Cavity = {render, bind, redraw};
})();
