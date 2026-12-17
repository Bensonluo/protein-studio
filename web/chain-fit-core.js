/* Superposition of same-sequence chains — pure functions, no DOM.
   Predicted homo-oligomers carry several copies of one sequence. This
   superposes each unordered pair of chains whose residue names match
   position for position (Cα atoms, residue numbers in order) by the optimal
   rigid transform (least squares, Horn's method as in the sample-agreement
   core) and reports the RMSD over all Cα pairs. No sequence alignment and no
   outlier pruning are done, so chains that differ in length or in any
   residue name are left out and listed as skipped.
   In the browser the module exposes window.FoldspaceChainFit. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceChainFit = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const root = typeof globalThis !== 'undefined' ? globalThis : this;
  'use strict';
  const MIN_RESIDUES = 3, MAX_PAIRS = 300;
  let fit = null, apply = null;
  // Browsers get the agreement instance made at load; the 4x4 eigensolver
  // (a global from app.js) is read when compute first runs.
  function bind(solver, api) {
    const made = typeof api?.fit === 'function' ? api : api?.create({jacobiMaxEigen4: solver});
    if (!made) return;
    fit = made.fit; apply = made.applyInto;
  }
  function superpose(x, y) {
    const n = x.length / 3, moved = apply(new Float64Array(3 * n), x, fit(x, y, null, n, 0));
    let sum = 0;
    for (let j = 0; j < moved.length; j += 3) sum += (moved[j] - y[j]) ** 2 + (moved[j + 1] - y[j + 1]) ** 2 + (moved[j + 2] - y[j + 2]) ** 2;
    return Math.sqrt(sum / n);
  }
  function compute(atoms) {
    if (!fit) bind(root.jacobiMaxEigen4, root.FoldspaceSampleAgreement);
    if (!fit) throw new Error('叠合求解器未加载');
    const cas = new Map(); // chain -> [{resn, resi, xyz}], one Cα per residue number, lowest altloc already kept by the parser
    for (const atom of atoms || []) {
      if (atom.name !== 'CA') continue;
      if (!cas.has(atom.chain)) cas.set(atom.chain, []);
      const list = cas.get(atom.chain);
      if (!list.some(a => a.resi === atom.resi)) list.push({resn: atom.resn, resi: atom.resi, xyz: atom.xyz});
    }
    const chains = [...cas.keys()].sort().map(chain => ({chain, list: cas.get(chain).sort((a, b) => a.resi - b.resi)}));
    const rows = [], skipped = [];
    for (let i = 0; i < chains.length; i++) for (let j = i + 1; j < chains.length; j++) {
      const a = chains[i], b = chains[j];
      const reason = a.list.length !== b.list.length ? '长度不同' : a.list.some((r, k) => r.resn !== b.list[k].resn) ? '序列不同' : a.list.length < MIN_RESIDUES ? `不足 ${MIN_RESIDUES} 个残基` : '';
      if (reason) { skipped.push({first: a.chain, second: b.chain, reason}); continue; }
      if (rows.length >= MAX_PAIRS) continue;
      const flat = list => Float64Array.from(list.flatMap(r => r.xyz));
      rows.push({first: a.chain, second: b.chain, length: a.list.length, rmsd: superpose(flat(a.list), flat(b.list))});
    }
    rows.sort((x, y) => y.rmsd - x.rmsd);
    if (!rows.length && !skipped.length) throw new Error('结构中没有可叠合的 Cα 原子');
    return {rows, skipped, truncated: rows.length >= MAX_PAIRS, maxRmsd: rows.length ? rows[0].rmsd : null, minRmsd: rows.length ? rows[rows.length - 1].rmsd : null};
  }
  return {compute, MIN_RESIDUES, MAX_PAIRS};
});
