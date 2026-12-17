/* Sample-agreement card: how much the ranked samples of one job agree with
   each other. AlphaFold 3 reports its single top-confidence sample out of
   several diffusion samples (Abramson et al. 2024); this card keeps the whole
   set visible — pairwise Cα RMSD / TM-score matrix, medoid and outlier
   roles, per-chain drift and per-residue RMSF — so a confident-looking
   top rank can be read against the spread it came from. Results are
   computed on request in the browser, cached per job and never written back
   to the job. All math lives in sample-agreement-core.js. */
(function () {
  'use strict';
  const cache = new Map(); // job id -> {status:'busy'|'done'|'error', ...}
  const ui = {view: 'rmsd'};
  // Categorical palette validated for the white panel surface (fixed order,
  // never cycled): more than eight chains fold into gray.
  const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const OTHER = '#8a9599';
  const INK = '#0b1416', GRID = '#e3e9e5';
  const RMSD_EDGES = ['0–1 Å', '5–6 Å', '≥ 9 Å'], TM_EDGES = ['0.95–1.00', '0.70–0.75', '≤ 0.55'];
  const READOUT_IDLE = '将指针移到曲线上，或聚焦图表后用方向键查看单个残基';
  const rmsdStep = value => Math.min(9, Math.max(0, Math.floor(value)));
  // TM-score lives in 0–1 and ranked samples cluster in its upper half, so
  // one step spans 0.05 of (1 - TM).
  const tmStep = value => Math.min(9, Math.max(0, Math.floor((1 - value) * 20)));
  const fixed = (value, digits) => (Number.isFinite(value) ? value : 0).toFixed(digits);
  const sampleLabel = result => index => `采样 ${result.samples[index].rank}`;
  const stepOf = (pair, view) => (view === 'tm' ? tmStep(pair.tm) : rmsdStep(pair.rmsd));
  const textOf = (pair, view) => (view === 'tm' ? fixed(pair.tm, 3) : fixed(pair.rmsd, 2));
  const unitOf = view => (view === 'tm' ? 'TM-score' : 'RMSD');

  function modelSources(job, models, api) {
    const total = models.length;
    return {total, kept: models.slice(0, api.MAX_SAMPLES), capped: total > api.MAX_SAMPLES};
  }
  function sniffFormat(text) {
    return /(^|\n)data_/.test(text) && /_atom_site\./.test(text) ? 'cif' : 'pdb';
  }
  async function fetchText(url) {
    let response;
    try { response = await fetch(appUrl(url)); } catch { throw new Error('结构文件读取失败'); }
    if (!response.ok) throw new Error('结构文件读取失败');
    return response.text();
  }
  function toSample(model, job, index) {
    return url => {
      const {map, bad} = parseStructureCas(url, sniffFormat(url));
      if (bad.size) throw new Error(`结构 Cα 不唯一（${bad.size} 个残基出现多个 Cα）`);
      const keys = [...map.keys()];
      return {
        name: `采样 ${model.rank || index + 1}`, rank: model.rank || index + 1,
        coords: keys.map(key => map.get(key)), chains: keys.map(key => key.split('|')[0]), keys,
      };
    };
  }
  // One sample's structure: its own artifact, else the job structure.
  function structureUrl(model, job) {
    return model?.structureUrl || job.result?.structureUrl || `/api/jobs/${encodeURIComponent(job.id)}/structure`;
  }
  async function analyze(job, models) {
    const api = window.FoldspaceSampleAgreement;
    const {kept, total, capped} = modelSources(job, models, api);
    const texts = await Promise.all(kept.map(model => fetchText(structureUrl(model, job))));
    const samples = texts.map((text, i) => toSample(kept[i], job, i)(text));
    const result = api.compute(samples);
    return {status: 'done', result, total, capped, samples};

  }
  async function run(job) {
    cache.set(job.id, {status: 'busy'});
    renderMain();
    try {
      cache.set(job.id, await analyze(job, job.result?.rankedModels || []));
    } catch (error) {
      cache.set(job.id, {status: 'error', message: error?.message || '采样一致性计算失败'});
    }
    renderMain();
  }

  function rampHtml(view) {
    const edges = view === 'tm' ? TM_EDGES : RMSD_EDGES;
    return `<div class="sa-ramp-row"><span class="sa-ramp-label">${unitOf(view)}</span><span class="sa-ramp">${Array.from({length: 10}, (_, k) => `<i class="sa-t${k}"></i>`).join('')}</span></div><div class="sa-ramp-edges">${edges.map(edge => `<span>${edge}</span>`).join('')}</div>`;
  }
  // The pair record of cells (i, j) and (j, i); the diagonal is identity.
  function pairOf(result, i, j) {
    return i === j ? {rmsd: 0, tm: 1} : result.pairs.find(p => (p.i === i && p.j === j) || (p.i === j && p.j === i));
  }
  function pairTitle(result, i, j) {
    const pair = pairOf(result, i, j);
    const label = sampleLabel(result);
    return `${i === j ? `${label(i)} 自身` : `${label(i)} ↔ ${label(j)}`}：RMSD ${fixed(pair.rmsd, 2)} Å，TM-score ${fixed(pair.tm, 3)}`;
  }
  function cellHtml(result, i, j) {
    const diagonal = i === j;
    const pair = pairOf(result, i, j);
    return `<td data-i="${i}" data-j="${j}" class="sample-agreement-cell ${diagonal ? 'sa-diag sa-t0' : `sa-t${stepOf(pair, ui.view)}`}" title="${escapeHTML(pairTitle(result, i, j))}">${diagonal ? '—' : textOf(pair, ui.view)}</td>`;
  }
  function roleText(sample) {
    return sample.role === 'medoid' ? '系综中心' : sample.role === 'outlier' ? '偏离样本' : '';
  }
  function matrixHtml(result, current) {
    const label = sampleLabel(result);
    const head = `<tr><th scope="col">采样</th>${result.samples.map((sample, j) => `<th scope="col" title="${escapeHTML(label(j))}">${escapeHTML(String(sample.rank))}</th>`).join('')}</tr>`;
    const rows = result.samples.map((sample, i) => {
      const role = roleText(sample), isCurrent = i === current;
      const pick = `<button type="button" class="sa-pick" data-pick="${i}" title="在 3D 视图中查看${label(i)}${role ? `（${role}）` : ''}"${isCurrent ? ' aria-current="true"' : ''}>${escapeHTML(String(sample.rank))}</button>`;
      const drift = `对其他采样的平均 RMSD ${fixed(sample.meanRmsd, 2)} Å，平均 TM-score ${fixed(sample.meanTm, 3)}`;
      return `<tr data-sample="${i}"><th scope="row" title="${escapeHTML(drift)}">${pick}<span class="sa-role">${role}</span></th>${result.samples.map((_, j) => cellHtml(result, i, j)).join('')}</tr>`;
    }).join('');
    return `<div class="sa-matrix-wrap"><table id="sample-agreement-matrix"><caption class="sa-caption">每格：一对采样的 ${unitOf(ui.view)}（叠合后，全部 ${result.length} 个 Cα）</caption><thead>${head}</thead><tbody>${rows}</tbody></table></div>${rampHtml(ui.view)}`;
  }
  function statHtml(key, name, value, unit) {
    return `<div data-stat="${key}"><dt>${name}</dt><dd><b>${value}</b>${unit ? ` ${unit}` : ''}</dd></div>`;
  }
  function chainTableHtml(result) {
    const rows = result.chains.map(id => `<tr data-chain="${escapeHTML(id)}"><th scope="row">${escapeHTML(id)}</th><td data-field="rmsd">${fixed(result.chainMeanRmsd[id], 2)}</td><td data-field="rmsf">${fixed(result.chainMeanRmsf[id], 2)}</td></tr>`).join('');
    return `<table class="sa-chains"><caption class="sa-caption">按链（叠合后相对其他采样的平均位移 / 系综平均结构上的 RMSF，Å）</caption><thead><tr><th scope="col">链</th><th scope="col">链 RMSD</th><th scope="col">RMSF</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function verdictHtml(result) {
    const label = sampleLabel(result);
    const roles = [];
    if (result.medoid !== null) roles.push(`${label(result.medoid)}为系综中心（到其他采样的平均 RMSD 最小）`);
    if (result.outlier !== null) roles.push(`${label(result.outlier)}为偏离样本（平均 RMSD 明显最大）`);
    return `<p class="sa-verdict">${result.count} 个采样两两 Cα RMSD 均值 ${fixed(result.meanRmsd, 2)} Å、最大 ${fixed(result.maxRmsd, 2)} Å；TM-score 均值 ${fixed(result.meanTm, 3)}、最小 ${fixed(result.minTm, 3)}。${roles.length ? `${roles.join('，')}。` : ''}</p>`;
  }

  // RMSF by residue: one line per chain, crosshair readout, value ticks.
  function chainColor(result, chain) {
    const index = result.chains.indexOf(chain);
    return index < HUES.length ? HUES[index] : OTHER;
  }
  function niceCeiling(value) {
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(value, 1e-6)));
    return [1, 2, 5, 10].map(m => m * magnitude).find(candidate => candidate >= value) || magnitude;
  }
  function chartFrame(result) {
    const W = 640, H = 200, left = 46, right = 14, top = 16, bottom = 30;
    return {W, H, left, right, top, bottom, x0: left, x1: W - right, base: H - bottom, ceiling: niceCeiling(Math.max(...result.rmsf) || 1), step: Math.max(1, Math.ceil((result.length - 1) / 4))};
  }
  function rmsfChartHtml(result) {
    const f = chartFrame(result);
    const x = i => f.x0 + (f.x1 - f.x0) * i / Math.max(1, result.length - 1);
    const y = value => f.base - (f.base - f.top) * value / f.ceiling;
    const runs = [];
    result.residues.forEach((residue, i) => {
      const last = runs[runs.length - 1];
      if (last && last.chain === residue.chain) last.indices.push(i); else runs.push({chain: residue.chain, indices: [i]});
    });
    const lines = runs.map(run => `<path class="sa-series" data-chain="${escapeHTML(run.chain)}" d="${run.indices.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(result.rmsf[i]).toFixed(1)}`).join(' ')}" stroke="${chainColor(result, run.chain)}"/>`).join('');
    const grid = [0, 0.5, 1].map(fraction => `<line class="sa-grid" x1="${f.left}" x2="${f.x1}" y1="${y(f.ceiling * fraction).toFixed(1)}" y2="${y(f.ceiling * fraction).toFixed(1)}"/><text class="sa-ytick" x="${f.left - 6}" y="${(y(f.ceiling * fraction) + 3.5).toFixed(1)}">${(f.ceiling * fraction).toFixed(1)}</text>`).join('');
    const ticks = [];
    for (let i = 0; i < result.length - 1; i += f.step) ticks.push(`<line class="sa-grid" x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${f.base}" y2="${f.base + 4}"/><text class="sa-tick" x="${x(i).toFixed(1)}" y="${f.base + 17}">${i}</text>`);
    const legend = result.chains.map(id => `<span class="sa-legend-item"><i style="background:${chainColor(result, id)}"></i>链 ${escapeHTML(id)}</span>`).join('');
    return `<svg id="sample-agreement-rmsf" viewBox="0 0 ${f.W} ${f.H}" data-x0="${f.x0}" data-x1="${f.x1}" data-n="${result.length}" role="img" tabindex="0" aria-label="各链残基 RMSF（Å），Cα 序号起点 0，共 ${result.length} 个残基；数值见下方数据表">${grid}${ticks}${lines}<line class="sa-crosshair" x1="${f.x0}" x2="${f.x0}" y1="${f.top}" y2="${f.base}" visibility="hidden"/><text class="sa-axis" x="${(f.left + f.x1) / 2}" y="${f.H - 5}">Cα 序号</text><text class="sa-axis" x="12" y="${(f.top + f.base) / 2}" transform="rotate(-90 12 ${(f.top + f.base) / 2})">RMSF (Å)</text></svg><div id="sample-agreement-legend">${legend}<span class="sa-legend-note">RMSF：各链相对系综平均结构的每残基涨落</span></div><p id="sample-agreement-readout" aria-live="polite">${READOUT_IDLE}</p>`;
  }
  function twinHtml(result) {
    const label = sampleLabel(result);
    const pairs = result.pairs.map(pair => `<tr><th scope="row">${escapeHTML(label(pair.i))} ↔ ${escapeHTML(label(pair.j))}</th><td>${fixed(pair.rmsd, 2)}</td><td>${fixed(pair.tm, 3)}</td>${result.chains.map(id => `<td>${fixed(pair.chainRmsd[id], 2)}</td>`).join('')}</tr>`).join('');
    const residues = result.residues.map(r => `<tr><th scope="row">${escapeHTML(r.key)}</th><td>${escapeHTML(r.chain)}</td><td>${fixed(r.rmsf, 2)}</td></tr>`).join('');
    return `<details class="sample-agreement-table"><summary>数据表：${result.pairs.length} 个采样对、${result.length} 个残基</summary><table class="sa-twin"><caption class="sa-caption">采样对：RMSD（Å）、TM-score、各链 RMSD（Å）</caption><thead><tr><th scope="col">采样对</th><th scope="col">RMSD</th><th scope="col">TM-score</th>${result.chains.map(id => `<th scope="col">链 ${escapeHTML(id)}</th>`).join('')}</tr></thead><tbody>${pairs}</tbody></table><table class="sa-twin"><caption class="sa-caption">残基：系综平均结构上的 RMSF（Å）</caption><thead><tr><th scope="col">残基</th><th scope="col">链</th><th scope="col">RMSF</th></tr></thead><tbody>${residues}</tbody></table></details>`;
  }
  function toggleHtml() {
    return `<div class="sa-tools"><div class="sa-toggle" role="group" aria-label="矩阵显示的量"><button type="button" data-view="rmsd" aria-pressed="${ui.view === 'rmsd'}">RMSD</button><button type="button" data-view="tm" aria-pressed="${ui.view === 'tm'}">TM-score</button></div><span class="sa-caption">行首编号切换 3D 视图中的采样</span><button type="button" class="text-button" id="sample-agreement-overlay" aria-pressed="${overlayFor()?.jobId===state.job?.id}" title="把其他采样叠合到当前显示的采样上，只显示 Cα">叠合显示全部采样</button></div>`;
  }
  function noteHtml(entry) {
    return `<p class="sa-note">TM-score 取值 0–1，1 表示拓扑一致、0 表示不一致；按 Zhang & Skolnick (2004) 的搜索式结构叠合计算。${entry.capped ? `仅分析排名前 ${entry.result.count} 个采样（共 ${entry.total} 个）。` : ''}${overlayFor()?'叠合显示：灰色小球为其他采样的 Cα，橙色为偏离样本；始终以当前显示的采样为叠合基准。':''}</p>`;
  }
  function heading(count) {
    return `<div class="panel-heading"><h3>${icon('grid')}采样一致性</h3><span class="subtle">RMSD / TM-score</span></div>`;
  }
  function render(job) {
    const models = job?.result?.rankedModels;
    if (job?.status !== 'completed' || !Array.isArray(models) || models.length < 2) return '';
    const entry = cache.get(job.id);
    if (!entry) return `<section class="panel sample-agreement-card" id="sample-agreement-card">${heading()}<p class="sa-note">${models.length} 个采样：两两叠合比较 Cα RMSD 与 TM-score，标出系综中心与偏离样本。</p><button type="button" class="text-button" id="sample-agreement-run">计算采样一致性</button></section>`;
    if (entry.status === 'busy') return `<section class="panel sample-agreement-card" id="sample-agreement-card">${heading()}<p class="sa-note" role="status">正在读取并比较 ${Math.min(models.length, 20)} 个采样…</p><button type="button" class="text-button" id="sample-agreement-run" disabled>计算中…</button></section>`;
    if (entry.status === 'error') return `<section class="panel sample-agreement-card" id="sample-agreement-card">${heading()}<p class="sa-error" id="sample-agreement-error" role="alert">${escapeHTML(entry.message)}</p><button type="button" class="text-button" id="sample-agreement-run">重试</button></section>`;
    const {result} = entry;
    const current = state.modelJobId === job.id ? state.modelIndex : 0;
    return `<section class="panel sample-agreement-card" id="sample-agreement-card">${heading()}<div class="sa-stats"><dl>${statHtml('mean-rmsd', '平均 RMSD', fixed(result.meanRmsd, 2), 'Å')}${statHtml('max-rmsd', '最大 RMSD', fixed(result.maxRmsd, 2), 'Å')}${statHtml('mean-tm', '平均 TM', fixed(result.meanTm, 3))}${statHtml('min-tm', '最小 TM', fixed(result.minTm, 3))}</dl></div>${verdictHtml(result)}${toggleHtml()}${matrixHtml(result, current)}${chainTableHtml(result)}${rmsfChartHtml(result)}${twinHtml(result)}${noteHtml(entry)}</section>`;
  }

  // Swap the matrix values and shading in place so the open state of the
  // table twin and the scroll position survive.
  function applyView(view) {
    const card = document.querySelector('#sample-agreement-card');
    const entry = card && cache.get(state.job?.id);
    if (!entry || entry.status !== 'done') return;
    ui.view = view;
    const {result} = entry;
    card.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    card.querySelectorAll('#sample-agreement-matrix td[data-i]').forEach(td => {
      const {i, j} = td.dataset;
      const pair = pairOf(result, +i, +j);
      td.textContent = +i === +j ? '—' : textOf(pair, view);
      td.className = `sample-agreement-cell ${+i === +j ? 'sa-diag ' : ''}sa-t${stepOf(pair, view)}`;
      td.title = pairTitle(result, +i, +j);
    });
    card.querySelector('.sa-caption').textContent = `每格：一对采样的 ${unitOf(view)}（叠合后，全部 ${result.length} 个 Cα）`;
    const edges = card.querySelector('.sa-ramp-edges');
    edges.innerHTML = (view === 'tm' ? TM_EDGES : RMSD_EDGES).map(edge => `<span>${edge}</span>`).join('');
    card.querySelector('.sa-ramp-label').textContent = unitOf(view);
  }
  function chartApi(svg) {
    const entry = cache.get(state.job?.id);
    if (!svg || !entry || entry.status !== 'done') return null;
    const {result} = entry;
    const x0 = +svg.dataset.x0, x1 = +svg.dataset.x1, width = svg.viewBox.baseVal.width;
    let selected = 0;
    const readout = document.querySelector('#sample-agreement-readout');
    const show = index => {
      const residue = result.residues[index];
      const crosshair = svg.querySelector('.sa-crosshair');
      const position = x0 + (x1 - x0) * index / Math.max(1, result.length - 1);
      crosshair.setAttribute('x1', position); crosshair.setAttribute('x2', position); crosshair.setAttribute('visibility', 'visible');
      readout.innerHTML = `<b>${fixed(residue.rmsf, 2)} Å</b> · ${escapeHTML(residue.key.replace('|', ''))} · 链 ${escapeHTML(residue.chain)} 残基 ${escapeHTML(residue.key.split('|')[1])} · Cα 序号 ${index}`;
    };
    selected = Math.max(0, Math.min(result.length - 1, selected));
    return {result, x0, x1, width, readout, show, get selected() { return selected; }, set selected(index) { selected = index; }};
  }
  function nearest(api, clientX) {
    const rect = document.querySelector('#sample-agreement-rmsf').getBoundingClientRect();
    const viewX = (clientX - rect.left) / rect.width * api.width;
    const tolerance = (api.x1 - api.x0) / Math.max(1, api.result.length - 1) / 2;
    if (viewX < api.x0 - tolerance || viewX > api.x1 + tolerance) return -1;
    return Math.max(0, Math.min(api.result.length - 1, Math.round((viewX - api.x0) / (api.x1 - api.x0) * (api.result.length - 1))));
  }
  function bindChart() {
    const svg = document.querySelector('#sample-agreement-rmsf');
    if (!svg) return;
    const reset = () => {
      const api = chartApi(svg);
      if (!api) return;
      svg.querySelector('.sa-crosshair').setAttribute('visibility', 'hidden');
      api.readout.textContent = READOUT_IDLE;
    };
    svg.addEventListener('mousemove', event => {
      const api = chartApi(svg), index = api ? nearest(api, event.clientX) : -1;
      if (index < 0) reset(); else api.show(index);
    });
    svg.addEventListener('mouseleave', reset);
    svg.addEventListener('focus', () => chartApi(svg)?.show(0));
    svg.addEventListener('blur', reset);
    svg.addEventListener('keydown', event => {
      const api = chartApi(svg);
      const moves = {ArrowRight: Math.min(api.result.length - 1, api.selected + 1), ArrowLeft: Math.max(0, api.selected - 1), Home: 0, End: api.result.length - 1};
      if (!(event.key in moves)) return;
      event.preventDefault();
      api.selected = moves[event.key];
      api.show(api.selected);
    });
  }
  // 3D overlay (ChimeraX `matchmaker #1-5 to #6`: every other model fitted
  // onto one reference, here the displayed sample). Other samples are drawn
  // as Cα beads — gray, the outlier in orange — beside the untouched
  // reference; the transform is the all-Cα least-squares fit of the matrix.
  const BEAD = '#8a9599', OUTLIER = '#f47230';
  const overlayFor = () => (state.sampleOverlay?.jobId===state.job?.id ? state.sampleOverlay : null);
  const beadStyle = (result, index) => ({sphere:{radius:.3, color: result.outlier===index ? OUTLIER : BEAD}}) // small enough to leave the displayed sample visible;
  // The overlay context once the viewer holds the displayed sample: the
  // reference sample's Cα in correspondence order plus a flattener for the others.
  function overlayModels() {
    const overlay = overlayFor(), entry = cache.get(state.job?.id), viewer = state.viewer;
    if (!overlay || entry?.status!=='done' || !viewer || viewer.getModelList().length>1) return null;
    const {result, samples} = entry;
    const flat = index => new Float64Array((result.order ? result.order[index].map(i => samples[index].coords[i]) : samples[index].coords).flat());
    overlay.ref = state.modelIndex; // the overlay always follows the displayed sample
    return {overlay, result, viewer, reference: flat(overlay.ref), flat};
  }
  function overlayAtoms({overlay, result, reference, flat}, index, api) {
    const moved = api.applyInto(new Float64Array(reference.length), flat(index), api.fit(flat(index), reference, null, result.length, 0));
    return result.residues.map((residue, i) => ({elem:'C', x:moved[3*i], y:moved[3*i+1], z:moved[3*i+2], chain:residue.chain, resi:i+1}));
  }
  // Runs after the viewer has loaded the displayed sample.
  function restore() {
    const context = overlayModels();
    if (!context) return;
    const {overlay, result, viewer} = context, api = window.FoldspaceSampleAgreement;
    // Model ids belong to one viewer instance: 3Dmol's getModel() falls back to
    // the last model for an unknown id, so stale ids must never be styled.
    overlay.models = {}; overlay.viewer = viewer;
    result.samples.forEach((sample, index) => {
      if (index===overlay.ref) return;
      const model = viewer.addModel();
      model.addAtoms(overlayAtoms(context, index, api));
      overlay.models[index] = model.getID();
    });
    restyle();
    viewer.render();
  }
  // Runs after every restyle of the viewer, which resets per-model styles.
  function restyle() {
    const overlay = overlayFor(), entry = cache.get(state.job?.id), viewer = state.viewer;
    if (!overlay || entry?.status!=='done' || !viewer || overlay.viewer!==viewer) return;
    Object.entries(overlay.models).forEach(([index, id]) => viewer.setStyle({model:id}, beadStyle(entry.result, +index)));
  }
  function toggleOverlay() {
    const on = overlayFor();
    state.sampleOverlay = on ? null : {jobId:state.job.id, models:{}};
    renderMain();
  }
  function bind() {
    document.querySelector('#sample-agreement-overlay')?.addEventListener('click', toggleOverlay);
    const job = () => state.job;
    document.querySelector('#sample-agreement-run')?.addEventListener('click', () => run(job()));
    document.querySelectorAll('#sample-agreement-card [data-view]').forEach(button => button.addEventListener('click', () => applyView(button.dataset.view)));
    document.querySelectorAll('#sample-agreement-card [data-pick]').forEach(button => button.addEventListener('click', () => switchViewerModel(+button.dataset.pick)));
    bindChart();
  }
  window.SampleAgreement = {render, bind, restore, restyle};
})();
