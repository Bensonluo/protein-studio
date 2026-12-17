/* CaBLAM backbone evaluation of MolProbity (Williams et al. 2018, Protein Sci
   27:293; Prisant et al. 2020, Protein Sci 29:315): for each residue, the two
   C-alpha virtual dihedrals mu_in and mu_out of the five-residue C-alpha trace
   and nu, the dihedral of the two carbonyl oxygens about the C-alpha segment,
   scored against the Top8000 reference contours of its residue type
   (general, glycine, trans-proline, cis-proline). A score below 1% is an
   outlier, below 5% disfavored. The C-alpha geometry (both virtual dihedrals
   and the virtual angle) is scored the same way on grids whose third
   dimension has 60 cells from 0 to 180 degrees; below 0.5% is a C-alpha
   geometry outlier. The two virtual dihedrals are also compared with three
   two-dimensional contours of secondary structure (alpha and three-ten
   helix from 0.1%, strand from 0.01%); residues that match together with
   both neighbours are assembled into helices and strands.
   The geometry, the chain-break rule and the
   table interpolation follow cctbx mmtbx/validation/cablam.py and
   mmtbx/rotamer/n_dim_table.py. Pure functions, no DOM; in the browser the
   module exposes window.FoldspaceCablam. The grids are the cablam-*.bin.gz
   files, one byte per cell, value = 2 ** (code / 10 - 24). */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceCablam = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const BINS = 120, MAX_ATOMS = 200000;
  // Bounds of each dimension: the dihedrals run from -180 to 180, the C-alpha
  // virtual angle (third dimension of the C-alpha grids) from 0 to 180.
  const BACKBONE_BOUNDS = [[-180, 180], [-180, 180], [-180, 180]], CA_BOUNDS = [[-180, 180], [-180, 180], [0, 180]];
  const OUTLIER = 0.01, DISFAVORED = 0.05, CA_OUTLIER = 0.005;
  const PEPTIDE_BOND_DISTANCE = 2.0, CA_PSEUDOBOND_DISTANCE = 4.5; // angstrom, chain breaks of cctbx cablam
  const MAINCHAIN = ['CA', 'N', 'C', 'O'];
  const node = typeof module === 'object' && module.exports;
  const dihedral = node ? require('./rama-core.js').dihedral : root.FoldspaceRama.dihedral;
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const round = value => Math.round(value * 10) / 10;

  // Foot of the perpendicular from b1 onto the line a1-a2.
  function perptersect(a1, a2, b1) {
    const a = [0, 1, 2].map(k => a2[k] - a1[k]);
    const t = (a[0] * (b1[0] - a1[0]) + a[1] * (b1[1] - a1[1]) + a[2] * (b1[2] - a1[2])) / (a[0] ** 2 + a[1] ** 2 + a[2] ** 2);
    return [0, 1, 2].map(k => a1[k] + a[k] * t);
  }
  // Angles in degrees of one residue (CA2): null unless every atom is there,
  // as a missing measure gives no score in cctbx.
  function geometry(ca0, ca1, ca2, ca3, ca4, o1, o2) {
    const all = [ca0, ca1, ca2, ca3, ca4, o1, o2];
    if (all.some(p => !p || !p.every(Number.isFinite))) return null;
    const nu = dihedral(o1, perptersect(ca1, ca2, o1), perptersect(ca2, ca3, o2), o2);
    return {muIn: dihedral(ca0, ca1, ca2, ca3), muOut: dihedral(ca1, ca2, ca3, ca4), nu};
  }
  // A reference grid from its bytes and the bounds of its dimensions
  // (120 cells per dihedral, 60 for the C-alpha virtual angle).
  const tableFromBytes = (codes, bounds) => ({bins: bounds.map(([lo, hi]) => Math.round((hi - lo) / 3)), lo: bounds.map(([lo]) => lo), hi: bounds.map(([, hi]) => hi), codes});
  // The secondary-structure contours are two-dimensional (mu_in, mu_out).
  const MOTIF_BOUNDS = [[-180, 180], [-180, 180]];
  // The three contour files of one byte table, in order.
  const MOTIFS = ['alpha', 'threeten', 'beta'];
  // Lower contour bounds of a probable secondary structure (Williams 2018).
  const MOTIF_CUTOFFS = {alpha: 0.001, threeten: 0.001, beta: 0.0001};
  const motifTables = codes => Object.fromEntries(MOTIFS.map((name, k) => [name, tableFromBytes(codes.subarray(k * 14400, (k + 1) * 14400), MOTIF_BOUNDS)]));
  // Value of a reference grid at a point: linear interpolation between the
  // 2^d nearest cell centres, wrapping around in every dimension.
  function valueAt(table, point) {
    const n = table.bins, dims = n.length, width = n.map((count, k) => (table.hi[k] - table.lo[k]) / count);
    const home = point.map((value, k) => Math.min(n[k] - 1, Math.max(0, Math.floor((value - table.lo[k]) / width[k]))));
    const centre = home.map((bin, k) => table.lo[k] + width[k] * (bin + 0.5));
    const beside = home.map((bin, k) => (point[k] < centre[k] ? bin - 1 : bin + 1));
    const share = point.map((value, k) => Math.abs((value - centre[k]) / width[k]));
    const wrap = (bin, k) => ((bin % n[k]) + n[k]) % n[k];
    const cell = bins => { const code = table.codes[bins.reduce((index, bin, k) => index * n[k] + wrap(bin, k), 0)]; return code ? 2 ** (code / 10 - 24) : 0; };
    let value = 0;
    for (let mask = 0; mask < 2 ** dims; mask++) {
      let weight = 1; const bin = [];
      for (let k = 0; k < dims; k++) { const far = Boolean(mask & (1 << k)); bin.push(far ? beside[k] : home[k]); weight *= far ? share[k] : 1 - share[k]; }
      value += weight * cell(bin);
    }
    return value;
  }
  const caClassify = value => (value < CA_OUTLIER ? 'outlier' : 'ok');
  const angle = (a, b, c) => { // angle a-b-c in degrees
    const u = [0, 1, 2].map(k => a[k] - b[k]), w = [0, 1, 2].map(k => c[k] - b[k]);
    return Math.acos((u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w))) * 180 / Math.PI;
  };
  const classify = value => (value < OUTLIER ? 'outlier' : value < DISFAVORED ? 'disfavored' : 'favored');
  const category = (resn, omega) => (resn === 'GLY' ? 'gly' : resn === 'PRO' ? (Math.abs(omega) < 90 ? 'cispro' : 'transpro') : 'general');

  // Residues of a run of five linked C-alpha atoms, in file order, with their
  // C-alpha geometry score; those with carbonyl oxygens also get the CaBLAM
  // score (null otherwise). Residues are linked when the peptide bond is under
  // 2 A, or, when either lacks a main-chain atom, when the C-alpha atoms are
  // under 4.5 A.
  // Contour values of the secondary-structure types at a C-alpha geometry.
  const motifScores = (tables, muIn, muOut) => (tables ? {alpha: valueAt(tables.alpha, [muIn, muOut]), threeten: valueAt(tables.threeten, [muIn, muOut]), beta: valueAt(tables.beta, [muIn, muOut])} : null);
  // Helices and strands assembled from the residues of one chain, in order:
  // a residue is helix (alpha or three-ten) or strand when it and its
  // neighbours on both sides reach the contour of that type; a helix residue
  // is three-ten when it, and a neighbour, score higher on the three-ten
  // than on the alpha contour. An isolated matching residue is not reported.
  function assemble(chain) {
    const at = (i, name) => chain[i]?.contour[name] >= MOTIF_CUTOFFS[name];
    const helix = i => at(i, 'alpha') || at(i, 'threeten');
    const records = [];
    chain.forEach((residue, i) => {
      if (!chain[i - 1] || !chain[i + 1] || !helix(i - 1) || !helix(i) || !helix(i + 1)) return;
      const c = residue.contour;
      residue.motif = c.threeten > c.alpha && (chain[i + 1].contour.threeten > chain[i + 1].contour.alpha || chain[i - 1].contour.threeten > chain[i - 1].contour.alpha) ? 'threeten' : 'alpha';
      const last = records[records.length - 1];
      if (last && last.chain === residue.chain && last.end === chain[i - 1].resi && last.type === residue.motif) { last.end = residue.resi; last.length += 1; } else records.push({chain: residue.chain, start: residue.resi, end: residue.resi, type: residue.motif, length: 1});
    });
    chain.forEach((residue, i) => {
      if (residue.motif || !chain[i - 1] || !chain[i + 1] || !at(i - 1, 'beta') || !at(i, 'beta') || !at(i + 1, 'beta')) return;
      residue.motif = 'beta';
      const last = records[records.length - 1];
      if (last && last.chain === residue.chain && last.end === chain[i - 1].resi && last.type === 'beta') { last.end = residue.resi; last.length += 1; } else records.push({chain: residue.chain, start: residue.resi, end: residue.resi, type: 'beta', length: 1});
    });
    return records;
  }
  // Residues with a motif: motif is the type, contour its three values. A
  // residue that reaches both a helix and the strand contour counts as helix.
  function secondaryStructure(residues) {
    const chains = [];
    residues.forEach(residue => {
      const chain = chains[chains.length - 1];
      if (chain && chain[0].chain === residue.chain) chain.push(residue); else chains.push([residue]);
    });
    const segments = chains.flatMap(assemble).sort((a, b) => MOTIFS.indexOf(a.type) - MOTIFS.indexOf(b.type) || a.start - b.start);
    return {segments, motifCount: Object.fromEntries(MOTIFS.map(name => [name, residues.filter(residue => residue.motif === name).length]))};
  }
  function compute(atoms, cablamTables, caTables, motifData) {
    const list = (atoms || []).filter(atom => MAINCHAIN.includes(atom.name) && Number.isInteger(atom.resi) && Array.isArray(atom.xyz) && atom.xyz.every(Number.isFinite));
    if (list.length > MAX_ATOMS) throw new Error(`结构过大（${list.length} 个主链原子），CaBLAM 分析最多计算 ${MAX_ATOMS} 个。`);
    const chains = new Map();
    list.forEach(atom => {
      if (!chains.has(atom.chain)) chains.set(atom.chain, new Map());
      const byResi = chains.get(atom.chain);
      if (!byResi.has(atom.resi)) byResi.set(atom.resi, {chain: atom.chain, resi: atom.resi, resn: atom.resn, CA: null, N: null, C: null, O: null});
      const residue = byResi.get(atom.resi);
      if (!residue[atom.name]) residue[atom.name] = atom.xyz; // first alternate location
    });
    const linked = (a, b) => (a.C && a.N && a.O && b.C && b.N && b.O ? dist(a.C, b.N) < PEPTIDE_BOND_DISTANCE : dist(a.CA, b.CA) < CA_PSEUDOBOND_DISTANCE);
    const residues = [];
    let unscored = 0;
    chains.forEach(byResi => {
      const run = [...byResi.values()].filter(residue => residue.CA);
      run.forEach((residue, i) => {
        const before = run[i - 1], after = run[i + 1], second = run[i - 2], last = run[i + 2];
        if (i < 2 || i + 2 >= run.length || !linked(second, before) || !linked(before, residue) || !linked(residue, after) || !linked(after, last)) { unscored += 1; return; }
        const omega = before.CA && before.C && residue.N ? dihedral(before.CA, before.C, residue.N, residue.CA) : 180;
        const kind = category(residue.resn, omega);
        const muIn = dihedral(second.CA, before.CA, residue.CA, after.CA), muOut = dihedral(before.CA, residue.CA, after.CA, last.CA), caAngle = angle(before.CA, residue.CA, after.CA);
        const caScore = valueAt(caTables[kind], [muIn, muOut, caAngle]);
        const angles = geometry(second.CA, before.CA, residue.CA, after.CA, last.CA, before.O, residue.O);
        const score = angles ? valueAt(cablamTables[kind], [muIn, muOut, angles.nu]) : null;
        residues.push({chain: residue.chain, resi: residue.resi, resn: residue.resn, muIn: round(muIn), muOut: round(muOut), nu: angles ? round(angles.nu) : null, caAngle: round(caAngle), category: kind, score, class: score === null ? null : classify(score), caScore, caClass: caClassify(caScore), contour: motifScores(motifData, muIn, muOut), motif: null});
      });
    });
    const structure = secondaryStructure(residues.filter(residue => residue.contour));
    const scored = residues.filter(residue => residue.score !== null);
    const count = name => scored.filter(residue => residue.class === name).length;
    return {
      residues, unscored, total: scored.length, outlier: count('outlier'), disfavored: count('disfavored'), favored: count('favored'),
      caTotal: residues.length, caOutlier: residues.filter(residue => residue.caClass === 'outlier').length,
      segments: structure.segments, motifCount: structure.motifCount
    };
  }
  return {MAX_ATOMS, OUTLIER, DISFAVORED, CA_OUTLIER, BACKBONE_BOUNDS, CA_BOUNDS, MOTIF_BOUNDS, MOTIF_CUTOFFS, MOTIFS, PEPTIDE_BOND_DISTANCE, CA_PSEUDOBOND_DISTANCE, perptersect, geometry, tableFromBytes, motifTables, valueAt, classify, caClassify, category, compute};
});
