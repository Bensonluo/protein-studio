/* Interface overview — pure functions, no DOM.
   ChimeraX `interfaces` reports, for every pair of chains, the buried
   solvent-accessible area; a pair counts as an interface from 300 Å², and a
   residue is an interface residue from 15 Å² buried. This module joins that
   per-pair area with the salt-bridge / polar-contact rows of
   interface-bonds-core.js and the clash rows of clash-core.js, so every
   chain pair is described by one record. In the browser the module exposes
   window.FoldspaceInterfaceOverview. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceInterfaceOverview = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const AREA_CUTOFF = 300, RESIDUE_CUTOFF = 15, MAX_RESIDUES = 60;
  const pairKey = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

  // Number of rows falling on each unordered chain pair.
  function countByPair(rows, first, second) {
    const counts = new Map();
    for (const row of rows) {
      const key = pairKey(first(row), second(row));
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }
  const chainOf = atom => atom.chain;

  // area: result of interface-area-core compute(); bonds: result of
  // interface-bonds-core compute(); clash: result of clash-core compute();
  // chainSasa: {chain: solvent-accessible area of the chain on its own}.
  function summarize({area, bonds, clash, chainSasa}, options) {
    const areaCutoff = options?.areaCutoff ?? AREA_CUTOFF, residueCutoff = options?.residueCutoff ?? RESIDUE_CUTOFF;
    if (!area) throw new Error('缺少界面面积结果');
    const salt = countByPair((bonds?.rows || []).filter(row => row.type === 'salt'), row => chainOf(row.first), row => chainOf(row.second));
    const polar = countByPair((bonds?.rows || []).filter(row => row.type === 'polar'), row => chainOf(row.first), row => chainOf(row.second));
    const clashes = countByPair((clash?.rows || []).filter(row => row.first.chain !== row.second.chain), row => row.first.chain, row => row.second.chain);
    const edges = area.pairs.map(pair => {
      const key = pairKey(pair.first, pair.second), residues = pair.residues.filter(entry => entry.buried >= residueCutoff);
      return {
        first: pair.first, second: pair.second, area: pair.area, polarShare: pair.polar, residues: residues.length,
        residueList: residues.slice(0, MAX_RESIDUES), salt: salt.get(key) || 0, polar: polar.get(key) || 0,
        clashes: clashes.get(key) || 0, isInterface: pair.area >= areaCutoff
      };
    });
    const nodes = area.chains.map(chain => ({chain, sasa: chainSasa?.[chain] || 0, interfaces: edges.filter(edge => edge.isInterface && (edge.first === chain || edge.second === chain)).length}));
    return {nodes, edges, interfaces: edges.filter(edge => edge.isInterface).length, maxArea: edges[0]?.area || 0, areaCutoff, residueCutoff, truncated: Boolean(area.truncated)};
  }

  return {AREA_CUTOFF, RESIDUE_CUTOFF, summarize};
});
