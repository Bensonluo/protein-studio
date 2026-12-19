/* Interface bonds card: salt bridges and polar contacts between chains of
   the displayed structure. PDBsum's interface pages list exactly these two
   interaction types for a chain pair; here they are computed on request in
   the browser from the structure file, cached per structure, listed with
   distances and drawn in the 3D viewer on click. All criteria live in
   interface-bonds-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const STYLE = {salt:{color:'#f47230', label:'盐桥'}, polar:{color:'#257de0', label:'极性接触'}, phosphate:{color:'#f47230', label:'磷酸盐桥'}, base:{color:'#257de0', label:'碱基接触'}, 'phosphate-h':{color:'#257de0', label:'磷酸氢键'}, 'base-pair':{color:'#0f9d8a', label:'配对氢键'}, 'pi-stack':{color:'#7b4fa6', label:'π 堆积'}, 'cation-pi':{color:'#b5651d', label:'阳离子–π'}, ssbond:{color:'#8a7400', label:'二硫键'}, contact:{color:'#263238', label:'非键接触'}};
  const CONTACT_COLOR = '#607d8b'; // the 3D colour of non-bonded contacts, lighter than their chip text
  const STACK = {P:'平行', T:'T 形'}; // the two forms of pi stacking of PLIP
  // Hydrogen-bond geometry of a polar contact (ChimeraX hbonds: the precise
  // criteria, the same relaxed by tolerances, or not judgeable).
  const GEOMETRY = {precise:{label:'满足', hint:'满足氢键几何'}, relaxed:{label:'宽松', hint:'仅在放宽判据内满足'}, poor:{label:'不满足', hint:'距离在范围内但几何不满足'}, unknown:{label:'—', hint:'无法判断：氢原子位置不固定或缺少相邻残基'}};
  const geometryOf = row => row.type !== 'polar' || !row.geometry ? 'unknown' : row.geometry.grade;
  const gradeOf = row => row.type === 'pi-stack' ? 'stack' : row.type === 'cation-pi' ? 'ring' : row.type === 'ssbond' ? 'ssbond' : geometryOf(row); // ring contacts are not graded as hydrogen bonds
  const GRADES = {...GEOMETRY, stack:{label:'—', hint:''}, ring:{label:'—', hint:''}, ssbond:{label:'—', hint:''}};
  const geometryTitle = row => {
    const geo = row.geometry;
    if (row.type === 'phosphate') return '盐桥不按氢键几何分级';
    if (row.type === 'base-pair') return '碱基配对的氢键：只按距离判断，不判断几何';
    if (row.type === 'pi-stack') return `π 堆积（${STACK[row.stack]}）：环心距 ${row.distance.toFixed(1)} Å，法线夹角 ${row.angle.toFixed(0)}°，错位 ${row.offset.toFixed(1)} Å`;
    if (row.type === 'ssbond') return `二硫键：SG–SG ${row.distance.toFixed(2)} Å${row.chi3 === null ? '（没有 CB，无法计算 χ3）' : `，χ3 = ${Math.round(row.chi3)}°`}；多数二硫键的 χ3 接近 ±90°，偏离越大张力越大`;
    if (row.type === 'cation-pi') return `阳离子–π：电荷中心到环心 ${row.distance.toFixed(1)} Å，错位 ${row.offset.toFixed(1)} Å，不按氢键几何分级`;
    if (row.type === 'base' || row.type === 'phosphate-h') return '只按距离判断：文件里没有氢原子，不判断几何';
    if (row.type !== 'polar') return '盐桥不按氢键几何分级';
    if (!geo) return GEOMETRY.unknown.hint;
    return `${GEOMETRY[geo.grade].hint}：D–H···A 角 ${geo.angle.toFixed(1)}°，H···A ${geo.hDistance.toFixed(2)} Å`;
  };
  const active = {url:null, mode:null, index:null, group:null}; // current highlight: every row, one row, or the rows of one chain pair or residue pair
  let filter = {url: null, type: null}; // the one interaction type the atom-level table is reduced to, as Arpeggio switches types on and off
let residuesOpen = false; // the folded residue-pair table keeps its state when the card is rendered again
  // The two groups a row belongs to: its pair of chains and its pair of residues.
  const groupKeys = row => ['pair:' + [...new Set([row.first.chain, row.second.chain])].sort().join('|'), 'res:' + window.FoldspaceInterfaceBonds.byResiduePair({rows: [row]})[0].key];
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
      result.aromatic = window.FoldspaceLigand?.proteinAromatic(api.parseHeavyAtoms(text, sniffFormat(text))) || {rows: []}; // pi stacking and cation-pi between aromatic and charged side chains of different chains
      result.disulfide = api.disulfides(api.parseHeavyAtoms(text, sniffFormat(text))); // the disulfide bonds between chains
      result.contacts = api.nonBondedPairs(api.parseHeavyAtoms(text, sniffFormat(text))); // the non-bonded contacts, summarised per residue pair
      cache.set(url, {status: 'done', result});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '界面相互作用计算失败'});
    }
    renderMain();
  }

  function heading() {
    const withPairs = Boolean(cache.get(currentUrl())?.result?.pairs?.length); // base pairs may join two chains or sit inside one
    return `<div class="panel-heading"><h3>${icon('chain')}界面盐桥、极性与芳香性接触</h3><span class="subtle">跨链${withPairs ? ' + 碱基配对' : ''} · 重原子判据</span></div>`;
  }
  function noteHtml(extra = '') {
    return `<p class="ib-note">盐桥：带电 N（Lys、Arg）与带电 O（Asp、Glu）距离 ≤ 4.0 Å（Barlow & Thornton 1983）。极性接触：供体与受体重原子距离 ≤ 3.5 Å。预测结构未加氢。主链酰胺的极性接触按氢键几何分级（ChimeraX hbonds 的精确判据与放宽容差 distSlop 0.4 Å、angleSlop 20°）：满足 = H···A ≤ 2.5 Å 且 D–H···A 角 ≥ 120°；宽松 = 仅在放宽判据内满足。侧链羟基等氢原子位置不固定的接触只按距离判断。只统计不同链之间、标准氨基酸之间的原子对。芳香性接触（判据取自 PLIP，Arpeggio 把它们用于蛋白质–蛋白质界面）同样只算不同链之间：Phe、Tyr、His、Trp 的环，环心距 < 5.5 Å、法线夹角 < 30°（平行）或与垂直相差 < 30°（T 形）、错位 < 2.0 Å 时记为 π 堆积；Lys、Arg、His 侧链带电氮的中心在环心距 < 6.0 Å、错位 < 2.0 Å 之内时记为阳离子–π，与该环堆积的 His 只记堆积。高亮线连到两个环心（或电荷中心）。结构里有核酸链时，同一张表还列出蛋白质–核酸接触：Lys、Arg 的带电氮与磷酸基的氧（O1P/O2P）距离 ≤ 4.0 Å 记为磷酸盐桥；其它蛋白质供体（Ser、Thr、Tyr 的羟基，Asn、Gln、His、Trp 的侧链，主链酰胺氮）与磷酸基的氧距离 ≤ 3.5 Å 记为磷酸氢键，已成盐桥的残基对不重复列出；蛋白质的供体或受体与碱基的供体或受体（A、G、C、U/T 的 Watson–Crick 边和 Hoogsteen 边上的 N、O）距离 ≤ 3.5 Å 记为碱基接触，只按距离判断。只算连成链的核苷酸，孤立的核苷酸按配体处理。二硫键：不同链上两个 Cys 的 SG 距离 ≤ ${window.FoldspaceInterfaceBonds.SS_MAX} Å，并给出 CB–SG–SG′–CB′ 扭转角 χ3。非键接触：至少一端是 C 或 S 的重原子对距离 ≤ ${window.FoldspaceInterfaceBonds.CONTACT_MAX} Å（HBPLUS、LIGPLOT），非键接触只在残基对表里汇总，不逐原子列出。3D 高亮线：虚线表示非共价相互作用，实线表示二硫键。${extra}</p>`;
  }
  function rowHtml(row, index) {
    const style = STYLE[row.type];
    const isActive = active.url === currentUrl() && (active.mode === 'all' || (active.mode === 'one' && active.index === index) || (active.mode === 'group' && active.group && groupKeys(row).includes(active.group)));
    return `<tr data-bond="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这一对相互作用"><td><span class="ib-type ib-${row.type}">${style.label}</span></td><th scope="row">${escapeHTML(residue(row.first))} ↔ ${escapeHTML(residue(row.second))}</th><td>${escapeHTML(row.atoms)}</td><td>${fixed(row.distance)}</td><td><span class="ib-geo" data-grade="${gradeOf(row)}" title="${escapeHTML(geometryTitle(row))}">${row.type === 'pi-stack' ? STACK[row.stack] : GRADES[gradeOf(row)].label}</span></td></tr>`;
  }
  function tableHtml(result) {
    const aromatic = result.aromatic?.rows || [], disulfide = result.disulfide || [], nucleic = result.nucleic?.rows || [], pairs = result.pairs || [], total = result.rows.length + aromatic.length + disulfide.length + result.truncated + nucleic.length + (result.nucleic?.truncated || 0) + pairs.length;
    if (!total) { // non-bonded contacts alone still give the residue-pair table
      const only = residuePairsHtml(result);
      return only ? `<p class="ib-note">在这组链之间没有逐原子列出的相互作用；下面的残基对表只汇总非键接触。</p>${only}` : '<p class="ib-note">在这组链之间没有发现盐桥、极性接触、芳香性接触、二硫键、非键接触或碱基配对。</p>';
    }
    const shown = result.rows.length + aromatic.length + disulfide.length + nucleic.length + pairs.length, caption = total > shown ? `仅列出前 ${shown} 个（共 ${total} 个）` : '';
    return `<div class="ib-tools"><button type="button" class="text-button" id="interface-bonds-all" aria-pressed="${active.mode === 'all' && active.url === currentUrl()}">${allLabel(filter.type ? allRows({result}).filter(row => row.type === filter.type).length : null)}</button><button type="button" class="text-button" id="interface-bonds-clear">清除高亮</button><button type="button" class="text-button" id="interface-bonds-json">下载 JSON</button><button type="button" class="text-button" id="interface-bonds-text">下载文本报告</button><button type="button" class="text-button" id="interface-bonds-tsv">下载残基对表</button><span id="interface-bonds-filter-note" class="ib-caption"></span><span class="ib-caption">${caption || '点击一行在 3D 视图中高亮'}</span></div>${pairsHtml(result)}<div class="ib-wrap"><table id="interface-bonds-matrix" aria-label="链间盐桥、极性接触、π 堆积、阳离子–π、二硫键与碱基配对氢键"><thead><tr><th scope="col">类型</th><th scope="col">残基对</th><th scope="col">原子</th><th scope="col">距离 (Å)</th><th scope="col">氢键几何</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}${aromatic.map((row, i) => rowHtml(row, result.rows.length + i)).join('')}${disulfide.map((row, i) => rowHtml(row, result.rows.length + aromatic.length + i)).join('')}${nucleic.map((row, i) => rowHtml(row, result.rows.length + aromatic.length + disulfide.length + i)).join('')}${pairs.map((row, i) => rowHtml(row, result.rows.length + aromatic.length + disulfide.length + nucleic.length + i)).join('')}</tbody></table></div>${residuePairsHtml(result)}`;
  }
  // One row per pair of chains: the counts of the types present and the residues involved on either side.
  function pairsHtml(result) {
    const summary = window.FoldspaceInterfaceBonds.byChainPair(result), url = currentUrl();
    if (!summary.pairs.length || summary.pairs.length < 2 && !summary.pairs[0].chains.every(Boolean)) return '';
    const head = ['链对', ...summary.types.map(type => STYLE[type].label), '合计', '各链残基数'];
    const rows = summary.pairs.map(pair => {
      return `<tr><td><button type="button" class="ib-pair" data-pair="pair:${escapeHTML(pair.key)}" aria-pressed="${active.mode === 'group' && active.group === 'pair:' + pair.key && active.url === url}">${pair.chains.join(' ↔ ')}</button></td>${summary.types.map(type => `<td>${pair.counts[type] || 0}</td>`).join('')}<td><b>${pair.total}</b></td><td>${pair.chains.map(chain => `${escapeHTML(String(chain))} ${pair.residues[chain]}`).join(' · ')}</td></tr>`;
    });
    return `<div class="ib-wrap ib-pairs"><table id="interface-bonds-pairs" aria-label="按链对的界面相互作用"><thead><tr>${head.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }
  // One line per residue pair: its contacts merged, the count per type and the shortest distance, folded under the atom-level table.
  function residuePairsHtml(result) {
    const list = window.FoldspaceInterfaceBonds.byResiduePair(result);
    if (!list.length) return '';
    const rows = list.map(pair => `<tr><td><button type="button" class="ib-pair" data-group="res:${escapeHTML(pair.key)}" aria-pressed="false">${escapeHTML(pair.key)}</button></td><td>${pair.total}</td><td>${Object.entries(pair.counts).map(([type, count]) => `<span class="ib-type ib-${type}">${STYLE[type].label}${type === 'contact' ? ` ×${count} 原子对` : count > 1 ? ` ×${count}` : ''}</span>`).join('')}</td><td>${pair.minDistance.toFixed(2)}</td></tr>`);
    return `<details class="ib-residues" id="interface-bonds-residues-box"${residuesOpen ? ' open' : ''}><summary>按残基对（${list.length} 对）${(result.contacts || []).length >= window.FoldspaceInterfaceBonds.CONTACT_PAIRS ? `，非键接触部分只统计前 ${window.FoldspaceInterfaceBonds.CONTACT_PAIRS} 对` : ''}</summary><div class="ib-wrap"><table id="interface-bonds-residues" aria-label="按残基对的界面相互作用"><thead><tr>${['残基对', '接触数', '类型', '最短距离 (Å)'].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></details>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const entry = cache.get(currentUrl());
    if (!entry) return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}${noteHtml()}<button type="button" class="text-button" id="interface-bonds-run">计算界面相互作用</button></section>`;
    if (entry.status === 'busy') return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<p class="ib-note" role="status">正在读取并分析结构…</p><button type="button" class="text-button" id="interface-bonds-run" disabled>计算中…</button></section>`;
    if (entry.status === 'error') return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<p class="ib-error" id="interface-bonds-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="interface-bonds-run">重试</button></section>`;
    const {result} = entry;
    return `<section class="panel interface-bonds-card" id="interface-bonds-card">${heading()}<div class="ib-stats"><dl><div data-stat="salt"><dt>盐桥</dt><dd><b>${result.salt}</b><button type="button" class="ib-filter" data-filter="salt" aria-pressed="false" aria-label="只显示盐桥">只看</button></dd></div><div data-stat="polar"><dt>极性接触</dt><dd><b>${result.polar}</b><button type="button" class="ib-filter" data-filter="polar" aria-pressed="false" aria-label="只显示极性接触">只看</button></dd></div><div data-stat="precise"><dt>几何满足</dt><dd><b>${result.precise}</b></dd></div>${result.nucleic?.rows.length ? `<div data-stat="phosphate"><dt>磷酸盐桥</dt><dd><b>${result.nucleic.phosphate}</b></dd></div><div data-stat="phosphate-h"><dt>磷酸氢键</dt><dd><b>${result.nucleic.phosphateH}</b></dd></div><div data-stat="base"><dt>碱基接触</dt><dd><b>${result.nucleic.base}</b></dd></div>` : ''}${result.aromatic?.stacking ? `<div data-stat="pi-stack"><dt>π 堆积</dt><dd><b>${result.aromatic.stacking}</b><button type="button" class="ib-filter" data-filter="pi-stack" aria-pressed="false" aria-label="只显示π 堆积">只看</button></dd></div>` : ''}${result.aromatic?.cationPi ? `<div data-stat="cation-pi"><dt>阳离子–π</dt><dd><b>${result.aromatic.cationPi}</b><button type="button" class="ib-filter" data-filter="cation-pi" aria-pressed="false" aria-label="只显示阳离子–π">只看</button></dd></div>` : ''}${result.disulfide?.length ? `<div data-stat="ssbond"><dt>二硫键</dt><dd><b>${result.disulfide.length}</b><button type="button" class="ib-filter" data-filter="ssbond" aria-pressed="false" aria-label="只显示二硫键">只看</button></dd></div>` : ''}${result.pairs?.length ? `<div data-stat="base-pair"><dt>配对氢键</dt><dd><b>${result.pairs.length}</b></dd></div>` : ''}</dl><p class="ib-note ib-geo-sum">主链酰胺接触中：几何满足 ${result.precise} 个 · 宽松 ${result.relaxed} 个 · 不满足 ${result.poor} 个 · 无法判断 ${result.unknown} 个。所有接触都列出，分级不改变计数。</p></div>${tableHtml(result)}${noteHtml()}</section>`;
  }

  // Highlight lines are imperative shapes: cleared and redrawn whenever the
  // viewer reloads or is restyled, exactly like the PAE contact lines.
  function clearHighlight(viewer) {
    viewer.removeAllShapes();
    state.interfaceBondLines = 0;
    state.interfaceBondDashCount = 0;
    lineAtoms.length = 0;
  }
  function drawRow(viewer, row) {
    const color = STYLE[row.type].color;
    [row.first, row.second].forEach(atom => viewer.setStyle({model:0, chain:atom.chain, resi:atom.resi}, {...state.baseStyle, stick:{radius:.18, color}, sphere:{scale:.22, color}}));
    lineAtoms.push([row.first, row.second, color]);
    const point = xyz => ({x:xyz[0], y:xyz[1], z:xyz[2]}), cylinder = (start, end) => viewer.addCylinder({start, end, radius:.1, color}); // a disulfide is a solid line, every non-covalent contact a dashed one
    if (row.type === 'ssbond') cylinder(point(row.first.xyz), point(row.second.xyz));
    else window.FoldspaceInterfaceBonds.dashes(row.first.xyz, row.second.xyz).forEach(([start, end]) => {cylinder(point(start), point(end)); state.interfaceBondDashCount = (state.interfaceBondDashCount || 0) + 1;});
    state.interfaceBondLines = (state.interfaceBondLines || 0) + 1;
  }
  const allRows = entry => [...entry.result.rows, ...(entry.result.aromatic?.rows || []), ...(entry.result.disulfide || []), ...(entry.result.nucleic?.rows || []), ...(entry.result.pairs || [])];
  // Machine-readable and text reports of the listed interactions, the two report formats PLIP offers,
  // with its field names: restype, resnr, reschain, dist, ligcoo/protcoo (here first.coo / second.coo).
  const REPORT_TYPES = {salt: 'salt_bridge', polar: 'polar_contact', 'pi-stack': 'pi_stack', 'cation-pi': 'pi_cation_interaction', phosphate: 'phosphate_salt_bridge', 'phosphate-h': 'phosphate_h_bond', ssbond: 'disulfide_bond', base: 'base_contact', 'base-pair': 'base_pair_hbond'};
  // The residue-pair table as tab-separated values: one line per residue pair, a count per interaction type,
  // the layout of Arpeggio's residue-level fingerprints.
  const typeName = type => type === 'contact' ? 'non_bonded_contact' : REPORT_TYPES[type];
  function residuePairsOf(result) {
    const side = own => ({resname: own.resn, resnr: +own.resi, reschain: own.chain});
    return window.FoldspaceInterfaceBonds.byResiduePair(result).map(pair => ({first: side(pair.first), second: side(pair.second), total: pair.total, min_distance: pair.minDistance, counts: Object.fromEntries(Object.entries(pair.counts).map(([type, count]) => [typeName(type), count]))}));
  }
  function residuePairsTsv(result) {
    const types = [...window.FoldspaceInterfaceBonds.PAIR_TYPES.map(typeName), 'non_bonded_contact'], head = ['chain1', 'resnr1', 'resname1', 'chain2', 'resnr2', 'resname2', 'total', 'min_distance', ...types];
    const line = pair => [pair.first.reschain, pair.first.resnr, pair.first.resname, pair.second.reschain, pair.second.resnr, pair.second.resname, pair.total, pair.min_distance.toFixed(2), ...types.map(type => pair.counts[type] || 0)].join('\t');
    return [head.join('\t'), ...residuePairsOf(result).map(line)].join('\n') + '\n';
  }
  function reportOf(name, result) {
    const point = side => ({restype: side.resn, resnr: +side.resi, reschain: side.chain, atom: side.name, coo: side.xyz.map(v => +v.toFixed(3))});
    const interactions = allRows({result}).map(row => {
      const common = {type: REPORT_TYPES[row.type], first: point(row.first), second: point(row.second), dist: +row.distance.toFixed(2), geometry: row.type === 'polar' && row.geometry ? {grade: row.geometry.grade, angle: +row.geometry.angle.toFixed(1), h_distance: +row.geometry.hDistance.toFixed(2)} : null};
      if (row.type === 'ssbond') return {...common, chi3: row.chi3 === null ? null : +(row.chi3 < 0 ? -1 : 1) * Math.abs(row.chi3).toFixed(1)};
      if (row.type !== 'pi-stack' && row.type !== 'cation-pi') return common;
      return {...common, stack: row.stack ?? null, offset: +row.offset.toFixed(2), ...(row.angle === undefined ? {} : {angle: +row.angle.toFixed(1)})};
      return common;
    });
    const types = [...new Set(interactions.map(item => item.type))];
    return {format: 'Foldspace interface interactions', version: 1, structure: name, listed: interactions.length,
      truncated: result.truncated + (result.nucleic?.truncated || 0), types, counts: Object.fromEntries(types.map(type => [type, interactions.filter(item => item.type === type).length])), interactions, residue_pairs: residuePairsOf(result)};
  }
  const TEXT_PAIRS = 50; // residue pairs listed in the text report, the full table is the TSV download
  function textReport(report) {
    const pad = value => `${String(value).padEnd(9)} `, residue = side => `${side.restype} ${side.reschain}${side.resnr}`.padEnd(12);
    const line = item => `${item.type.padEnd(22)}${residue(item.first)}${residue(item.second)}${pad(`${item.first.atom}-${item.second.atom}`)}${pad(item.dist.toFixed(2))}` +
      (item.chi3 !== undefined ? pad(item.chi3 === null ? '' : `χ3 ${Math.round(item.chi3)}°`) : item.stack ? `${pad(item.stack)}${pad(`angle ${item.angle}°`)}${pad(`offset ${item.offset.toFixed(2)}`)}` : item.offset !== undefined ? pad(`offset ${item.offset.toFixed(2)}`) : item.geometry ? `${pad(`angle ${item.geometry.angle}°`)}${pad(`H···A ${item.geometry.h_distance.toFixed(2)}`)}${pad(item.geometry.grade)}` : '').trimEnd();
    const pairs = report.residue_pairs || [], pairLines = pairs.length ? [`residue pairs: ${pairs.length} (most contacts first, at most ${TEXT_PAIRS} listed)`, ...textPairLines(pairs.slice(0, TEXT_PAIRS)), ...(pairs.length > TEXT_PAIRS ? [`... ${pairs.length - TEXT_PAIRS} more`] : [])] : [];
    return [`Foldspace interface interactions`, `structure: ${report.structure}`, `listed: ${report.listed}${report.truncated ? ` (not listed: ${report.truncated})` : ''}`, '',
      ...report.types.flatMap(type => [`${type}: ${report.counts[type]}`, ...report.interactions.filter(item => item.type === type).map(line), '']), '',
      ...pairLines].join('\r\n');
  }
  function textPairLines(pairs) {
    const types = pair => Object.entries(pair.counts).map(([type, count]) => `${type} ${count}`).join(', '), width = Math.max(34, ...pairs.map(pair => types(pair).length + 2));
    const columns = [pair => `${pair.first.resname} ${pair.first.reschain}${pair.first.resnr} - ${pair.second.resname} ${pair.second.reschain}${pair.second.resnr}`, pair => pair.total, types, pair => pair.min_distance.toFixed(2)], spans = [22, 9, width, 0]; // the same widths for the heading and the lines
    const row = cells => cells.map((cell, i) => String(cell).padEnd(spans[i]) + (spans[i] ? ' ' : '')).join('');
    return [row(['residue pair', 'contacts', 'types', 'min dist (A)']), ...pairs.map(pair => row(columns.map(column => column(pair))))];
  }
  const download = kind => {
    const entry = cache.get(currentUrl());
    if (entry?.status !== 'done' || !window.downloadBlob) return;
    const name = (state.job?.name || state.job?.id || 'structure').replace(/[^\w.-]+/g, '-');
    if (kind === 'json') { downloadBlob(new Blob([JSON.stringify(reportOf(name, entry.result), null, 1)], {type: 'application/json'}), `${name}-interactions.json`); return; }
    if (kind === 'tsv') { downloadBlob(new Blob([residuePairsTsv(entry.result)], {type: 'text/tab-separated-values;charset=utf-8'}), `${name}-residue-pairs.tsv`); return; }
    downloadBlob(new Blob([textReport(reportOf(name, entry.result))], {type: 'text/plain;charset=utf-8'}), `${name}-interactions.txt`);
  };
  function rowsFor(entry) {
    if (active.mode === 'all') return filter.type ? allRows(entry).filter(row => row.type === filter.type) : allRows(entry); // "show all" follows the type filter
    if (active.mode === 'group') return allRows(entry).filter(row => groupKeys(row).includes(active.group));
    return active.index === null ? [] : [allRows(entry)[active.index]].filter(Boolean);
  }
  // Called after the viewer loaded the structure and after every restyle
  // (which removes all shapes and atom styles).
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    if (!viewer || entry?.status !== 'done') return;
    state.interfaceBondLines = 0;
    state.interfaceBondDashCount = 0;
    if (active.url !== currentUrl() || active.mode === null) return;
    rowsFor(entry).forEach(row => drawRow(viewer, row));
    if (active.mode === 'group' && !rowsFor(entry).length) drawContacts(viewer, entry); // a residue pair known only by its non-bonded contacts
    viewer.render();
  }
  // The atoms of a residue pair that has no atom-level row: sticks only, no line.
  function drawContacts(viewer, entry) {
    const key = active.group?.startsWith('res:') ? active.group.slice(4) : '', api = window.FoldspaceInterfaceBonds, style = {...state.baseStyle, stick:{radius:.18, color:CONTACT_COLOR}, sphere:{scale:.22, color:CONTACT_COLOR}};
    (entry.result.contacts || []).filter(contact => api.residuePairKey(contact.first, contact.second) === key).forEach(contact => {
      [[contact.first, contact.firstAtoms], [contact.second, contact.secondAtoms]].forEach(([side, names]) => names.forEach(atom => viewer.setStyle({model:0, chain:side.chain, resi:side.resi, atom}, style)));
    });
  }
  function setActive(mode, index) {
    active.url = currentUrl(); active.mode = mode; active.index = index;
    const viewer = state.viewer;
    if (viewer) { applyViewerStyle(); } // restyles the structure, then re-applies the highlight
  }
  const allLabel = shown => shown === null ? '显示全部' : `显示全部（${shown} 行）`;
  // Reduces the atom-level table to one interaction type; called after every render, so the choice survives.
  function applyFilter() {
    const card = document.querySelector('#interface-bonds-card'), entry = cache.get(currentUrl()), rows = entry?.status === 'done' ? allRows(entry) : [];
    if (filter.type && (filter.url !== currentUrl() || !rows.some(row => row.type === filter.type))) filter = {url: null, type: null}; // another structure, or a type it does not have
    let shown = 0;
    card?.querySelectorAll('#interface-bonds-matrix tbody tr[data-bond]').forEach(tr => {tr.hidden = Boolean(filter.type) && rows[+tr.dataset.bond].type !== filter.type; if (!tr.hidden) shown++;});
    card?.querySelectorAll('.ib-filter').forEach(button => button.setAttribute('aria-pressed', String(filter.type === button.dataset.filter)));
    const note = card?.querySelector('#interface-bonds-filter-note'), all = card?.querySelector('#interface-bonds-all');
    if (note) note.textContent = filter.type ? `只显示：${STYLE[filter.type].label}，${shown} 行` : '';
    if (all) all.textContent = allLabel(filter.type ? shown : null);
  }
  function syncRows() {
    applyFilter();
    const card = document.querySelector('#interface-bonds-card');
    card?.querySelectorAll('#interface-bonds-matrix tbody tr[data-bond]').forEach(tr => {
      const entry = cache.get(currentUrl()), current = new Set(entry?.status === 'done' ? rowsFor(entry) : []);
      const on = active.mode === 'all' || (active.mode === 'group' ? current.has(allRows(entry)[+tr.dataset.bond]) : +tr.dataset.bond === active.index);
      if (on) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
    const all = card?.querySelector('#interface-bonds-all');
    if (all) all.setAttribute('aria-pressed', String(active.mode === 'all'));
    card?.querySelectorAll('#interface-bonds-pairs [data-pair], #interface-bonds-residues [data-group]').forEach(button => button.setAttribute('aria-pressed', String(active.mode === 'group' && (button.dataset.pair || button.dataset.group) === active.group)));
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !allRows(entry)[index]) return;
    setActive(active.mode === 'one' && active.index === index ? null : 'one', index);
    syncRows();
  }
  function bind() {
    document.querySelector('#interface-bonds-run')?.addEventListener('click', run);
    document.addEventListener('click', event => { // the card is rendered again after every run: one listener on the document
      const button = event.target.closest?.('#interface-bonds-card .ib-filter');
      if (!button) return;
      const type = button.dataset.filter, url = currentUrl();
      filter = filter.url === url && filter.type === type ? {url: null, type: null} : {url, type};
      applyFilter();
      if (active.mode === 'all') redraw(); // what the table lists is what the viewer highlights
    });
    document.querySelectorAll('#interface-bonds-pairs [data-pair], #interface-bonds-residues [data-group]').forEach(button => {
      const key = button.dataset.pair || button.dataset.group;
      button.addEventListener('click', () => { const off = active.mode === 'group' && active.group === key; active.group = key; setActive(off ? null : 'group', null); syncRows(); });
    });
    document.querySelector('#interface-bonds-residues-box')?.addEventListener('toggle', event => { residuesOpen = event.target.open; });
    document.querySelector('#interface-bonds-all')?.addEventListener('click', () => { setActive(active.mode === 'all' ? null : 'all', null); syncRows(); });
    document.querySelector('#interface-bonds-clear')?.addEventListener('click', () => { setActive(null, null); syncRows(); });
    document.querySelector('#interface-bonds-json')?.addEventListener('click', () => download('json'));
    document.querySelector('#interface-bonds-text')?.addEventListener('click', () => download('text'));
    document.querySelector('#interface-bonds-tsv')?.addEventListener('click', () => download('tsv'));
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
  window.InterfaceBonds = {render, bind, redraw, seed, applyFilter, reportOf, textReport, residuePairsOf, residuePairsTsv};
})();
