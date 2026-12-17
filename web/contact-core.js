/* Residue-residue contact map of a protein — pure functions, no DOM.
   A pair of residues is in contact when the distance between their Cβ atoms
   (Cα for glycine) is below 8 Å, the definition of the CASP assessments
   (Monastyrskyy et al. 2013, Proteins 82:138; Ruiz-Serra et al. 2021,
   Proteins 89:1888). Pairs closer than 6 positions along the sequence are
   left out: they mostly reflect secondary structure. The remaining contacts
   are short range (separation 6–11), medium range (12–23) and long range
   (24 or more). Standard amino acids of the first model only; one map per
   chain, contacts within a chain. In the browser the module exposes
   window.FoldspaceContact. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceContact = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CUTOFF = 8, MIN_SEPARATION = 6, MAX_CHAIN_RESIDUES = 2000, MAX_ATOMS = 40000;
  const AMINO = new Set(['ALA', 'ARG', 'ASN', 'ASP', 'CYS', 'GLN', 'GLU', 'GLY', 'HIS', 'ILE', 'LEU', 'LYS', 'MET', 'PHE', 'PRO', 'SER', 'THR', 'TRP', 'TYR', 'VAL']);
  const RANGE = separation => (separation < 12 ? 'short' : separation < 24 ? 'medium' : 'long');

  // Element of a PDB atom name when the element column is empty.
  function elementOf(name) {
    return /^[0-9]/.test(name) ? name[1] : name[0];
  }

  // Cα of every standard amino acid and Cβ of the others: first model,
  // alternate location A / blank only. PDB fixed columns; mmCIF _atom_site
  // loops. The atom reader is the one of the solvent-accessibility module.
  function parseAtoms(text, format) {
    return readAtoms(text, format).filter(atom => atom.name === 'CA' || (atom.name === 'CB' && atom.resn !== 'GLY'));
  }
  const readAtoms = (text, format) => (typeof module === 'object' && module.exports
    ? require('./sasa-core.js').parseAtoms(text, format) : globalThis.FoldspaceSasa.parseAtoms(text, format));

  // One chain: residues in file order (a residue needs a Cα) and the contacts
  // as [residue number, residue number] pairs, the lower first; measured on Cβ
  // when present, else Cα. The range class follows the gap between the
  // residue numbers, the sequence separation for standard numbering.
  function chainMap(chain, residues) {
    const points = residues.map(residue => ({resi: residue.resi, xyz: (residue.cb || residue.ca).xyz}));
    const contacts = [];
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
      const p = points[i], q = points[j];
      if (q.resi - p.resi >= MIN_SEPARATION && sq(p.xyz, q.xyz) < CUTOFF * CUTOFF) contacts.push([p.resi, q.resi]);
    }
    const count = range => contacts.filter(([a, b]) => RANGE(b - a) === range).length;
    // Mean residue-number gap of the contacts and the share of long-range ones
    // (null without contacts). These describe the CASP contact set; they are
    // not the contact order of Plaxco et al. 1998, which counts any pair of
    // residues with heavy atoms within 6 Å.
    const meanSeparation = contacts.length ? contacts.reduce((sum, [a, b]) => sum + (b - a), 0) / contacts.length : null;
    return {chain, residues: points.length, numbers: points.map(point => point.resi), contacts, short: count('short'), medium: count('medium'), long: count('long'),
      meanSeparation, longFraction: contacts.length ? count('long') / contacts.length : null};
  }
  const sq = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

  // Per chain in file order; `total` counts the contacts of all chains.
  function compute(atoms) {
    const list = (atoms || []).filter(atom => Number.isInteger(atom.resi) && Array.isArray(atom.xyz) && atom.xyz.every(Number.isFinite));
    if (list.length > MAX_ATOMS) throw new Error(`结构过大（${list.length} 个原子），接触图最多计算 ${MAX_ATOMS} 个原子。`);
    const chains = [], index = new Map();
    list.forEach(atom => {
      let chain = index.get(atom.chain);
      if (!chain) { chain = {chain: atom.chain, byResi: new Map()}; index.set(atom.chain, chain); chains.push(chain); }
      let residue = chain.byResi.get(atom.resi);
      if (!chain.byResi.has(atom.resi)) { residue = {resi: atom.resi, resn: atom.resn, ca: null, cb: null}; chain.byResi.set(atom.resi, residue); }
      if (atom.name === 'CA' && !residue.ca) residue.ca = atom;
      if (atom.name === 'CB' && !residue.cb) residue.cb = atom;
    });
    const maps = chains.map(entry => {
      const residues = [...entry.byResi.values()].filter(residue => residue.ca && AMINO.has(residue.resn));
      return residues.length > MAX_CHAIN_RESIDUES ? {chain: entry.chain, residues: residues.length, contacts: [], short: 0, medium: 0, long: 0, meanSeparation: null, longFraction: null, skipped: true}
        : chainMap(entry.chain, residues);
    });
    const kept = maps.filter(map => map.residues); // a chain without Cα atoms gets no map
    return {total: kept.reduce((sum, map) => sum + map.contacts.length, 0), chains: kept};
  }
  return {CUTOFF, MIN_SEPARATION, MAX_CHAIN_RESIDUES, MAX_ATOMS, RANGE, parseAtoms, compute};
});
