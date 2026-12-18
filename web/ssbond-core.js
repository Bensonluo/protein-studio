/* Disulfide bonds — pure functions, no DOM.
   A disulfide is a pair of cysteine SG atoms at most 2.5 Å apart, the
   working rule of the field for good coordinates (D. A. Case, AMBER list
   2004: below 2.5 Å almost certainly bonded, beyond 3 Å the bond is
   probably missing; Chimera accepts up to 2.44 Å as a reasonable bond).
   Deposited files state the bonds in SSBOND records; predicted and
   hand-built files do not, so the distance is measured here and compared
   with the file. The CB–SG–SG′–CB′ torsion (χ3) is reported as a
   strain reading: it is near ±90° in most disulfides and drifts toward
   0° or 180° in strained ones. Its magnitude matches scitbx
   dihedral_angle on crambin (that function reports the opposite sign).
   Only standard cysteine of the first model, alternate location A or blank;
   bonds to non-standard residues, ligands or symmetry mates are not seen. */
(function (root, factory) {
  const lib = factory(typeof module === 'object' && module.exports ? require('./interface-bonds-core.js') : root.FoldspaceInterfaceBonds);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceSSBond = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bonds) {
  'use strict';
  const SG_CUTOFF = 2.5, MAX_ROWS = 200;
  const parseHeavyAtoms = bonds.parseHeavyAtoms; // PDB / mmCIF rows
  const key = atom => `${atom.chain}:${atom.resi}`;
  function dihedralOf(a, b, c, d) {
    const sub = (p, q) => p.map((v, i) => v - q[i]);
    const dot = (p, q) => p.reduce((s, v, i) => s + v * q[i], 0);
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const b1 = sub(b, a), b2 = sub(c, b), b3 = sub(d, c);
    const n1 = cross(b1, b2), n2 = cross(b2, b3), m = cross(n1, b2.map(v => v / Math.hypot(...b2)));
    return Math.atan2(dot(m, n2), dot(n1, n2)) * 180 / Math.PI; // signed torsion, IUPAC convention
  }
  // atoms: {name, resn, chain, resi, xyz} rows of the protein heavy atoms.
  function compute(atoms) {
    const sg = atoms.filter(atom => atom.resn === 'CYS' && atom.name === 'SG');
    const cb = new Map(atoms.filter(atom => atom.resn === 'CYS' && atom.name === 'CB').map(atom => [key(atom), atom]));
    const residues = new Set(atoms.filter(atom => atom.resn === 'CYS').map(key));
    const bonds = [], bonded = new Set();
    for (let i = 0; i < sg.length; i += 1) {
      for (let j = i + 1; j < sg.length; j += 1) {
        const a = sg[i], b = sg[j], distance = Math.hypot(...a.xyz.map((v, k) => v - b.xyz[k]));
        if (distance > SG_CUTOFF) continue;
        const first = {chain: a.chain, resi: a.resi, resn: a.resn}, second = {chain: b.chain, resi: b.resi, resn: b.resn};
        const ca = cb.get(key(a)), cc = cb.get(key(b));
        bonds.push({first, second, distance, interChain: a.chain !== b.chain, dihedral: ca && cc ? dihedralOf(ca.xyz, a.xyz, b.xyz, cc.xyz) : null});
        bonded.add(key(a)); bonded.add(key(b));
      }
    }
    bonds.sort((p, q) => p.distance - q.distance);
    return {SG_CUTOFF, bonds: bonds.slice(0, MAX_ROWS), truncated: Math.max(0, bonds.length - MAX_ROWS), total: bonds.length,
      cysteines: residues.size, free: [...residues].filter(k => !bonded.has(k)).length};
  }
  return {SG_CUTOFF, MAX_ROWS, parseHeavyAtoms, dihedral: dihedralOf, compute};
});
