/* CaBLAM section of the backbone-conformation card (web/rama.js): the C-alpha
   trace and carbonyl orientation of every residue scored against MolProbity's
   reference contours, plus its C-alpha geometry (the two virtual dihedrals and
   the virtual angle) on four more grids, and the probable secondary structure
   from three more contours. The nine reference grids (about 3.1 MB gzip) are
   fetched and unpacked on first use only. The definitions live in
   cablam-core.js. */
(function () {
  'use strict';
  const KINDS = ['general', 'gly', 'transpro', 'cispro'];
  const MAX_ROWS = 20;
  const CLASSES = {outlier: '离群', disfavored: '不偏好', favored: '偏好'};
  const TYPES = {general: '一般残基', gly: '甘氨酸', transpro: '反式脯氨酸', cispro: '顺式脯氨酸'};
  // Outliers are a status: the word always travels with the row, never color alone.
  const LEVELS = {ok: '✓ 正常', caution: '⚠ 注意', warning: '⚠ 警示'};
  const CA_LEVELS = {ok: '✓ 正常', caution: '⚠ 注意', warning: '⚠ 警告'};
  let pending = null; // shared request for the reference grids
  const entries = new Map(); // structure URL -> {state, result, message}
  const entry = () => entries.get(state.job ? viewerModelInfo().url : null);

  async function unpack(file) {
    let response;
    try { response = await fetch(appUrl(`cablam-${file}.bin.gz`)); } catch { throw new Error('CaBLAM 参考数据读取失败'); }
    if (!response.ok) throw new Error('CaBLAM 参考数据读取失败');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const core = window.FoldspaceCablam;
    return core.tableFromBytes(new Uint8Array(await new Response(stream).arrayBuffer()), file.endsWith('-ca') ? core.CA_BOUNDS : core.BACKBONE_BOUNDS);
  }
  async function unpackMotif() {
    let response;
    try { response = await fetch(appUrl('cablam-motif.bin.gz')); } catch { throw new Error('CaBLAM 参考数据读取失败'); }
    if (!response.ok) throw new Error('CaBLAM 参考数据读取失败');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return window.FoldspaceCablam.motifTables(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  function tables() {
    if (!pending) {
      pending = (async () => {
        if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 CaBLAM 参考数据');
        const [cablam, ca, motif] = await Promise.all([...['', '-ca'].map(suffix => Promise.all(KINDS.map(kind => unpack(kind + suffix)))), unpackMotif()]);
        const byKind = grids => Object.fromEntries(KINDS.map((kind, i) => [kind, grids[i]]));
        return {cablam: byKind(cablam), ca: byKind(ca), motif};
      })().catch(error => { pending = null; throw error; });
    }
    return pending;
  }
  // One DSSP letter per backbone residue of the structure (helix-core.js), for
  // the comparison with the secondary structure probable from C-alpha geometry.
  function dsspLetters(text, format) {
    const helix = window.FoldspaceHelix, letters = new Map();
    if (!helix || !text) return letters;
    try { helix.compute(helix.parseBackbone(text, format)).forEach(chain => chain.table.forEach(([id, resi, , letter]) => letters.set(`${id}:${resi}`, letter))); } catch { return letters; }
    return letters;
  }
  async function start(url, atoms, text, format) {
    entries.set(url, {state: 'loading'});
    renderMain();
    try {
      const grids = await tables();
      entries.set(url, {state: 'done', result: window.FoldspaceCablam.compute(atoms, grids.cablam, grids.ca, grids.motif), letters: dsspLetters(text, format)});
    } catch (error) {
      entries.set(url, {state: 'error', message: error?.message || 'CaBLAM 计算失败'});
    }
    renderMain();
  }
  const reset = url => entries.delete(url);
  // MolProbity's summary standard for low-resolution models.
  const levelOf = result => (result.outlier / Math.max(result.total, 1) <= 0.01 ? 'ok' : result.outlier / Math.max(result.total, 1) <= 0.05 ? 'caution' : 'warning');
  // MolProbity's summary standard for C-alpha geometry.
  const caLevelOf = result => (result.caOutlier / Math.max(result.caTotal, 1) <= 0.005 ? 'ok' : result.caOutlier / Math.max(result.caTotal, 1) <= 0.01 ? 'caution' : 'warning');
  const pct = (count, total) => (total ? count / total * 100 : 0).toFixed(1);

  function listHtml(result) {
    const worst = residue => Math.min(residue.score ?? 1, residue.caScore);
    const flagged = result.residues.filter(residue => residue.class === 'outlier' || residue.class === 'disfavored' || residue.caClass === 'outlier').sort((a, b) => worst(a) - worst(b)).slice(0, MAX_ROWS);
    if (!flagged.length) return '<p class="ib-note" role="status">没有离群或不偏好的残基，也没有 Cα 几何离群。</p>';
    const cell = value => (value === null ? '—' : value.toFixed(1) + '°');
    const rows = flagged.map(residue => {
      const caOutlier = residue.caClass === 'outlier';
      const label = caOutlier && residue.class === 'favored' ? 'Cα 几何离群' : CLASSES[residue.class];
      const score = residue.score === null ? '—' : (residue.score * 100).toFixed(2) + '%';
      return `<tr data-chain="${escapeHTML(residue.chain)}" data-resi="${residue.resi}" data-class="${caOutlier && residue.class === 'favored' ? 'ca-outlier' : residue.class}"><td>${escapeHTML(residue.chain)} ${residue.resi} ${escapeHTML(residue.resn)}</td><td>${label}</td><td>${cell(residue.muIn)}</td><td>${cell(residue.muOut)}</td><td>${cell(residue.nu)}</td><td>${residue.caAngle.toFixed(1)}°</td><td>${score}</td><td>${(residue.caScore * 100).toFixed(2)}%</td></tr>`;
    }).join('');
    const caOnly = result.residues.filter(residue => residue.caClass === 'outlier' && residue.class === 'favored').length;
    const flaggedCount = result.outlier + result.disfavored + caOnly;
    const more = flaggedCount > flagged.length ? `<p class="ib-note">离群、不偏好与 Cα 几何离群残基共 ${flaggedCount} 个，列出分值最低的 ${flagged.length} 个。</p>` : '';
    const caption = '残基 · μin / μout / ν 为 Cα 虚拟二面角与羰基二面角 · θ 为 Cα 虚拟键角 · 分值为参考分布中的密度：CaBLAM 低于 1% 为离群、低于 5% 为不偏好，Cα 几何低于 0.5% 为离群';
    const types = Object.entries(TYPES).filter(([kind]) => result.residues.some(residue => residue.category === kind)).map(([kind, label]) => `${label} ${result.residues.filter(residue => residue.category === kind).length}`).join(' · ');
    return `${more}<div class="rm-outliers" id="rama-cablam-list"><table><caption>${caption}</caption><thead><tr><th>残基</th><th>类别</th><th>μin</th><th>μout</th><th>ν</th><th>θ</th><th>分值</th><th>Cα 分值</th></tr></thead><tbody>${rows}</tbody></table><p class="ib-note">类型：${types}</p></div>`;
  }
  const MOTIF_LABELS = {alpha: 'α 螺旋', threeten: '3₁₀ 螺旋', beta: 'β 折叠'}, MAX_RANGES = 6;
  // DSSP class of a letter: helix (H, G, I), strand (E) or none.
  const DSSP_CLASS = letter => (['H', 'G', 'I'].includes(letter) ? 'alpha' : letter === 'E' ? 'beta' : letter === 'T' ? 'threeten' : null);
  const range = segment => (segment.start === segment.end ? `${segment.start}` : `${segment.start}–${segment.end}`);
  function motifHtml(result, letters) {
    if (!result.residues[0]?.contour) return '';
    const hasDssp = letters.size > 0 && result.residues.some(residue => residue.score !== null), types = Object.keys(MOTIF_LABELS);
    const rows = types.map(type => {
      const segments = result.segments.filter(segment => segment.type === type), withMotif = result.residues.filter(residue => residue.motif === type);
      const ranges = segments.slice(0, MAX_RANGES).map(range).join(' · ') || '—';
      const more = segments.length > MAX_RANGES ? ` · 另外 ${segments.length - MAX_RANGES} 段` : '';
      const agrees = withMotif.filter(residue => DSSP_CLASS(letters.get(`${residue.chain}:${residue.resi}`)) === type).length;
      const missed = result.residues.filter(residue => !residue.motif && DSSP_CLASS(letters.get(`${residue.chain}:${residue.resi}`)) === type).length;
      return `<tr data-type="${type}"><td>${MOTIF_LABELS[type]}</td><td>${withMotif.length}</td><td>${segments.length}</td><td>${ranges}${more}</td>${hasDssp ? `<td>${agrees} / ${withMotif.length}</td><td>${missed}</td>` : ''}</tr>`;
    }).join('');
    return `<div id="rama-motif"><table><caption>Cα 几何推测的二级结构（Williams et al. 2018：μin / μout 落在二级结构轮廓内，且前后相邻残基也落在同一轮廓内才计入；α 与 3₁₀ 螺旋轮廓下限 0.1%，β 折叠 0.01%）${hasDssp ? '。与 DSSP（氢键判据，二级结构卡片）对照：末端残基与链首尾不满足相邻条件，不计入推测' : ''}</caption><thead><tr><th>类型</th><th>残基</th><th>片段</th><th>范围（残基编号）</th>${hasDssp ? '<th>与 DSSP 一致</th><th>DSSP 有而未识别</th>' : ''}</tr></thead><tbody>${rows}</tbody></table><p class="ib-note">这种推测不依赖氢键，适合 2.5–4 Å 的低分辨率与冷冻电镜模型；β 折叠轮廓也容纳伸展的环区，片段只有一两个残基时不宜当作折叠链。</p></div>`;
  }
  function section() {
    const current = entry();
    if (!current) return '';
    const block = body => `<div id="rama-cablam" ${current.state === 'done' ? `data-level="${levelOf(current.result)}"` : ''} data-status="${current.state}"><h4>${current.state === 'done' && !current.result.total ? 'Cα 几何 · Cα 虚拟二面角与键角' : 'CaBLAM · Cα 骨架与羰基取向'}</h4>${body}</div>`;
    if (current.state === 'loading') return block('<p class="ib-note" role="status">正在载入 CaBLAM 参考数据…</p>');
    if (current.state === 'error') return block(`<p class="ib-note" role="status">${escapeHTML(current.message)}</p>`);
    const {result} = current;
    const motif = motifHtml(result, current.letters || new Map());
    if (!result.caTotal) return block('<p class="ib-note" role="status">可评分残基不足：CaBLAM 需要连续 5 个残基的 Cα，羰基分值还需要中间两个残基的羰基氧。</p>');
    const level = caLevelOf(result), ok = result.caTotal - result.caOutlier;
    const caBlock = `<div id="rama-ca" data-level="${level}"><div class="ib-stats"><dl><div data-stat="ca-outlier"><dt>Cα 几何离群</dt><dd><b>${result.caOutlier}</b> ${pct(result.caOutlier, result.caTotal)}%</dd></div><div data-stat="ca-ok"><dt>Cα 几何正常</dt><dd><b>${ok}</b> ${pct(ok, result.caTotal)}%</dd></div></dl><p class="ib-note" role="status">${CA_LEVELS[level]} · 离群比例不超过 0.5% 正常，0.5%–1% 注意，更高警告（MolProbity 汇总标准）。没有羰基氧的残基只有 Cα 几何分值。</p></div></div>`;
    if (!result.total) return block(`${caBlock}${motif}${listHtml(result)}`);
    const stats = `<div class="ib-stats"><dl>${['outlier', 'disfavored', 'favored'].map(name => `<div data-stat="${name}"><dt>CaBLAM ${CLASSES[name]}</dt><dd><b>${result[name]}</b> ${pct(result[name], result.total)}%</dd></div>`).join('')}</dl><p class="ib-note">离群比例按 MolProbity 汇总标准评估：不超过 1% 正常，1%–5% 注意，更高警示。CaBLAM 面向 2.5–4 Å 的低分辨率与冷冻电镜模型，在高分辨率结构中环区会出现假阳性，约 5% 的残基本就属于不偏好。参考数据来自 Duke 大学 Richardson 实验室的 Top8000（CC BY 4.0）。</p></div>`;
    return block(`${caBlock}${stats}<p class="ib-note" role="status">${LEVELS[levelOf(result)]}（离群 ${pct(result.outlier, result.total)}%，${result.unscored} 个残基因链首尾或断链未评分）</p>${motif}${listHtml(result)}`);
  }
  function bind() {
    const current = entry();
    if (current?.state !== 'done') return;
    // A second click on the same residue clears it (window.Rama.pick).
    document.querySelectorAll('#rama-cablam-list tbody tr[data-resi]').forEach(row => {
      const residue = current.result.residues.find(item => item.chain === row.dataset.chain && item.resi === +row.dataset.resi);
      if (residue) row.addEventListener('click', () => window.Rama?.pick(residue));
    });
  }
  window.Cablam = {start, reset, section, bind, tables};
})();
