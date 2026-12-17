/* Backbone conformation (phi, psi) of every residue with both neighbours and
   its classification as favored, allowed or outlier, the Ramachandran analysis
   of MolProbity and the wwPDB validation reports (Chen et al. 2010, Acta
   Crystallogr D 66:12; Williams et al. 2018, Protein Sci 27:293). Residues are
   scored against the rama8000 reference grids by residue type; the cutoffs are
   those of cctbx mmtbx/validation/ramachandran/rama_eval.h: favored from
   0.02, allowed from 0.0005 (general case), 0.002 (cis-proline) and 0.001
   (the other types). Pure functions, no DOM; in the browser the module exposes
   window.FoldspaceRama. The grids are in rama-data.js. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceRama = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STEP = 2, SIDE = 180, MAX_ATOMS = 200000, CIS_OMEGA = 30, TRANS_OMEGA = 150; // degrees
  const CLASSES = ['favored', 'allowed', 'outlier'];
  const ALLOWED = {general: 0.0005, glycine: 0.001, cispro: 0.002, transpro: 0.001, prepro: 0.001, ileval: 0.001};
  const FAVORED = 0.02;
  const TYPES = {general: '一般残基', glycine: '甘氨酸', cispro: '顺式脯氨酸', transpro: '反式脯氨酸', prepro: '脯氨酸前一位', ileval: '异亮氨酸 / 缬氨酸'};
  const node = typeof module === 'object' && module.exports;
  const data = node ? require('./rama-data.js') : root.FoldspaceRamaData;
  const readAtoms = node ? require('./sasa-core.js').parseAtoms : null;
  const grids = {};
  Object.keys(data).forEach(type => {
    const binary = node ? Buffer.from(data[type], 'base64').toString('binary') : atob(data[type]);
    const codes = new Uint8Array(SIDE * SIDE);
    for (let k = 0; k < codes.length; k++) codes[k] = binary.charCodeAt(k);
    grids[type] = codes;
  });
  // Score of a cell of the reference grid (code 0 is an empty cell).
  const cell = (type, row, column) => {
    const code = grids[type][((row + SIDE) % SIDE) * SIDE + ((column + SIDE) % SIDE)];
    return code ? 2 ** (code / 10 - 24) : 0;
  };

  // IUPAC dihedral angle in degrees of the plane b-c against c-d.
  function dihedral(a, b, c, d) {
    const b0 = [0, 1, 2].map(k => a[k] - b[k]), b1 = [0, 1, 2].map(k => c[k] - b[k]), b2 = [0, 1, 2].map(k => d[k] - c[k]);
    const norm = Math.hypot(...b1), unit = b1.map(v => v / norm);
    const v = b0.map((value, k) => value - unit[k] * (b0[0] * unit[0] + b0[1] * unit[1] + b0[2] * unit[2]));
    const w = b2.map((value, k) => value - unit[k] * (b2[0] * unit[0] + b2[1] * unit[1] + b2[2] * unit[2]));
    const cross = [unit[1] * v[2] - unit[2] * v[1], unit[2] * v[0] - unit[0] * v[2], unit[0] * v[1] - unit[1] * v[0]];
    return Math.atan2(cross[0] * w[0] + cross[1] * w[1] + cross[2] * w[2], v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) * 180 / Math.PI;
  }
  // Reference grid value at an angle pair: linear interpolation between the
  // odd-degree grid nodes around it, as in cctbx rama_eval.
  function score(type, phi, psi) {
    const wrap = value => { while (value > 180) value -= 360; while (value < -180) value += 360; return value; };
    const nodes = value => {
      let low = Math.floor(wrap(value)), high = Math.ceil(wrap(value));
      if (low % 2 === 0) low -= 1;
      if (high % 2 === 0) high += 1;
      if (low === high) high += 2;
      return [(low + 179) / STEP, (high + 179) / STEP];
    };
    const [x0, x1] = nodes(phi), [y0, y1] = nodes(psi), fx = (wrap(phi) + 179) / STEP - x0, fy = (wrap(psi) + 179) / STEP - y0;
    const top = cell(type, x0, y0) * (1 - fx) + cell(type, x1, y0) * fx, bottom = cell(type, x0, y1) * (1 - fx) + cell(type, x1, y1) * fx;
    return top * (1 - fy) + bottom * fy;
  }
  // Region of a reference cell, for drawing the favored and allowed areas.
  function regionAt(type, row, column) {
    const value = cell(type, row, column);
    return value >= FAVORED ? 'favored' : value >= ALLOWED[type] ? 'allowed' : 'outlier';
  }
  function evaluate(type, phi, psi) {
    const value = score(type, phi, psi);
    return value >= FAVORED ? 'favored' : value >= ALLOWED[type] ? 'allowed' : 'outlier';
  }
  // Conformation of a peptide bond (omega): cis within 30 degrees of 0,
  // trans beyond 150, twisted in between, as in MolProbity's omegalyze.
  const omegaType = omega => (Math.abs(omega) < CIS_OMEGA ? 'cis' : Math.abs(omega) > TRANS_OMEGA ? 'trans' : 'twisted');
  // MolProbity's six residue types; a proline is cis when the peptide bond
  // before it is cis.
  function residueType(resn, nextResn, omega) {
    if (resn === 'PRO') return omegaType(omega) === 'cis' ? 'cispro' : 'transpro';
    if (resn === 'GLY') return 'glycine';
    if (nextResn === 'PRO') return 'prepro';
    if (resn === 'ILE' || resn === 'VAL') return 'ileval';
    return 'general';
  }
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const norm = value => { while (value > 180) value -= 360; while (value <= -180) value += 360; return Math.round(value * 10) / 10; };

  // Every residue with a C, CA and N and peptide bonds of under 2 A on both
  // sides, per chain in file order. An empty result when nothing qualifies.
  function compute(atoms) {
    const list = (atoms || []).filter(atom => ['N', 'CA', 'C'].includes(atom.name) && Number.isInteger(atom.resi) && Array.isArray(atom.xyz) && atom.xyz.every(Number.isFinite));
    if (list.length > MAX_ATOMS) throw new Error(`结构过大（${list.length} 个主链原子），构象分析最多计算 ${MAX_ATOMS} 个。`);
    const chains = new Map();
    list.forEach(atom => {
      if (!chains.has(atom.chain)) chains.set(atom.chain, new Map());
      const byResi = chains.get(atom.chain);
      if (!byResi.has(atom.resi)) byResi.set(atom.resi, {chain: atom.chain, resi: atom.resi, resn: atom.resn, N: null, CA: null, C: null});
      const residue = byResi.get(atom.resi);
      if (!residue[atom.name]) residue[atom.name] = atom.xyz;
    });
    const residues = [], peptides = [];
    chains.forEach(byResi => {
      const run = [...byResi.values()].filter(residue => residue.N && residue.CA && residue.C);
      run.forEach((residue, i) => {
        const previous = run[i - 1], next = run[i + 1];
        // The peptide before the residue, when its bond is present.
        if (previous && previous.CA && previous.C && dist(previous.C, residue.N) < 2) {
          const omega = norm(dihedral(previous.CA, previous.C, residue.N, residue.CA));
          peptides.push({chain: residue.chain, resi: residue.resi, resn: residue.resn, omega, type: omegaType(omega)});
        }
        if (!previous || !next || !previous.C || !next.N || dist(previous.C, residue.N) >= 2 || dist(residue.C, next.N) >= 2) return;
        const omega = previous.CA ? dihedral(previous.CA, previous.C, residue.N, residue.CA) : null;
        const phi = dihedral(previous.C, residue.N, residue.CA, residue.C), psi = dihedral(residue.N, residue.CA, residue.C, next.N);
        const type = residueType(residue.resn, next.resn, omega);
        residues.push({chain: residue.chain, resi: residue.resi, resn: residue.resn, phi: norm(phi), psi: norm(psi), type, class: evaluate(type, phi, psi)});
      });
    });
    const count = name => residues.filter(residue => residue.class === name).length;
    // Cis prolines are common (about 5% of prolines); cis non-prolines (about
    // 0.03% of residues) and twisted peptides are the ones to look at.
    const prolines = peptides.filter(peptide => peptide.resn === 'PRO'), others = peptides.filter(peptide => peptide.resn !== 'PRO');
    const omega = {
      cisPro: prolines.filter(peptide => peptide.type === 'cis').length, prolines: prolines.length,
      cisNonPro: others.filter(peptide => peptide.type === 'cis').length, nonPro: others.length,
      twisted: peptides.filter(peptide => peptide.type === 'twisted').length, total: peptides.length
    };
    const types = {};
    residues.forEach((residue, index) => { (types[residue.type] = types[residue.type] || {favored: 0, allowed: 0, outlier: 0, residues: []}); types[residue.type][residue.class] += 1; types[residue.type].residues.push(index); });
    return {residues, peptides, omega, favored: count('favored'), allowed: count('allowed'), outlier: count('outlier'), types};
  }
  const parseAtoms = (text, format) => compute((node ? readAtoms(text, format) : root.FoldspaceSasa.parseAtoms(text, format)));
  return {CLASSES, TYPES, MAX_ATOMS, FAVORED, ALLOWED, CIS_OMEGA, TRANS_OMEGA, omegaType, dihedral, score, evaluate, regionAt, residueType, compute, parseAtoms};
});
