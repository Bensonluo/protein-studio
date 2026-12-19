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
  const active = {url: null, index: null, pair: null, stack: null, helix: null, triplet: null}; // current highlight: a chain pair (index), a base pair (pair), a base stack (stack), a stem or helix (helix) or a base triplet (triplet)
  const amino = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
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
  function analyse(atoms, text) {
    const api = window.FoldspaceInterfaceBonds, nucleicAtomsAll = api.parseHeavyAtoms(text, sniffFormat(text), api.NUCLEOTIDES);
    let bonds; // amino acids only, as before; a structure of nucleotides alone has none to list
    try { bonds = api.compute(atoms); } catch (error) { if (!nucleicAtomsAll.length) throw error; bonds = {rows: [], salt: 0, polar: 0, precise: 0, relaxed: 0, poor: 0, unknown: 0, truncated: 0, chains: []}; }
    bonds.nucleic = api.computeNucleic(nucleicAtomsAll); // the same file read with the nucleotides
    const nucleicAtoms = api.parseHeavyAtoms(text, sniffFormat(text), api.NUCLEOTIDES).filter(atom => !amino.has(atom.resn)); // nucleotides join the area, as in ChimeraX interfaces
    const basePairs = window.FoldspaceBasePairs?.compute(nucleicAtoms) || null; // base pairs between the nucleotides, after DSSR
    const area = window.FoldspaceInterfaceArea.compute(atoms.concat(nucleicAtoms), {nucleic:true}), clash = window.FoldspaceClash.compute(atoms.concat(nucleicAtoms), {nucleic:true}); // nucleotides join the clash search, as in ChimeraX
    const {chainSasa} = area;
    bonds.aromatic = window.FoldspaceLigand?.proteinAromatic(atoms) || {rows: []}; // pi stacking and cation-pi between chains, for the detail card's list
    bonds.disulfide = api.disulfides(atoms); // and the disulfide bonds between chains
    bonds.contacts = api.nonBondedPairs(atoms); // and the non-bonded contacts, counted per residue pair
    bonds.pairs = basePairs ? window.FoldspaceBasePairs.hydrogenBonds(basePairs.rows) : []; // the detail card lists them bond by bond
    const stacks = basePairs ? window.FoldspaceBasePairs.computeStacks(nucleicAtoms, basePairs.rows) : null; // stacked nucleotides, after 3DNA and DSSR
    const helices = stacks ? window.FoldspaceBasePairs.computeHelices(nucleicAtoms, basePairs.rows, stacks.near) : null; // stems and helices of stacked base pairs, after DSSR
    const triplets = basePairs ? window.FoldspaceBasePairs.computeTriplets(nucleicAtoms, basePairs.rows) : null; // base triplets, after DSSR
    // Size is a side result: a structure too large for it still gets the interface summary.
    let shape = null;
    try { shape = window.FoldspaceChainShape?.compute(atoms) || null; } catch { shape = null; }
    let fit = null;
    try { fit = window.FoldspaceChainFit?.compute(atoms) || null; } catch { fit = null; }
    const overview = window.FoldspaceInterfaceOverview;
    const summary = {...overview.summarize({area, bonds, clash, chainSasa, basePairs: basePairs?.rows}), nucleic: overview.nucleicByPair(bonds.nucleic), basePairs: basePairs?.byPair || [], basePairList: basePairs?.rows || [], stacks: stacks?.byPair || [], stackList: stacks?.rows || [], helices: helices?.rows || [], triplets: triplets?.rows || [], structure: basePairs ? window.FoldspaceBasePairs.dotBracket(nucleicAtoms, basePairs.rows) : null};
    return {bonds, area, clash, shape, fit, summary};
  }
  async function run() {
    const url = currentUrl();
    if (!url) return;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      await new Promise(resolve => setTimeout(resolve, 0)); // let the "computing" state paint before the synchronous geometry
      const outcome = analyse(window.FoldspaceInterfaceBonds.parseHeavyAtoms(text, sniffFormat(text)), text);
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
    return `<p class="ib-note">按链对汇总：界面面积（½ (SASA₁ + SASA₂ − SASA₁₂)，与 ChimeraX interfaces 相同的算法）、界面残基数（埋藏 ≥ ${summary?.residueCutoff ?? 15} Å²）、盐桥、极性接触和跨链空间冲突。ChimeraX interfaces 把埋藏面积 ≥ 300 Å² 的链对计为界面，图中虚线表示面积不到最大界面一半的链对。面积和界面残基数统计标准氨基酸和核酸链上的核苷酸的重原子，盐桥、极性接触和冲突都包括核酸链上的核苷酸；蛋白质–核酸接触另列一张表。点击表中的一行，在 3D 视图中高亮这一对链的界面残基。${extra}</p>`;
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
    if (!summary.edges.length) return `<p class="ib-note">${summary.nodes.length > 1 ? '没有链对的界面面积达到 1 Å²：这些链之间没有接触面。' : '只有一条链，没有链间界面。'}</p>`;
    return `<div class="ib-tools"><button type="button" class="text-button" id="interface-overview-clear">清除高亮</button><span class="ib-caption">按界面面积从大到小排列</span></div><div class="ib-wrap"><table id="interface-overview-matrix" aria-label="链对界面汇总"><thead><tr><th scope="col">链对</th><th scope="col">界面面积</th><th scope="col">界面残基</th><th scope="col">盐桥</th><th scope="col">极性接触</th><th scope="col">跨链冲突</th><th scope="col">计为界面</th></tr></thead><tbody>${summary.edges.map((edge, index) => rowHtml(edge, index, summary)).join('')}</tbody></table></div>`;
  }
  function nucleicHtml(pairs) {
    if (!pairs?.length) return '';
    const body = pairs.map(pair => `<tr><th scope="row">${escapeHTML(pair.first)} ↔ ${escapeHTML(pair.second)}</th><td>${pair.phosphate}</td><td>${pair.phosphateH}</td><td>${pair.base}</td><td>${pair.total}</td></tr>`).join('');
    return `<p class="ib-note io-subnote">蛋白质–核酸接触（按链对计数）：磷酸盐桥（Lys/Arg–磷酸，≤ 4.0 Å）、磷酸氢键、碱基供体/受体接触（≤ 3.5 Å）。核酸链上的核苷酸也计入上表的面积和界面残基数（单个核苷酸算配体，不计入）；逐条接触（包括碱基配对的氢键）和高亮见「界面盐桥、极性与芳香性接触」。</p><div class="ib-wrap"><table id="interface-overview-nucleic" aria-label="蛋白质–核酸接触"><thead><tr><th scope="col">链对</th><th scope="col">磷酸盐桥</th><th scope="col">磷酸氢键</th><th scope="col">碱基接触</th><th scope="col">合计</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  // Base pairs of the nucleotides, per chain pair; at most eight pairs of a chain pair are listed. data-pair is the row's index in summary.basePairList.
  function pairsHtml(groups) {
    if (!groups?.length) return '';
    let listed = 0;
    const body = groups.map(group => `<tr><th scope="row">${escapeHTML(group.first)} ↔ ${escapeHTML(group.second)}</th><td>${group.wc}</td><td>${group.wobble}</td><td>${group.other}</td><td>${group.total}</td><td><ul>${group.list.map(row => `<li data-pair="${listed++}" tabindex="0" title="在 3D 视图中高亮这一对碱基${row.type === 'other' ? '（非经典配对）' : ''}${row.lw ? `；${row.lw}：Leontis–Westhof 分类，W、H、S 是 Watson–Crick 边、Hoogsteen 边和糖边，c、t 是糖苷键的顺式和反式${LW_NAMES[row.lw] ? '（' + LW_NAMES[row.lw] + '）' : ''}` : ''}">${row.first.letter} ${escapeHTML(row.first.chain)}${row.first.resi} – ${row.second.letter} ${escapeHTML(row.second.chain)}${row.second.resi}${row.lw ? ` · ${row.lw}` : ''}</li>`).join('')}${group.more > 0 ? `<li>还有 ${group.more} 个</li>` : ''}</ul>${lwCounts(group.all)}</td></tr>`).join('');
    return `<p class="ib-note io-subnote">碱基配对（按链对计数，判据取自 DSSR）：两条碱基之间至少一个碱基供体与碱基受体的氢键（≤ 3.5 Å），碱基环共面（法线夹角 ≤ 65°、相距 ≤ 2.5 Å）。A–U/T、G–C 和 G–U 之间有 Watson–Crick 或摆动几何的氢键时记为经典配对，其余（如反向 Hoogsteen、剪切式 G–A）记为非经典配对；修饰核苷酸（小写字母，假尿苷 P）按所属碱基识别。每对后面的代码是 Leontis–Westhof 分类：W、H、S 为 Watson–Crick 边、Hoogsteen 边和糖边，c、t 为糖苷键的顺式和反式，边界情形的边记作「.」。每个跨链配对计入上表的极性接触。点击一个配对，在 3D 视图中高亮这两个核苷酸。</p><div class="ib-wrap"><table id="interface-overview-pairs" aria-label="碱基配对"><thead><tr><th scope="col">链对</th><th scope="col">Watson–Crick</th><th scope="col">G–U 摆动</th><th scope="col">非经典</th><th scope="col">合计</th><th scope="col">配对</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  // The classes of every pair of a chain pair, most frequent first, at most six listed. all: every row of the group, listed or not.
  function lwCounts(all) {
    const counts = new Map();
    (all || []).forEach(row => { if (row.lw) counts.set(row.lw, (counts.get(row.lw) || 0) + 1); });
    const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), shown = sorted.slice(0, 6);
    return shown.length ? `<div class="io-lw-counts">${shown.map(([name, count]) => `${escapeHTML(name)} ${count}`).join(' · ')}${sorted.length > shown.length ? ` · 其余 ${sorted.length - shown.length} 类` : ''}</div>` : '';
  }
  const LW_NAMES = {tWW:'反向 Watson–Crick', cWH:'Hoogsteen', tWH:'反向 Hoogsteen', tSH:'剪切式', cHS:'剪切式'}; // the common names of DSSR
  // Stacked nucleotides, per chain (its own neighbouring nucleotides) and per chain pair; at most eight stacks of a group are listed. data-stack is the row's index in summary.stackList.
  function stacksHtml(groups) {
    if (!groups?.length) return '';
    let listed = 0;
    const item = row => `${row.first.letter} ${escapeHTML(row.first.chain)}${row.first.resi} – ${row.second.letter} ${escapeHTML(row.second.chain)}${row.second.resi} (${fixed(row.area, 1)} Å²)`;
    const body = groups.map(group => `<tr><th scope="row">${escapeHTML(group.first)} ↔ ${escapeHTML(group.second)}</th><td>${group.sameChain}</td><td>${group.total - group.sameChain}</td><td>${group.total}</td><td><ul>${group.list.map(row => `<li data-stack="${listed++}" tabindex="0" title="在 3D 视图中高亮这一对堆积的碱基">${item(row)}</li>`).join('')}${group.more > 0 ? `<li>还有 ${group.more} 个</li>` : ''}</ul></td></tr>`).join('');
    return `<p class="ib-note io-subnote">碱基堆积（按链和链对计数，判据取自 3DNA 与 DSSR）：两个碱基的环原子相距 ≤ 4.5 Å、法线夹角 ≤ 65°、不共面（不是配对），并且投影到平均平面后的多边形重叠（环外原子计入，括号里是重叠面积）。点击一个堆积，在 3D 视图中高亮这两个核苷酸。</p><div class="ib-wrap"><table id="interface-overview-stacks" aria-label="碱基堆积"><thead><tr><th scope="col">链对</th><th scope="col">同链</th><th scope="col">跨链</th><th scope="col">合计</th><th scope="col">堆积</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  // Stems and helices: one row per array of stacked base pairs; every region is listed. data-helix is the row's index in summary.helices.
  function helicesHtml(rows) {
    if (!rows?.length) return '';
    const region = (side, stretches) => `${escapeHTML(side.chain)} ${escapeHTML(stretches || side.start + '–' + side.end)}`; // the stretches of each strand, as 1–7, 49–54 when a helix jumps
    const body = rows.map((row, index) => `<tr><th scope="row"><ul><li data-helix="${index}" tabindex="0" title="在 3D 视图中高亮这段螺旋区的全部核苷酸">${region(row.first, row.spans?.[0])} ↔ ${region(row.second, row.spans?.[1])}</li></ul></th><td>${row.pairs}</td><td>${row.type === 'stem' ? '茎' : row.stems >= 2 ? '螺旋（同轴堆积）' : '螺旋'}</td></tr>`).join('');
    return `<p class="ib-note io-subnote">螺旋区与茎（判据取自 DSSR）：一段碱基配对里，每一对的两条链上都分别与下一对堆积，就连成一段螺旋；由 Watson–Crick 或 G–U 摆动配对组成、两条链上的核苷酸都连续的，记为茎；一段螺旋里有两段以上的茎首尾堆积时，是同轴堆积（按配对数从多到少排列）。点击一段，在 3D 视图中高亮它的全部核苷酸。</p><div class="ib-wrap"><table id="interface-overview-helices" aria-label="螺旋区与茎"><thead><tr><th scope="col">链对区间</th><th scope="col">配对数</th><th scope="col">类型</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  // Base triplets: one row per triplet, every triplet is listed. data-triplet is the row's index in summary.triplets.
  function tripletsHtml(rows) {
    if (!rows?.length) return '';
    const body = rows.map((row, index) => `<tr><th scope="row"><ul><li data-triplet="${index}" tabindex="0" title="在 3D 视图中高亮这三个核苷酸">${row.bases.map(base => `${base.letter} ${escapeHTML(base.chain)}${base.resi}`).join(' – ')}</li></ul></th><td>${row.pairs}</td></tr>`).join('');
    return `<p class="ib-note io-subnote">碱基三联体（判据取自 DSSR）：一个核苷酸同时与另外两个配对，而这两个碱基彼此共面、相距在一对碱基的范围之内；三个碱基由其中两对或三对配对连在一起。点击一个三联体，在 3D 视图中高亮这三个核苷酸。</p><div class="ib-wrap"><table id="interface-overview-triplets" aria-label="碱基三联体"><thead><tr><th scope="col">核苷酸</th><th scope="col">配对数</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  // With no interface between chains the nucleic tables, the secondary structure included, still count: a single chain pairs and stacks with itself.
  // Secondary structure in dot-bracket notation: the sequence and the structure, one line each, as the .dbn file of DSSR that a click downloads.
  function structureHtml(job, dbn) {
    if (!dbn?.pairs) return '';
    const count = dbn.pairs, name = `${String(job?.id || 'structure').replace(/[^\w.-]+/g, '-')}.dbn`;
    const knot = dbn.pseudoknots ? ` 有 ${dbn.pseudoknots} 对与另一对交叉，是假结，记作 []、{}、<>（按交叉的阶数）。` : ' 没有假结。';
    const lost = dbn.dropped ? ` 另有 ${dbn.dropped} 对经典配对的核苷酸已配对或交叉超过三阶，未写入。` : '';
    return `<p class="ib-note io-subnote">二级结构（点括号记法，与 DSSR 的 .dbn 文件相同）：只取 Watson–Crick 与 G–U 摆动配对，共 ${count} 对；嵌套的配对记作 ()。上面一行是碱基序列（修饰核苷酸小写），下面一行是配对关系，一个点是一个未配对的碱基；链与链之间、一条链上缺少坐标的空缺处用 & 分隔。${knot}${lost}</p><div class="ib-tools"><button type="button" class="text-button" id="interface-overview-structure-download" download="${name}">下载 .dbn</button><span class="ib-caption">FASTA 式三行：标题、序列、结构</span></div><div id="interface-overview-structure" class="io-structure" data-name="${name}"><code>${escapeHTML(dbn.sequence)}</code><code>${escapeHTML(dbn.structure)}</code></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel interface-overview-card" id="interface-overview-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${noteHtml()}<button type="button" class="text-button" id="interface-overview-run">计算界面总览</button>`);
    if (entry.status === 'busy') return card('<p class="ib-note" role="status">正在计算界面面积、相互作用与空间冲突…</p><button type="button" class="text-button" id="interface-overview-run" disabled>计算中…</button>');
    if (entry.status === 'error') return card(`<p class="ib-error" id="interface-overview-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="interface-overview-run">重试</button>`);
    const {summary} = entry;
    return card(`<div class="ib-stats"><dl><div data-stat="interfaces"><dt>界面数</dt><dd><b>${summary.interfaces}</b></dd></div><div data-stat="largest"><dt>最大界面面积</dt><dd><b>${fixed(summary.maxArea)} Å²</b></dd></div></dl></div><div class="io-body">${networkHtml(summary)}<div class="io-detail">${tableHtml(summary)}${summary.edges.length ? nucleicHtml(summary.nucleic) : ''}${pairsHtml(summary.basePairs)}${stacksHtml(summary.stacks)}${helicesHtml(summary.helices)}${tripletsHtml(summary.triplets)}${structureHtml(job, summary.structure)}</div></div>${noteHtml(summary)}`);
  }

  // One highlight at a time: a chain pair (its interface residues), a base pair, a base stack (its two nucleotides), a stem or helix (all its nucleotides) or a base triplet (three nucleotides).
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.interfaceOverviewResidues = 0;
    if (!viewer || entry?.status !== 'done' || active.url !== currentUrl() || (active.index === null && active.pair === null && active.stack === null && active.helix === null && active.triplet === null)) return;
    const nucleotides = (list, index) => { const row = list[index]; return row ? [row.first, row.second] : []; };
    const residues = active.triplet !== null ? (entry.summary.triplets[active.triplet]?.bases || [])
      : active.helix !== null ? (entry.summary.helices[active.helix]?.residues || [])
      : active.stack !== null ? nucleotides(entry.summary.stackList, active.stack)
      : active.pair !== null ? nucleotides(entry.summary.basePairList, active.pair)
      : (entry.summary.edges[active.index]?.residueList || []);
    residues.forEach(item => {
      const color = hueOf(entry.summary, item.chain);
      viewer.setStyle({model:0, chain:item.chain, resi:item.resi}, {...state.baseStyle, stick:{radius:.18, color}, sphere:{scale:.22, color}});
    });
    state.interfaceOverviewResidues = residues.length;
    viewer.render();
  }
  function setActive(index, pair = null, stack = null, helix = null, triplet = null) {
    active.url = currentUrl(); active.index = index; active.pair = pair; active.stack = stack; active.helix = helix; active.triplet = triplet;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#interface-overview-matrix tbody tr[data-edge]').forEach(tr => {
      if (+tr.dataset.edge === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
    document.querySelectorAll('#interface-overview-pairs li[data-pair]').forEach(li => {
      if (+li.dataset.pair === active.pair) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
    });
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.edges[index]) return;
    setActive(active.index === index ? null : index);
    syncRows(); syncStacks();
  }
  function syncStacks() {
    [['#interface-overview-stacks li[data-stack]', active.stack], ['#interface-overview-helices li[data-helix]', active.helix], ['#interface-overview-triplets li[data-triplet]', active.triplet]].forEach(([selector, current]) => {
      document.querySelectorAll(selector).forEach(li => {
        if (+Object.values(li.dataset)[0] === current) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
      });
    });
  }
  function pickStack(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.stackList[index]) return;
    setActive(null, null, active.stack === index ? null : index, null);
    syncRows(); syncStacks();
  }
  function pickHelix(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.helices[index]) return;
    setActive(null, null, null, active.helix === index ? null : index);
    syncRows(); syncStacks();
  }
  function pickPair(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.basePairList[index]) return;
    setActive(null, active.pair === index ? null : index, null, null);
    syncRows(); syncStacks();
  }
  function pickTriplet(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.summary.triplets[index]) return;
    setActive(null, null, null, null, active.triplet === index ? null : index);
    syncRows(); syncStacks();
  }
  function bind() {
    document.querySelector('#interface-overview-run')?.addEventListener('click', run);
    document.addEventListener('click', event => { // the card is re-rendered after every run: one listener on the document
      const button = event.target.closest?.('#interface-overview-structure-download');
      if (!button || !window.downloadBlob) return;
      const lines = [...button.parentElement.nextElementSibling.querySelectorAll('code')].map(code => code.textContent);
      window.downloadBlob(new Blob([`>${button.parentElement.nextElementSibling.dataset.name.replace(/\.dbn$/, '')} nts=${lines[0].length} [whole]\n${lines[0]}\n${lines[1]}\n`], {type: 'text/plain;charset=utf-8'}), button.download);
    });
    document.querySelector('#interface-overview-clear')?.addEventListener('click', () => { setActive(null); syncRows(); syncStacks(); });
    document.querySelectorAll('#interface-overview-matrix tbody tr[data-edge]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.edge));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.edge);
      });
    });
    const listChoice = (selector, choose) => document.querySelectorAll(selector).forEach(li => {
      const pick = () => choose(+li.dataset[Object.keys(li.dataset)[0]]);
      li.addEventListener('click', pick);
      li.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick();
      });
    });
    listChoice('#interface-overview-pairs li[data-pair]', pickPair);
    listChoice('#interface-overview-stacks li[data-stack]', pickStack);
    listChoice('#interface-overview-helices li[data-helix]', pickHelix);
    listChoice('#interface-overview-triplets li[data-triplet]', pickTriplet);
  }
  window.InterfaceOverview = {render, bind, redraw};
})();
