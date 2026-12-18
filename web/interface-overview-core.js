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

  // A protein-nucleic acid salt bridge is a salt bridge in its column; a phosphate hydrogen bond or a base contact counts as a polar contact.
  const SALT_TYPES = ['salt', 'phosphate'], POLAR_TYPES = ['polar', 'phosphate-h', 'base'];
  // area: result of interface-area-core compute(); bonds: result of
  // interface-bonds-core compute(), with its nucleic part; clash: result of clash-core compute();
  // chainSasa: {chain: solvent-accessible area of the chain on its own};
  // basePairs: rows of base-pair-core compute(): each counts as one polar contact of its chain pair.
  function summarize({area, bonds, clash, chainSasa, basePairs}, options) {
    const areaCutoff = options?.areaCutoff ?? AREA_CUTOFF, residueCutoff = options?.residueCutoff ?? RESIDUE_CUTOFF;
    if (!area) throw new Error('缺少界面面积结果');
    const allRows = [...(bonds?.rows || []), ...(bonds?.nucleic?.rows || [])];
    const salt = countByPair(allRows.filter(row => SALT_TYPES.includes(row.type)), row => chainOf(row.first), row => chainOf(row.second));
    const polar = countByPair(allRows.filter(row => POLAR_TYPES.includes(row.type)), row => chainOf(row.first), row => chainOf(row.second));
    const paired = countByPair((basePairs || []).filter(hasChains), row => row.first.chain, row => row.second.chain);
    const clashes = countByPair((clash?.rows || []).filter(row => row.first.chain !== row.second.chain), row => row.first.chain, row => row.second.chain);
    const edges = area.pairs.map(pair => {
      const key = pairKey(pair.first, pair.second), residues = pair.residues.filter(entry => entry.buried >= residueCutoff);
      return {
        first: pair.first, second: pair.second, area: pair.area, polarShare: pair.polar, residues: residues.length,
        residueList: residues.slice(0, MAX_RESIDUES), salt: salt.get(key) || 0, polar: (polar.get(key) || 0) + (paired.get(key) || 0),
        clashes: clashes.get(key) || 0, isInterface: pair.area >= areaCutoff
      };
    });
    const nodes = area.chains.map(chain => ({chain, sasa: chainSasa?.[chain] || 0, interfaces: edges.filter(edge => edge.isInterface && (edge.first === chain || edge.second === chain)).length}));
    return {nodes, edges, interfaces: edges.filter(edge => edge.isInterface).length, maxArea: edges[0]?.area || 0, areaCutoff, residueCutoff, truncated: Boolean(area.truncated)};
  }

  // Nucleic contacts (result of interface-bonds-core computeNucleic()) counted per chain pair. Nucleic chains have no area row, so this is their only entry in the overview.
  const NUCLEIC_TYPES = ['phosphate', 'phosphate-h', 'base'], hasChains = row => Boolean(row?.first?.chain && row?.second?.chain);
  function nucleicByPair(nucleic) {
    const pairs = new Map();
    for (const row of (nucleic?.rows || []).filter(row => NUCLEIC_TYPES.includes(row.type) && hasChains(row))) {
      const key = pairKey(row.first.chain, row.second.chain);
      const [first, second] = key.split('\u0000');
      if (!pairs.has(key)) pairs.set(key, {first, second, phosphate: 0, phosphateH: 0, base: 0, total: 0});
      const pair = pairs.get(key), type = row.type === 'phosphate-h' ? 'phosphateH' : row.type;
      pair[type] += 1; pair.total += 1;
    }
    return [...pairs.values()].sort((a, b) => b.total - a.total || (a.first + a.second).localeCompare(b.first + b.second)); // pairKey already puts the chains in a fixed order
  }

  return {AREA_CUTOFF, RESIDUE_CUTOFF, summarize, nucleicByPair};
});
