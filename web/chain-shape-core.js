/* Chain size and shape — pure functions, no DOM.
   Rg is the standard mass-weighted radius of gyration,
   Rg = sqrt(sum(m_i * |r_i - r_com|^2) / sum(m_i)), over the standard
   amino-acid heavy atoms (no hydrogens, ligands or water). Dmax is the
   longest distance between any two atoms of the group, the usual largest
   dimension of small-angle scattering. Dmax / Rg is a compactness ratio
   free of size. For a uniform solid sphere Rg = sqrt(3/5) R and Dmax = 2R, so
   Dmax / Rg = 2 / sqrt(3/5) = 2.582 (SPHERE below). Longer, more extended
   shapes give larger values; a chain is never judged by a threshold here.
   A single atom has Rg = 0 and no ratio (null).
   Each group also gets its inertia ellipsoid (inertia-core.js, ChimeraX
   `measure inertia`): a >= b >= c are the semi-axes of the uniform solid
   ellipsoid with the same principal moments, `elongation` is a / b (1 for a
   sphere; null when b = 0, a line).
   for Dmax / Rg when Dmax is its diameter... see SPHERE below: for a
   sphere read against its diameter 2R, Rg = sqrt(3/5) R, so Dmax / Rg =
   2 / sqrt(3/5) = 2.582. A single atom has Rg = 0 and no ratio.
   In the browser the module exposes window.FoldspaceChainShape. */
(function (root, factory) {
  const lib = factory(root.FoldspaceInertia || (typeof require === 'function' ? require('./inertia-core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceChainShape = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (inertia) {
  'use strict';
  // Standard atomic weights (IUPAC 2021, abridged to three decimals).
  const MASS = {C:12.011, N:14.007, O:15.999, S:32.06};
  const SPHERE = 2 / Math.sqrt(3 / 5); // 2.582: uniform solid sphere
  const MAX_ATOMS = 30000, MAX_CHAINS = 30;
  const measure = atoms => {
    let mass = 0, x = 0, y = 0, z = 0;
    for (const atom of atoms) { const m = MASS[atom.name[0]]; mass += m; x += m*atom.xyz[0]; y += m*atom.xyz[1]; z += m*atom.xyz[2]; }
    x /= mass; y /= mass; z /= mass;
    let sum = 0, dmax = 0;
    for (const atom of atoms) {
      const m = MASS[atom.name[0]];
      sum += m*((atom.xyz[0]-x)**2 + (atom.xyz[1]-y)**2 + (atom.xyz[2]-z)**2);
      for (const other of atoms) dmax = Math.max(dmax, Math.hypot(atom.xyz[0]-other.xyz[0], atom.xyz[1]-other.xyz[1], atom.xyz[2]-other.xyz[2]));
    }
    const rg = Math.sqrt(sum/mass);
    return {atoms: atoms.length, mass, rg, dmax, ratio: rg > 0 ? dmax/rg : null, ...inertia.ellipsoid(atoms, atom => MASS[atom.name[0]])};
  };
  function compute(atoms) {
    const list = (atoms || []).filter(a => MASS[a.name[0]] !== undefined && a.xyz.every(Number.isFinite));
    if (!list.length) throw new Error('结构中没有可分析的标准氨基酸重原子（空文件或非蛋白链）');
    if (list.length > MAX_ATOMS) throw new Error(`重原子超过 ${MAX_ATOMS} 个，链尺寸计算已跳过`);
    const chains = [...new Set(list.map(a => a.chain))].sort().slice(0, MAX_CHAINS);
    const rows = chains.map(chain => {
      const own = list.filter(a => a.chain === chain);
      return {chain, residues: new Set(own.map(a => a.resi)).size, ...measure(own)};
    });
    return {chains: rows, total: {residues: new Set(list.map(a => `${a.chain}\u0000${a.resi}`)).size, ...measure(list)}, sphere: SPHERE, truncated: chains.length < new Set(list.map(a => a.chain)).size};
  }
  return {MASS, SPHERE, compute};
});
