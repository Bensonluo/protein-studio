/* Secondary-structure card: helix segments and strands found from backbone hydrogen bonds on request
   in the browser from the structure file, cached per structure, listed with
   type, chain, range, length and, for strands, the partner strands, drawn in the 3D viewer on click. The rules
   live in helix-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  // Type colors follow the PyMOL util.cbss convention: helix red, sheet yellow-amber.
  const COLORS = {alpha: '#e03131', '3-10': '#7048e8', pi: '#0b7285', strand: '#f08c00'};
  const MAX_ROWS = 200;
  const active = {url: null, index: null}; // highlighted row
  const painted = new Set(); // structure URLs colored by segment type
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const sniffFormat = text => (/(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb');

  async function fetchText(url) {
    let response;
    try { response = await fetch(appUrl(url)); } catch { throw new Error('结构文件读取失败'); }
    if (!response.ok) throw new Error('结构文件读取失败');
    return response.text();
  }
  // One flat list for the whole structure, in chain order.
  const MAX_EXPORT = 50000; // residues in the per-residue export
  // `file` marks a segment that overlaps a HELIX (helices) or SHEET (strands)
  // record of the same chain in the structure file.
  function summarize(chains, annotations) {
    const rows = chains.flatMap(chain => chain.rows);
    const kind = row => (row.type === 'strand' ? 'strand' : 'helix');
    const overlaps = (row, note) => kind(row) === note.type && row.chain === note.chain && note.from <= row.to && row.from <= note.to;
    if (annotations) rows.forEach(row => { row.file = annotations.some(note => overlaps(row, note)); });
    const matched = (annotations || []).filter(note => rows.some(row => row.file && overlaps(row, note))).length;
    return {rows: rows.slice(0, MAX_ROWS), total: rows.length, truncated: rows.length > MAX_ROWS, annotations, matched,
      residues: chains.reduce((sum, chain) => sum + chain.residues, 0)};
  }
  function eligible(job) {
    return job?.status === 'completed' && Boolean(job.result?.structureUrl);
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    active.url = null; active.index = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const backbone = window.FoldspaceHelix.parseBackbone(text, sniffFormat(text));
      if (!backbone.length) throw new Error('结构文件中没有可分析的蛋白质主链（需要标准氨基酸的 N、CA、C 原子）。');
      const chains = window.FoldspaceHelix.compute(backbone);
      cache.set(url, {status: 'done', result: summarize(chains, window.FoldspaceHelix.parseAnnotations(text)), table: chains.flatMap(chain => chain.table).slice(0, MAX_EXPORT)});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '二级结构识别失败'});
    }
    renderMain();
  }

  const heading = () => `<div class="panel-heading"><h3>${icon('target')}二级结构</h3><span class="subtle">主链氢键 · DSSP 规则</span></div>`;
  function noteHtml(result) {
    const extra = result.truncated ? `片段超过 ${MAX_ROWS} 个（共 ${result.total} 个），只列出前 ${MAX_ROWS} 个。` : '';
    return `<p class="ib-note">按 Kabsch & Sander 的 DSSP 规则，从主链 C=O···H-N 氢键（静电能 ≤ −0.5 kcal/mol，酰胺氢为虚拟放置）识别。氢键只在其为供体最优的两个受体之一时计入（DSSP 4 口径）。i−1 和 i 都有 i→i+4 氢键时 i..i+3 为 α-螺旋；3₁₀-螺旋与 π-螺旋按同一窗口规则补在空位上，π-螺旋优先于 α-螺旋。β-折叠来自桥连：残基本身或相邻残基与另一段主链形成平行或反平行桥并连成梯，取其中非螺旋、至少 3 个残基的连续片段；链间桥连同样计入。转角在这里不标注，「导出每残基二级结构」给出每个主链残基的字母（H、G、I、E，其余为 -，最多 5 万个残基），片段两端的判断对坐标和氢键阈值敏感，端点可能与 DSSP 或文件自带的注释相差数个残基，孤立的单个桥连不构成折叠。“按类型着色”把列出的片段按类型着色（α-螺旋红、3₁₀-螺旋紫、π-螺旋青、β-折叠琥珀），表面对象下不可用，不在片段里的残基保持原有配色。脯氨酸没有酰胺氢，只作受体。${extra}${compareText(result)}</p>`;
  }
  const partnerText = row => (row.partners || []).length
    ? row.partners.map(partner => `${partner.chain} ${partner.from}–${partner.to} ${partner.parallel ? '平行' : '反平行'}`).join(' · ') : (row.type === 'strand' ? '孤立' : '—');
  function rowHtml(row, index) {
    const isActive = active.url === currentUrl() && active.index === index;
    return `<tr data-helix="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这个片段"><th scope="row"><i class="hx-type" style="background:${COLORS[row.type]}"></i>${escapeHTML(row.label)}</th><td>${escapeHTML(row.chain)}</td><td>${escapeHTML(String(row.from))}–${escapeHTML(String(row.to))}</td><td><b>${row.length}</b></td><td>${escapeHTML(partnerText(row))}</td><td>${row.file ? (row.type === 'strand' ? 'SHEET' : 'HELIX') : '无'}</td></tr>`;
  }
  const counts = list => ['helix', 'strand'].map(kind => `${list.filter(note => note.type === kind).length} 条 ${kind === 'helix' ? 'HELIX' : 'SHEET'}`).join('、');
  // Comparison with the HELIX and SHEET records of the file (wwPDB format).
  function compareText(result) {
    if (!result.annotations.length) return ' 文件没有 HELIX 或 SHEET 记录，无法对照。';
    return ` 「文件注释」列出与识别片段重叠（同一链）的记录：文件自带 ${counts(result.annotations)} 记录，其中 ${result.matched} 条有重叠的识别片段。`;
  }
  function tableHtml(result) {
    if (!result.rows.length) return '<p class="ib-note" role="status">没有检测到二级结构片段：所有链的主链氢键都不构成连续 3 个残基以上的螺旋或折叠片段。</p>';
    return `<div class="ib-wrap"><table id="helix-matrix" aria-label="螺旋片段"><thead><tr><th scope="col">类型</th><th scope="col">链</th><th scope="col">残基范围</th><th scope="col">残基数</th><th scope="col">配对链段</th><th scope="col">文件注释</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}</tbody></table></div>`;
  }
  function toolsHtml() {
    const url = currentUrl(), on = painted.has(url);
    return `<div class="ib-tools"><button type="button" class="text-button" id="helix-paint" aria-pressed="${on}">${on ? '恢复原着色' : '按类型着色'}</button><button type="button" class="text-button" id="helix-clear">清除高亮</button><button type="button" class="text-button" id="helix-export">导出每残基二级结构</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel helix-card" id="helix-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="helix-run">识别二级结构</button>`);
    if (entry.status === 'busy') return card(`<p class="ib-note" role="status">正在计算主链氢键…</p><button type="button" class="text-button" id="helix-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="helix-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="helix-run">重试</button>`);
    const {result} = entry;
    const count = type => result.rows.filter(row => row.type === type).reduce((sum, row) => sum + row.length, 0);
    const stats = result.rows.length ? `<div class="ib-stats"><dl><div data-stat="alpha"><dt>α-螺旋残基</dt><dd><b>${count('alpha')}</b></dd></div><div data-stat="310"><dt>3₁₀-螺旋残基</dt><dd><b>${count('3-10')}</b></dd></div><div data-stat="pi"><dt>π-螺旋残基</dt><dd><b>${count('pi')}</b></dd></div><div data-stat="strand"><dt>β-折叠残基</dt><dd><b>${count('strand')}</b></dd></div><div data-stat="total"><dt>蛋白质残基</dt><dd><b>${result.residues}</b></dd></div></dl></div>` : '';
    return card(`${stats}${tableHtml(result)}${toolsHtml()}${noteHtml(result)}`);
  }

  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  // A highlight adds sticks over the base representation of the residues.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    const row = entry?.status === 'done' ? entry.result.rows[active.index] : null;
    state.helixLines = 0; state.helixPainted = 0;
    const url = currentUrl(), entry0 = cache.get(url), done = entry0?.status === 'done';
    // Type coloring (PyMOL util.cbss): every listed segment takes its type color in
    // the cartoon or stick representation; loops keep the base color scheme.
    if (viewer && done && painted.has(url) && state.style !== 'surface') {
      for (const item of entry0.result.rows) {
        const color = COLORS[item.type];
        const style = state.style === 'stick' ? {stick: {radius: .13, color}, sphere: {scale: .22, color}} : {cartoon: {thickness: .5, style: 'rectangle', color}};
        viewer.addStyle({model:0, chain:item.chain, resi:item.residues}, style);
        state.helixPainted += item.residues.length;
      }
    }
    if (!viewer || !row || active.url !== url || active.index === null) { if (state.helixPainted) viewer.render(); return; }
    const color = COLORS[row.type], base = state.baseStyle || {};
    // Under type coloring the kept cartoon keeps the segment's type color.
    const kept = painted.has(url) && base.cartoon ? {...base, cartoon: {...base.cartoon, color}} : base;
    row.residues.forEach(resi => viewer.setStyle({model:0, chain:row.chain, resi}, {...kept, stick:{radius:.2, color}}));
    state.helixLines = row.residues.length;
    viewer.render();
  }
  function setActive(index) {
    active.url = currentUrl(); active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#helix-matrix tbody tr[data-helix]').forEach(tr => {
      if (+tr.dataset.helix === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.result.rows[index]) return;
    setActive(active.index === index ? null : index);
    syncRows();
  }
  function bind() {
    document.querySelector('#helix-run')?.addEventListener('click', run);
    document.querySelector('#helix-paint')?.addEventListener('click', () => {
      const url = currentUrl();
      if (painted.has(url)) painted.delete(url); else painted.add(url);
      if (state.viewer) applyViewerStyle(); else renderMain();
      document.querySelector('#helix-paint')?.setAttribute('aria-pressed', String(painted.has(url)));
      document.querySelector('#helix-paint').textContent = painted.has(url) ? '恢复原着色' : '按类型着色';
    });
    document.querySelector('#helix-clear')?.addEventListener('click', () => { setActive(null); syncRows(); });
    document.querySelector('#helix-export')?.addEventListener('click', () => {
      const entry = cache.get(currentUrl());
      if (entry?.status !== 'done') return;
      const rows = [['chain', 'resi', 'resn', 'ss'], ...entry.table];
      downloadBlob(new Blob(['\ufeff' + rows.map(row => row.join(',')).join('\r\n') + '\r\n'], {type: 'text/csv;charset=utf-8'}),
        `${(state.job?.name || 'protein').replace(/[^\w.-]+/g, '-')}-secondary-structure.csv`);
    });
    document.querySelectorAll('#helix-matrix tbody tr[data-helix]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.helix));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.helix);
      });
    });
  }
  window.Helix = {render, bind, redraw};
})();
