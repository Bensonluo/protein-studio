/* Contact-map card: per chain residue-residue contacts computed on request in
   the browser from the structure file, cached per structure, drawn as a
   symmetric map. Clicking a contact shows its two residues in the 3D viewer.
   The definition lives in contact-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // structure URL -> {status:'busy'|'done'|'error', ...}
  const SIZE = 260, MAX_MAPS = 4; // map edge in px; chains drawn
  // Range is ordinal, so one hue in three steps: light for the nearest pairs.
  const COLORS = {short: '#c0caee', medium: '#7487e3', long: '#3b5bdb'};
  const LABELS = {short: '短程（间隔 6–11）', medium: '中程（12–23）', long: '长程（24 及以上）'};
  const COLOR = '#e8590c'; // highlight color, distinct from the map's blue
  const ui = {url: null, chain: null, contact: null}; // highlighted contact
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
    ui.url = null; ui.chain = null; ui.contact = null;
    cache.set(url, {status: 'busy'});
    renderMain();
    try {
      const text = await fetchText(url);
      const atoms = window.FoldspaceContact.parseAtoms(text, sniffFormat(text));
      if (!atoms.length) throw new Error('结构文件中没有可分析的标准氨基酸原子（需要 Cα）。');
      cache.set(url, {status: 'done', result: window.FoldspaceContact.compute(atoms)});
    } catch (error) {
      cache.set(url, {status: 'error', message: error?.message || '接触图计算失败'});
    }
    renderMain();
  }
  const active = () => ui.url === currentUrl() ? ui.contact : null;
  const isActive = index => active() && ui.chain === index;

  const heading = () => `<div class="panel-heading"><h3>${icon('grid')}接触图</h3><span class="subtle">CASP 接触定义 · 8 Å</span></div>`;
  function noteHtml() {
    return '<p class="ib-note">按 CASP 的接触定义：两个残基的 Cβ（甘氨酸用 Cα）距离小于 8 Å 即为接触。序列上相隔不到 6 个位置的残基对不计，它们多来自二级结构内部；其余分为短程（间隔 6–11）、中程（12–23）和长程（24 及以上）。每条链单独作图，只画链内接触，取第一条模型；甘氨酸缺少 Cβ 时同样用 Cα，缺少 Cα 的残基不参与。点击图上的点，会在 3D 视图标出这对残基。图下的「平均间隔」是这些接触的残基序号差的平均值，「长程」是长程接触所占比例；它们描述的是上面这套接触，不是文献里的接触序（contact order，按重原子 6 Å 以内的全部残基对计算）。</p>';
  }
  function legendHtml() {
    return `<div class="ct-legend">${['short', 'medium', 'long'].map(range => `<span><i style="background:${COLORS[range]}"></i>${LABELS[range]}</span>`).join('')}</div>`;
  }
  // One symmetric map: every contact drawn at (i, j) and (j, i).
  function mapHtml(chain, index) {
    const id = index ? `contact-map-${index + 1}` : 'contact-map';
    const cell = SIZE / chain.residues, width = Math.max(cell * 0.92, 1.2);
    const row = new Map(chain.numbers.map((number, k) => [number, k])); // residue number -> map row
    // Every contact is a filled square, drawn at (i, j) and mirrored at (j, i).
    const square = (i, j) => `M${((i + 0.5) * cell - width / 2).toFixed(2)} ${((j + 0.5) * cell - width / 2).toFixed(2)}h${width.toFixed(2)}v${width.toFixed(2)}h-${width.toFixed(2)}z`;
    const paths = ['short', 'medium', 'long'].map(range => {
      const points = chain.contacts.filter(([a, b]) => window.FoldspaceContact.RANGE(b - a) === range)
        .flatMap(([a, b]) => [square(row.get(a), row.get(b)), square(row.get(b), row.get(a))]);
      return `<path data-range="${range}" d="${points.join('')}" fill="${COLORS[range]}"/>`;
    });
    const last = chain.numbers[chain.numbers.length - 1];
    return `<figure class="ct-map"><svg id="${id}" data-chain="${index}" data-residues="${chain.residues}" data-first="${chain.numbers[0]}" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="链 ${escapeHTML(chain.chain)} 的接触图，横纵坐标为残基序号 ${escapeHTML(String(chain.numbers[0]))} 到 ${escapeHTML(String(last))}"><rect width="${SIZE}" height="${SIZE}"/>${paths.join('')}</svg><figcaption>链 ${escapeHTML(chain.chain)} · ${chain.residues} 个残基 · ${chain.numbers[0]}–${escapeHTML(String(last))}${chain.meanSeparation === null ? '' : ` · 平均间隔 ${chain.meanSeparation.toFixed(1)} · 长程 ${Math.round(chain.longFraction * 100)}%`}</figcaption></figure>`;
  }
  function mapsHtml(result) {
    const drawn = result.chains.filter(chain => !chain.skipped);
    if (!drawn.length) return '<p class="ib-note" role="status">没有可作图的链。</p>';
    const shown = drawn.slice(0, MAX_MAPS);
    const extra = drawn.length > MAX_MAPS ? `<p class="ib-note">链超过 ${MAX_MAPS} 条（共 ${drawn.length} 条），只画前 ${MAX_MAPS} 条。</p>` : '';
    const skipped = result.chains.filter(chain => chain.skipped).map(chain => escapeHTML(chain.chain));
    const tooLong = skipped.length ? `<p class="ib-note">链 ${skipped.join('、')} 超过 ${window.FoldspaceContact.MAX_CHAIN_RESIDUES} 个残基，未作图。</p>` : '';
    return `<div class="ct-maps">${shown.map((chain, k) => mapHtml(chain, result.chains.indexOf(chain))).join('')}</div>${extra}${tooLong}${legendHtml()}`;
  }
  function toolsHtml() {
    return `<div class="ib-tools"><span id="contact-picked" class="subtle" role="status"></span><button type="button" class="text-button" id="contact-clear">清除标注</button></div>`;
  }
  function render(job) {
    if (!eligible(job)) return '';
    const card = body => `<section class="panel contact-card" id="contact-card">${heading()}${body}</section>`;
    const entry = cache.get(currentUrl());
    if (!entry) return card(`<button type="button" class="text-button" id="contact-run">计算接触图</button>`);
    if (entry.status === 'busy') return card(`<p class="ib-note" role="status">正在计算接触图…</p><button type="button" class="text-button" id="contact-run" disabled>计算中…</button>`);
    if (entry.status === 'error') return card(`<p class="ib-error" id="contact-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="contact-run">重试</button>`);
    const {result} = entry, sum = range => result.chains.reduce((total, chain) => total + chain[range], 0);
    const stats = `<div class="ib-stats"><dl><div data-stat="total"><dt>接触数</dt><dd><b>${result.total}</b></dd></div><div data-stat="short"><dt>短程</dt><dd><b>${sum('short')}</b></dd></div><div data-stat="medium"><dt>中程</dt><dd><b>${sum('medium')}</b></dd></div><div data-stat="long"><dt>长程</dt><dd><b>${sum('long')}</b></dd></div></dl></div>`;
    return card(`${stats}${mapsHtml(result)}${toolsHtml()}${noteHtml()}`);
  }
  function pickedText() {
    const contact = active();
    if (!contact) return '';
    const chain = cache.get(currentUrl()).result.chains[ui.chain];
    const [a, b] = contact;
    return `链 ${chain.chain} 残基 ${a} · ${b} · ${LABELS[window.FoldspaceContact.RANGE(b - a)]}`;
  }
  function sync() {
    const label = document.querySelector('#contact-picked');
    if (label) label.textContent = pickedText();
  }
  // Highlights are imperative styles: cleared and redrawn whenever the
  // viewer reloads or is restyled, like the other card highlights.
  function redraw() {
    const viewer = state.viewer, entry = cache.get(currentUrl());
    state.contactMarked = 0;
    if (!viewer || entry?.status !== 'done') return;
    const contact = active();
    if (contact) {
      const chain = entry.result.chains[ui.chain];
      contact.forEach(resi => {
        viewer.setStyle({model:0, chain:chain.chain, resi}, {...state.baseStyle, stick:{radius:.18, color:COLOR}, sphere:{scale:.22, color:COLOR}});
        state.contactMarked += 1;
      });
    }
    viewer.render();
  }
  function setContact(contact) {
    if (contact) { ui.url = currentUrl(); ui.chain = +document.getElementById('contact-map').dataset.chain; }
    ui.contact = contact;
    if (state.viewer) applyViewerStyle(); // restyles the structure, then re-applies the highlight
    sync();
  }
  // The contact whose cell is nearest to the click, within two cells.
  function nearest(chain, x, y) {
    const cell = SIZE / chain.residues, row = Math.floor(y / cell), column = Math.floor(x / cell);
    const at = new Map(chain.numbers.map((number, k) => [number, k]));
    let best = null, bestDistance = Infinity;
    chain.contacts.forEach(([i, j]) => [[i, j], [j, i]].forEach(([a, b]) => {
      const distance = Math.hypot(at.get(a) - column, at.get(b) - row);
      if (distance < bestDistance) { bestDistance = distance; best = [i, j]; }
    }));
    return bestDistance <= 2 ? best : null;
  }
  function bind() {
    document.querySelector('#contact-run')?.addEventListener('click', run);
    document.querySelector('#contact-clear')?.addEventListener('click', () => setContact(null));
    document.getElementById('contact-map')?.addEventListener('click', event => {
      const map = document.getElementById('contact-map'), box = map.getBoundingClientRect();
      const x = (event.clientX - box.left) * SIZE / box.width, y = (event.clientY - box.top) * SIZE / box.height;
      const found = nearest(cache.get(currentUrl()).result.chains[+map.dataset.chain], x, y);
      setContact(found && isActive(+map.dataset.chain) && String(found) === String(ui.contact) ? null : found);
    });
  }
  window.Contact = {render, bind, redraw};
})();
