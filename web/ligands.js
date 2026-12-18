/* Ligands card: small molecules, ions and other non-amino, non-water
   residues with the amino-acid residues around them, found on request in
   the browser from the structure file, cached per structure, listed with
   their nearest distance and drawn in the 3D viewer on click, and,
   once highlighted, drawn in a LigPlot+ / PoseView style 2D interaction
   picture (ligand-plot-core.js). The rules live in ligand-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const LIGAND = '#f47230', POCKET = '#008a17';
  const active = {url: null, index: null}; // highlighted row
  const MAX_POLAR = 6, MAX_HYDROPHOBIC = 8, MAX_STACK = 4; // entries named per ligand in the three interaction columns
  const residue = item => `${item.resn} ${item.chain}${item.resi}`;
  const currentUrl = () => (state.job ? viewerModelInfo().url : null);
  const fixed = (value, digits = 2) => (Number.isFinite(value) ? value : 0).toFixed(digits);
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
    const typed = Number(document.querySelector('#ligand-cutoff')?.value);
    if (typed >= 2 && typed <= 10) cutoff = typed;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceLigand.parseAtoms(text, sniffFormat(text));
      cache.set(url, {status: 'done', atoms, result: window.FoldspaceLigand.compute(atoms, {cutoff})});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '配体结合残基计算失败'});
    }
    renderMain();
  }

  function heading() {
    return `<div class="panel-heading"><h3>${icon('target')}配体与结合残基</h3><span class="subtle">非聚合物残基 · 周围的聚合物残基</span></div>`;
  }
  // Nucleotides that form a chain are the receptor, as the PDB files them (a polymer entity); the table no longer lists them, so the card says so.
  function nucleicHtml(result) {
    const nucleic = result.nucleic;
    if (!nucleic?.residues) return '';
    return `链 ${nucleic.chains.join('、')} 的 ${nucleic.residues} 个核苷酸残基是核酸聚合物的一部分，算作受体，不算配体。`;
  }
  function noteHtml(result) {
    const extra = result.truncated ? `配体超过 ${result.rows.length} 个（共 ${result.total} 个），只列出前 ${result.rows.length} 个。` : '';
    return `<p class="ib-note">${nucleicHtml(result)}配体指既不是标准氨基酸、也不是水、也不在核酸链上的残基：小分子、离子、单个核苷酸（如 AMP）和糖。结合残基是任一重原子落在配体重原子 ${fixed(result.cutoff, 1)} Å 以内的氨基酸或核酸残基（同 ChimeraX select zone 的 residues 规则：残基只要有一个原子进入范围即计入）。默认的 4.0 Å 是常用的口袋范围，可在上方调整。「埋藏率」是配体自身的溶剂可及表面积（Shrake-Rupley，探针 1.4 Å）在其余结构存在时被遮住的比例，判读对接位姿和片段hit 时常用的量：完全埋在口袋里接近 100%，只贴着表面则偏低。这里的「其余结构」包括其它配体（例如相邻的糖），原子数超过 ${window.FoldspaceLigand.MAX_BURIAL_ATOMS} 时不计算。「氢键候选」沿用 PLIP（Protein-Ligand Interaction Profiler）对氢键的距离判据：配体的 N、O、S 与蛋白的 N、O（或半胱氨酸的 S）相距不超过 3.5 Å。文件里的氢原子不参与，也不判断配体的化学性质，所以每一对只是候选：标「供」的是蛋白侧的 N（主链 N 或侧链氨基），标「受」的是蛋白侧的 O，标「硫」的是半胱氨酸侧链硫。「疏水接触」沿用 PLIP 的判据：两侧都是只与碳（或氢）相连的碳、距离不超过 4.0 Å，按蛋白残基汇总，×n 是该残基的原子对数。文件里没有氢原子，也没有现成的连接信息，键由原子间距推断（共价半径之和 + 0.4 Å）。「π 堆积」沿用 PLIP 的判据：受体侧只认 Phe、Tyr、His、Trp 的侧链环和核酸链上碱基的六元环（A、G、I、C、U/T，嘌呤只取六元环），配体环由环上的原子共面（偏离不超过 0.25 Å）且没有环外双键来认定，所以不是严格的芳香性判断。参与堆积的两个环之间的碳不再计为疏水接触。「阳离子–π」沿用 PLIP 的判据：Arg、Lys、His 的侧链氮（不区分质子化状态）合为一个正电荷，落在配体环心 6.0 Å 以内、距环心不超过 2.0 Å；His 与该环堆积时只报堆积。只报蛋白一侧的阳离子，配体上的带电基团在盐桥一列里判断。「盐桥」沿用 PLIP 的判据：配体带电基团的电荷中心与带相反电荷的 Arg、Lys、His、Asp、Glu 侧链的电荷中心（侧链氮或氧的质心）相距不超过 5.5 Å；斜体是配体一侧的基团。「卤键」沿用 PLIP 的判据：配体上的 Cl、Br、I、F 与蛋白的 N、O、S 相距不超过 4.0 Å，且 C–X···A 在 165°±30°、Y–A···X 在 120°±30° 之内。配体的键同样由原子间距推断，文件里没有氢，所以一个氮是不是带电的铵只能从它的重原子邻居推断：与三个或四个重原子相连、不在环上、也不挨着双键、磺酰基或磷酰基的氮算作带电；羧酸根的判据（一个碳连两个氧和一个碳）也会把酯基算进去。所以盐桥一列同样是候选，需要对照配体的化学式核对质子化状态。金属离子按配体列出，结构里有金属离子时才出现「金属配位」一列：离子 3.0 Å 以内的配位原子（Asp、Glu、Ser、Thr、Tyr 的侧链氧、His 的侧链氮、Cys 的侧链硫、主链氧和水的氧），以及与这些原子和离子连线的夹角最吻合的理想几何和配位数；只和水接触的离子不算形成配合物。单个核苷酸和糖按配体列出；成链的核酸算受体（见本段开头），蛋白质–核酸之间的接触不在本表里。只看重原子，不涉及氢。${extra}</p>`;
  }
  function stackingHtml(row) {
    if (row.polarCapped || !row.stacking.length) return `<td data-stacking="0">—</td>`;
    const KIND = { P: '平行', T: 'T形' };
    const shown = row.stacking.slice(0, MAX_STACK).map(item => `<span data-stacking-residue="${escapeHTML(`${item.resn}${item.resi} ${item.chain}`)}" data-stacking-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi}`)}<i>${KIND[item.type]}</i> ${item.distance.toFixed(1)}</span>`);
    return `<td data-stacking="${row.stacking.length}">${shown.join(' ')}${row.stacking.length > MAX_STACK ? `<span class="subtle">+${row.stacking.length - MAX_STACK}</span>` : ''}</td>`;
  }

  function cationHtml(row) {
    if (row.polarCapped || !row.cation.length) return '<td data-cation="0">—</td>';
    const shown = row.cation.slice(0, MAX_STACK).map(item => `<span data-cation-residue="${escapeHTML(`${item.resn}${item.resi} ${item.chain}`)}" data-cation-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi}`)} ${item.distance.toFixed(1)}</span>`);
    return `<td data-cation="${row.cation.length}">${shown.join(' ')}${row.cation.length > MAX_STACK ? `<span class="subtle">+${row.cation.length - MAX_STACK}</span>` : ''}</td>`;
  }

  // Salt bridges nearest first: residue, the charged group of the ligand, the distance between the charge centres.
  function saltHtml(row) {
    if (row.polarCapped || !row.salt.length) return '<td data-salt="0">—</td>';
    const shown = row.salt.slice(0, MAX_STACK).map(item => `<span data-salt-residue="${escapeHTML(`${item.resn}${item.resi} ${item.chain}`)}" data-salt-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi}`)}<i>${GROUP[item.group]}</i> ${item.distance.toFixed(1)}</span>`);
    return `<td data-salt="${row.salt.length}">${shown.join(' ')}${row.salt.length > MAX_STACK ? `<span class="subtle">+${row.salt.length - MAX_STACK}</span>` : ''}</td>`;
  }
  // Halogen bonds nearest first: residue, the acceptor atom, the halogen, the distance.
  function halogenHtml(row) {
    if (!row.halogen.length) return '<td data-halogen="0">—</td>';
    const shown = row.halogen.slice(0, MAX_STACK).map(item => `<span data-halogen-residue="${escapeHTML(`${item.resn}${item.resi} ${item.chain}`)}" data-halogen-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi}`)} ${escapeHTML(item.name)}<i>${HALOGEN_SYMBOL[item.halogen]}</i> ${item.distance.toFixed(1)}</span>`);
    return `<td data-halogen="${row.halogen.length}">${shown.join(' ')}${row.halogen.length > MAX_STACK ? `<span class="subtle">+${row.halogen.length - MAX_STACK}</span>` : ''}</td>`;
  }
  const GROUP = {carboxylate: '羧酸根', guanidine: '胍基', tertamine: '胺', quartamine: '季铵', phosphate: '磷酸根', sulfonicacid: '磺酸根', sulfate: '硫酸根', sulfonium: '锍'};
  const HALOGEN_SYMBOL = {F: 'F', CL: 'Cl', BR: 'Br', I: 'I'};
  // Metal coordination of an ion ligand: geometry, coordination number, then the binding atoms nearest first.
  const GEOMETRY = {linear: '线形', 'trigonal.planar': '三角平面', 'trigonal.pyramidal': '三角锥', tetrahedral: '四面体', 'square.planar': '平面正方', 'trigonal.bipyramidal': '三角双锥', 'square.pyramidal': '四方锥', octahedral: '八面体'};
  function metalHtml(row) {
    const metal = row.metal;
    if (!metal) return row.ion ? '<td data-metal="0">—</td>' : '';
    const shown = metal.targets.slice(0, MAX_STACK).map(item => `<span data-metal-target="${escapeHTML(`${item.resn}${item.resi} ${item.chain}`)}" data-metal-distance="${item.distance.toFixed(2)}">${escapeHTML(item.water ? '水' : `${item.resn}${item.resi}`)} ${escapeHTML(item.name)} ${item.distance.toFixed(1)}</span>`);
    return `<td data-metal="${metal.coordination ?? 'NA'}">${metal.geometry ? GEOMETRY[metal.geometry] : '配位数 1，无几何'}<i>${metal.coordination ?? '—'}</i>${shown.join(' ')}${metal.targets.length > MAX_STACK ? `<span class="subtle">+${metal.targets.length - MAX_STACK}</span>` : ''}${metal.partners > metal.targets.length ? `<span class="subtle">另有 ${metal.partners - metal.targets.length} 个原子在 3.0 Å 内但未纳入</span>` : ''}</td>`;
  }
  // Covalent links, shortest first: residue, protein atom, distance.
  function covalentHtml(row) {
    const entry = cache.get(currentUrl());
    if (!entry?.result.rows.some(item => item.covalent.length)) return '';
    if (!row.covalent.length) return '<td data-covalent="0">—</td>';
    const shown = row.covalent.slice(0, MAX_STACK).map(item => `<span data-contact="${escapeHTML(`${item.resn}${item.resi} ${item.name}`)}" data-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi} ${item.name}`)} ${item.distance.toFixed(2)}</span>`);
    return `<td data-covalent="${row.covalent.length}">${shown.join(' ')}${row.covalent.length > MAX_STACK ? `<span class="subtle">+${row.covalent.length - MAX_STACK}</span>` : ''}</td>`;
  }
  function pocketHtml(row) {
    if (!row.contacts.length) return '<td>—</td>';
    const shown = row.contacts.slice(0, 12).map(residue).map(escapeHTML).join('、');
    return `<td>${shown}${row.contacts.length > 12 ? ` 等 ${row.contacts.length} 个` : ''}</td>`;
  }
  const ROLE = {donor: '供', acceptor: '受', cysteine: '硫'};
  // Hydrogen-bond candidates, nearest first: residue, protein atom, its role, distance.
  function polarHtml(row) {
    if (row.polarCapped) return '<td>—</td>';
    if (!row.polar.length) return '<td data-polar="0">—</td>';
    const shown = row.polar.slice(0, MAX_POLAR).map(item => `<span data-contact="${escapeHTML(`${item.resn}${item.resi} ${item.name}`)}" data-distance="${item.distance.toFixed(2)}">${escapeHTML(`${item.resn}${item.resi} ${item.name}`)}<i>${ROLE[item.role]}</i> ${item.distance.toFixed(1)}</span>`);
    return `<td data-polar="${row.polar.length}">${shown.join(' ')}${row.polar.length > MAX_POLAR ? `<span class="subtle">+${row.polar.length - MAX_POLAR}</span>` : ''}</td>`;
  }
  // Hydrophobic contacts grouped by residue: residue, then how many carbon pairs.
  function hydrophobicHtml(row) {
    if (row.polarCapped) return '<td>—</td>';
    if (!row.hydrophobic.length) return '<td data-hydrophobic="0">—</td>';
    const count = new Map();
    row.hydrophobic.forEach(item => { const key = `${item.resn}${item.resi}`; count.set(key, (count.get(key) || 0) + 1); });
    const named = [...count].slice(0, MAX_HYDROPHOBIC).map(([residue, pairs]) => `${residue}${pairs > 1 ? `×${pairs}` : ''}`).join(' ');
    return `<td data-hydrophobic="${row.hydrophobic.length}">${named}${count.size > MAX_HYDROPHOBIC ? ` <span class="subtle">+${count.size - MAX_HYDROPHOBIC}</span>` : ''}</td>`;
  }
  function rowHtml(row, index) {
    const isActive = active.url === currentUrl() && active.index === index;
    return `<tr data-ligand="${index}" tabindex="0"${isActive ? ' aria-current="true"' : ''} title="在 3D 视图中高亮这个配体及其结合残基"><th scope="row">${escapeHTML(row.resn)}</th><td>${escapeHTML(row.chain)}${escapeHTML(String(row.resi))}</td><td>${row.atoms}</td><td><b>${row.residues}</b></td><td>${row.nearest === null ? '—' : fixed(row.nearest)}</td><td>${row.buried === null ? '—' : `<span data-buried="${row.buried.toFixed(3)}">${Math.round(100 * row.buried)}%</span>`}</td>${polarHtml(row)}${hydrophobicHtml(row)}${stackingHtml(row)}${cationHtml(row)}${saltHtml(row)}${halogenHtml(row)}${metalHtml(row)}${covalentHtml(row)}${pocketHtml(row)}</tr>`;
  }
  function tableHtml(result) {
    if (!result.rows.length) return '<p class="ib-note" role="status">结构中没有配体：所有残基都是标准氨基酸或核酸链上的核苷酸。</p>';
    return `<div class="ib-wrap"><table id="ligand-matrix" aria-label="配体与结合残基"><thead><tr><th scope="col">配体</th><th scope="col">位置</th><th scope="col">重原子</th><th scope="col">结合残基</th><th scope="col">最近距离 (Å)</th><th scope="col" title="埋藏率：配体自身的溶剂可及表面积中被其余结构遮住的比例">埋藏率</th><th scope="col" title="氢键候选：配体的 N、O、S 原子与蛋白的 N、O（或半胱氨酸 S）距离不超过 3.5 Å 的原子对；供=蛋白作供体，受=蛋白作受体，硫=半胱氨酸侧链硫">氢键候选</th><th scope="col" title="疏水接触：只与碳（或氢）相连的碳原子之间距离不超过 4.0 Å 的原子对（PLIP 判据），按蛋白残基汇总">疏水接触</th><th scope="col" title="π 堆积：蛋白芳香环与配体环的环心距在 0.5–5.5 Å 之间，法线夹角（取与 90° 的较小差）小于 30° 记平行，在 60–120° 之间记 T 形，面内侧向偏移不超过 2.0 Å（PLIP 判据）">π 堆积</th><th scope="col" title="阳离子–π：Arg、Lys、His 侧链氮的质心与配体环心的距离在 0.5–6.0 Å 之间，投影落在距环心 2.0 Å 以内（PLIP 判据）">阳离子–π</th><th scope="col" title="盐桥：配体带电基团（羧酸根、磷酸根、磺酸根、硫酸根、胺、季铵、胍基）的电荷中心与带相反电荷的 Arg、Lys、His、Asp、Glu 侧链电荷中心相距 0.5–5.5 Å（PLIP 判据）；配体的键由原子间距推断，不判断质子化状态">盐桥</th><th scope="col" title="卤键：配体上的 Cl、Br、I、F 与蛋白的 N、O、S（只有一个重原子相邻）相距不超过 4.0 Å，C–X···A 在 165°±30°、Y–A···X 在 120°±30°（PLIP 判据）">卤键</th>${result.rows.some(row => row.ion) ? '<th scope="col" title="金属配位：离子 3.0 Å 内的配位原子（Asp、Glu、Ser、Thr、Tyr 的侧链氧，His 的侧链氮，Cys 的侧链硫，主链氧，水氧），以及与实测夹角最吻合的配位几何和配位数；斜体是配位数（PLIP 判据）">金属配位</th>' : ''}${result.rows.some(row => row.covalent.length) ? '<th scope="col" title="共价连接：配体的重原子与蛋白重原子相距小于 1.8 Å，即与蛋白成键（对应存档文件的 LINK 记录）；数值为键长（Å）">共价连接</th>' : ''}<th scope="col">结合残基列表</th></tr></thead><tbody>${result.rows.map(rowHtml).join('')}</tbody></table></div>`;
  }
  function toolsHtml() {
    return `<div class="ib-tools"><label>范围 <input type="number" id="ligand-cutoff" min="2" max="10" step="0.5" value="${fixed(cutoff, 1)}" aria-label="结合残基范围（Å）"></label> Å<button type="button" class="text-button" id="ligand-clear">清除高亮</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel ligand-card" id="ligand-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`${toolsHtml()}<button type="button" class="text-button" id="ligand-run">查找配体</button>`);
    if (entry.status === 'busy') return card(`${toolsHtml()}<p class="ib-note" role="status">正在计算原子间距…</p><button type="button" class="text-button" id="ligand-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="ligand-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="ligand-run">重试</button>`);
    const {result} = entry;
    const stats = result.rows.length ? `<div class="ib-stats"><dl><div data-stat="ligands"><dt>配体</dt><dd><b>${result.total}</b></dd></div><div data-stat="bound"><dt>有结合残基的配体</dt><dd><b>${result.rows.filter(row => row.residues).length}</b></dd></div></dl></div>` : '';
    return card(`${toolsHtml()}${stats}${tableHtml(result)}<figure id="ligand-plot" class="ligand-plot" hidden></figure>${noteHtml(result)}`);
  }

  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the clash highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl()), row = entry?.status === 'done' ? entry.result.rows[active.index] : null;
    state.ligandLines = 0;
    if (focus.key !== null && focus.viewer !== viewer) { focus.key = null; focus.label = null; savedView = null; } // another viewer object: its camera is not the one that was focused; a restyle keeps the camera
    drawPlot();
    if (!viewer || !row || active.url !== currentUrl() || active.index === null) return;
    const {chain, resi} = row;
    viewer.setStyle({model:0, chain, resi}, {stick:{radius:.22, color:LIGAND}, sphere:{scale:.26, color:LIGAND}});
    row.contacts.forEach(item => viewer.setStyle({model:0, chain:item.chain, resi:item.resi}, {...state.baseStyle, stick:{radius:.18, color:POCKET}, sphere:{scale:.22, color:POCKET}}));
    state.ligandLines = row.residues;
    viewer.render();
  }
  // LigPlot+ / PoseView picture of the highlighted ligand (ligand-plot-core.js): SVG, current text colours.
  const INK_OF = {N: '#2f6fd0', O: '#d1452b', S: '#a98200', P: '#d8741a', F: '#2f9457', CL: '#2f9457', BR: '#7b4fb0', I: '#7b4fb0'};
  const TAG = {covalent: '共价', salt: '盐桥', pi: 'π 堆积', cationpi: '阳离子–π', halogen: '卤键', metal: '配位'};
  const ROLE_NAME = {donor: '供体', acceptor: '受体', cysteine: '半胱氨酸硫'};
  const point = (cx, cy, x, y) => [(cx + x).toFixed(1), (cy + y).toFixed(1)];
  // LigPlot+ hydrophobic contact: an arc with short spokes on the side facing the partner.
  // px, py and qx, qy are page coordinates of the labelled residue and of its ligand atom.
  function eyelash(px, py, qx, qy, radius, span, count, kind) {
    const facing = Math.atan2(qy - py, qx - px), parts = [];
    const at = (a, r = radius) => [ (px + r * Math.cos(a)).toFixed(1), (py + r * Math.sin(a)).toFixed(1) ];
    const [sx, sy] = at(facing + span), [ex, ey] = at(facing - span);
    parts.push(`<path class="lp-hydro${kind ? ' ' + kind : ''}" d="M${sx} ${sy}A${radius} ${radius} 0 0 0 ${ex} ${ey}"/>`);
    for (let k = 0; k < count; k++) {
      const a = facing - span + 2 * span * k / (count - 1), [ax, ay] = at(a), [bx, by] = at(a, radius - 4);
      parts.push(`<line class="lp-hydro" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/>`);
    }
    return parts.join('');
  }
  function plotHtml(row) {
    const d = window.FoldspaceLigandPlot.diagram(row, {bonds: window.FoldspaceLigand.ligandBonds(row.own)}), cx = d.width / 2, cy = d.height / 2, ion = d.atoms.length === 1;
    const at = i => point(cx, cy, d.atoms[i]?.x ?? 0, d.atoms[i]?.y ?? 0), parts = [], lashed = new Set();
    d.bonds.forEach(([i, j]) => { const [x1, y1] = at(i), [x2, y2] = at(j); parts.push(`<line class="lp-bond" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`); });
    d.atoms.forEach((atom, i) => {
      const [x, y] = at(i), ink = INK_OF[atom.element] || 'var(--ink)', r = ion ? 9 : atom.element === 'C' ? 2.4 : 6.5;
      parts.push(`<circle class="lp-atom" cx="${x}" cy="${y}" r="${r}" style="stroke:${ink}" data-atom="${escapeHTML(row.own[i].name)}"/>${atom.element === 'C' && !ion ? '' : `<text class="lp-letter" x="${x}" y="${y}" fill="${ink}">${escapeHTML(ion ? row.resn : atom.element)}</text>`}`);
    });
    d.links.forEach(link => {
      const residue = d.residues.find(item => item.index === link.residue), [ax, ay] = at(link.atom), [rx, ry] = point(cx, cy, residue.x, residue.y);
      const dx = rx - ax, dy = ry - ay, length = Math.hypot(dx, dy) || 1, ux = dx / length, uy = dy / length;
      const end = 24, item = residue.items.find(i => i.kind === link.kind && i.atom === link.atom);
      if (link.kind === 'hydrophobic') {
        if (!lashed.has(link.residue)) { parts.push(`<circle class="lp-hit" style="pointer-events:all;stroke-width:0" role="button" tabindex="0" data-hit="${escapeHTML(residue.label)}" aria-label="${escapeHTML(`疏水接触，${residue.label}：在 3D 视图中聚焦配体与这个残基`)}" cx="${+rx}" cy="${+ry}" r="26"/>`, eyelash(+rx, +ry, +ax, +ay, 26, 0.55, 7, 'lp-arc')); lashed.add(link.residue); } // the hit area covers the arc // one arc per residue, one fan per atom pair
        parts.push(eyelash(+ax, +ay, +rx, +ry, 7, 0.45, 5));
        return;
      }
      const [bx, by] = [+rx - ux * end, +ry - uy * end]; // the line stops short of the label
      const what = link.kind === 'hbond' ? `${row.own[link.atom].name} ·· ${item.name} ${link.distance.toFixed(2)} Å（蛋白${ROLE_NAME[item.role]}）` : `${row.own[link.atom].name} ·· ${item.name || ''} ${link.distance.toFixed(2)} Å ${TAG[link.kind]}`;
      parts.push(`<line class="lp-hit" role="button" tabindex="0" data-hit="${escapeHTML(residue.label)}" aria-label="${escapeHTML(`${what}，${residue.label}：在 3D 视图中聚焦配体与这个残基`)}" x1="${ax}" y1="${ay}" x2="${rx}" y2="${ry}"/>`); // the hit area: wider than the line, reaching the label
      parts.push(`<line class="lp-link lp-${link.kind}" data-plot-link="${link.kind}" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"><title>${escapeHTML(what)}</title></line>`);
    });
    d.residues.forEach(residue => {
      const [x, y] = point(cx, cy, residue.x, residue.y), side = Math.cos(residue.angle), sine = Math.sin(residue.angle);
      const anchor = side > 0.35 ? 'start' : side < -0.35 ? 'end' : 'middle', dy = sine > 0.35 ? -10 : sine < -0.35 ? 16 : 4;
      const tags = residue.kinds.filter(kind => TAG[kind] || kind === 'hbond' && residue.kinds.some(k => TAG[k])).map(kind => TAG[kind] || '氢键');
      const names = residue.kinds.map(kind => kind === 'hbond' ? '氢键' : TAG[kind]).filter(Boolean).join('、');
      parts.push(`<text class="lp-residue" role="button" tabindex="0" data-plot-residue="${escapeHTML(residue.label)}" data-kind="${residue.kind}" aria-label="${escapeHTML(`${residue.label}（${names}）：在 3D 视图中聚焦配体与这个残基`)}" x="${x}" y="${(+y + dy).toFixed(1)}" text-anchor="${anchor}">${escapeHTML(residue.label)}${tags.length ? `<tspan class="lp-kind" dx="5">${tags.join(' · ')}</tspan>` : ''}</text>`);
    });
    const caption = `${row.resn} ${row.chain}${row.resi} 的二维相互作用图：${d.atoms.length === 1 ? '离子画成一个点，虚线为到各结合原子的配位' : '配体按自身最佳平面投影，虚线为氢键候选，弧线为疏水接触'}，数值为原子间距（Å）。${d.omitted ? `另有 ${d.omitted} 个结合残基未画出。` : ''}`;
    return `<svg viewBox="0 0 ${d.width} ${d.height}" role="group" aria-label="${escapeHTML(caption)}">${parts.join('')}</svg><figcaption>${escapeHTML(caption)}</figcaption><p id="ligand-plot-status" class="subtle" role="status"></p><button type="button" class="text-button" id="ligand-plot-download">下载 SVG</button>`;
  }
  function drawPlot() {
    const figure = document.getElementById('ligand-plot');
    if (!figure) return;
    const entry = cache.get(currentUrl()), row = entry?.status === 'done' ? entry.result.rows[active.index] : null;
    if (!row || active.url !== currentUrl() || active.index === null) { figure.hidden = true; figure.replaceChildren(); return; }
    figure.innerHTML = plotHtml(row);
    figure.hidden = false;
    syncPlot();
  }
  // Focusing one residue of the picture, by the rigid-unit card's rule: zoomTo on the ligand
  // and the residue, the view from before the first focus put back when the same label is
  // activated again. Interactive diagrams (Protein Imager, Mol* selections) keep the 2D
  // picture and the 3D scene on the same residue this way.
  const focus = {key: null}; // the focused residue's "chain|resi"
  let savedView = null;
  function syncPlot() {
    document.querySelectorAll('#ligand-plot [data-plot-residue], #ligand-plot .lp-hit').forEach(el => {
      const label = el.dataset.plotResidue || el.dataset.hit, on = label === focus.label && focus.key !== null;
      el.setAttribute('title', on ? '再次点击恢复原来的视角' : '在 3D 视图中聚焦配体与这个残基');
      if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    });
    state.ligandFocus = focus.key;
  }
  function focusResidue(label) {
    const viewer = state.viewer, entry = cache.get(currentUrl()), row = entry?.status === 'done' ? entry.result.rows[active.index] : null;
    const status = document.querySelector('#ligand-plot-status');
    if (!viewer || !row || active.url !== currentUrl() || active.index === null) return;
    if (viewerModelInfo().index > 0) { if (status) status.textContent = '当前显示的不是排名第一的模型：点击只在排名第一的模型上聚焦'; return; }
    const core = window.FoldspaceLigandPlot, d = core.diagram(row, {bonds: window.FoldspaceLigand.ligandBonds(row.own)});
    const residue = d.residues.find(item => item.label === label);
    if (!residue) return;
    const same = focus.label === residue.label;
    if (same) {
      focus.key = null; focus.label = null;
      if (savedView) viewer.setView(savedView); else viewer.zoomTo();
    } else {
      const [chain, number] = residue.key.split('|'), ligandChain = row.chain, ligandNumber = Number(row.resi);
      const sel = {predicate: atom => {
        const c = String(atom.chain || 'A');
        return c === chain ? atom.resi === +number : c === ligandChain && atom.resi === ligandNumber;
      }};
      if (!(viewer.selectedAtoms?.(sel) || []).length) { if (status) status.textContent = '这个残基或配体不在当前显示的模型里，无法聚焦'; return; } // never zoom to an empty selection
      if (focus.key === null) savedView = viewer.getView();
      focus.key = residue.key; focus.label = residue.label;
      viewer.zoomTo(sel);
    }
    focus.viewer = viewer;
    viewer.render();
    if (status) status.textContent = '';
    syncPlot();
  }
  function activateResidue(event) {
    const el = event.target.closest('#ligand-plot [data-plot-residue], #ligand-plot .lp-hit');
    if (el) focusResidue(el.dataset.plotResidue || el.dataset.hit);
  }
  // Download, as the viewer's snapshot button exports the 3D scene. The picture is styled by
  // the page style sheet (custom properties included), so a file that is opened elsewhere
  // needs every drawn element's colours and fonts written into it.
  const CARRIED = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'paint-order'];
  function exportSvg() {
    const figure = document.getElementById('ligand-plot'), source = figure?.querySelector('svg');
    if (!source || figure.hidden) return;
    const copy = source.cloneNode(true), live = source.querySelectorAll('*'), saved = copy.querySelectorAll('*');
    const tokens = getComputedStyle(document.documentElement); // Chrome keeps fill: var(--teal) unresolved in computed style
    const resolve = value => value.replace(/var\((--[\w-]+)\)/g, (match, name) => tokens.getPropertyValue(name).trim() || match);
    live.forEach((el, i) => {
      const style = getComputedStyle(el);
      saved[i].setAttribute('style', `${CARRIED.map(name => `${name}:${resolve(style.getPropertyValue(name))}`).join(';')}`);
    });
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', source.viewBox.baseVal.width); copy.setAttribute('height', source.viewBox.baseVal.height);
    copy.querySelectorAll('.lp-hit').forEach(el => el.remove()); // hit areas are invisible on the page only
    const back = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); // the card behind the picture
    back.setAttribute('width', copy.getAttribute('width')); back.setAttribute('height', copy.getAttribute('height'));
    back.setAttribute('style', `fill:${resolve('var(--white)')};stroke:${resolve('var(--line)')}`);
    copy.prepend(back);
    const row = cache.get(currentUrl())?.result.rows[active.index];
    downloadBlob(new Blob([new XMLSerializer().serializeToString(copy)], {type: 'image/svg+xml'}), `${state.job?.name ? `${state.job.name}-` : ''}${row.resn}-${row.chain}${row.resi}.svg`);
  }
  function setActive(index) {
    if (active.index !== index || active.url !== currentUrl()) { focus.key = null; focus.label = null; savedView = null; }
    active.url = currentUrl(); active.index = index;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
  }
  function syncRows() {
    document.querySelectorAll('#ligand-matrix tbody tr[data-ligand]').forEach(tr => {
      if (+tr.dataset.ligand === active.index) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
    });
    drawPlot();
  }
  function pick(index) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done' || !entry.result.rows[index]) return;
    setActive(active.url === currentUrl() && active.index === index ? null : index); // same number in another structure is another ligand
    syncRows();
  }
  // The range is one setting for the whole page: it is kept while jobs change.
  let cutoff = window.FoldspaceLigand.CUTOFF;
  function setChanged(value) {
    const entry = cache.get(currentUrl());
    if (!entry || entry.status !== 'done') return;
    cutoff = value;
    entry.result = window.FoldspaceLigand.compute(entry.atoms, {cutoff});
    if (active.index !== null && !entry.result.rows[active.index]) setActive(null);
    renderMain();
    syncRows();
  }
  function bind() {
    document.querySelector('#ligand-run')?.addEventListener('click', run);
    document.querySelector('#ligand-plot')?.addEventListener('click', event => { if (event.target.closest('#ligand-plot-download')) exportSvg(); });
    // Keyboard users reach a residue label by Tab and press Enter or Space; Space must not scroll the page.
    document.querySelector('#ligand-plot')?.addEventListener('click', activateResidue);
    document.querySelector('#ligand-plot')?.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!event.target.closest('#ligand-plot [data-plot-residue], #ligand-plot .lp-hit')) return;
      event.preventDefault();
      activateResidue(event);
    });
    document.querySelector('#ligand-clear')?.addEventListener('click', () => { setActive(null); syncRows(); });
    document.querySelector('#ligand-cutoff')?.addEventListener('change', event => {
      const value = Number(event.target.value);
      if (Number.isFinite(value) && value >= 2 && value <= 10) setChanged(value); else event.target.value = fixed(cutoff, 1);
    });
    document.querySelectorAll('#ligand-matrix tbody tr[data-ligand]').forEach(tr => {
      tr.addEventListener('click', () => pick(+tr.dataset.ligand));
      tr.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pick(+tr.dataset.ligand);
      });
    });
  }
  // The overview card computes every analysis at once and hands the results to this card.
  const seed = (url, result, atoms) => cache.set(url, {status: 'done', result, atoms});
  window.Ligands = {render, bind, redraw, seed};
})();
