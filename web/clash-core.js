/* Steric clashes — pure functions, no DOM.
   Rules follow ChimeraX Clashes/Contacts. VDW overlap of two atoms = sum of
   their radii minus their distance; a pair clashes when the overlap is at
   least `cutoff` (ChimeraX default 0.6 Å, usual range 0.4-1.0). For a
   donor-acceptor pair (N, O or S with N, O or S) an `allowance` of 0.4 Å is
   subtracted first, because hydrogen-bonded atoms sit closer than their
   radii suggest. Pairs five or fewer bonds apart and pairs inside one
   residue are ignored. ChimeraX defaults to four bonds; that setting flags
   the normal proline C(i-1)...CD contact (about 2.5 A) in every crystal
   structure checked, five bonds flags nothing in them. Predicted structures carry no hydrogens, so clashes
   that involve only hydrogen atoms are not seen here. Standard amino-acid
   heavy atoms only; disulfides are detected from the SG-SG distance.
   In the browser the module exposes window.FoldspaceClash. */
(function (root, factory) {
  const lib = factory(root.FoldspaceInterfaceBonds || (typeof require === 'function' ? require('./interface-bonds-core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceClash = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bonds) {
  'use strict';
  const CUTOFF = 0.6, ALLOWANCE = 0.4, MAX_BONDS = 5, DISULFIDE = 2.5, MAX_ROWS = 200;
  const RADII = {C:1.70, N:1.55, O:1.52, S:1.80};
  const BACKBONE = [['N', 'CA'], ['CA', 'C'], ['C', 'O']];
  const SIDECHAIN = {
    ARG:[['CA','CB'],['CB','CG'],['CG','CD'],['CD','NE'],['NE','CZ'],['CZ','NH1'],['CZ','NH2']],
    ASN:[['CA','CB'],['CB','CG'],['CG','OD1'],['CG','ND2']], ASP:[['CA','CB'],['CB','CG'],['CG','OD1'],['CG','OD2']],
    CYS:[['CA','CB'],['CB','SG']], GLN:[['CA','CB'],['CB','CG'],['CG','CD'],['CD','OE1'],['CD','NE2']],
    GLU:[['CA','CB'],['CB','CG'],['CG','CD'],['CD','OE1'],['CD','OE2']], HIS:[['CA','CB'],['CB','CG'],['CG','ND1'],['ND1','CE1'],['CE1','NE2'],['NE2','CD2'],['CD2','CG']],
    ILE:[['CA','CB'],['CB','CG1'],['CB','CG2'],['CG1','CD1']], LEU:[['CA','CB'],['CB','CG'],['CG','CD1'],['CG','CD2']],
    LYS:[['CA','CB'],['CB','CG'],['CG','CD'],['CD','CE'],['CE','NZ']], MET:[['CA','CB'],['CB','CG'],['CG','SD'],['SD','CE']],
    PHE:[['CA','CB'],['CB','CG'],['CG','CD1'],['CD1','CE1'],['CE1','CZ'],['CZ','CE2'],['CE2','CD2'],['CD2','CG']],
    PRO:[['CA','CB'],['CB','CG'],['CG','CD']], SER:[['CA','CB'],['CB','OG']], THR:[['CA','CB'],['CB','OG1'],['CB','CG2']],
    TRP:[['CA','CB'],['CB','CG'],['CG','CD1'],['CD1','NE1'],['NE1','CE2'],['CE2','CD2'],['CD2','CG'],['CD2','CE3'],['CE3','CZ3'],['CZ3','CH2'],['CE2','CZ2']],
    TYR:[['CA','CB'],['CB','CG'],['CG','CD1'],['CD1','CE1'],['CE1','CZ'],['CZ','CE2'],['CE2','CD2'],['CD2','CG'],['CZ','OH']],
    VAL:[['CA','CB'],['CB','CG1'],['CB','CG2']]
  };
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const polar = atom => RADII[atom.name[0]] !== undefined && atom.name[0] !== 'C';
  const distance = (a, b) => Math.hypot(a.xyz[0]-b.xyz[0], a.xyz[1]-b.xyz[1], a.xyz[2]-b.xyz[2]);
  const residueOf = atom => `${atom.chain}\u0000${atom.resi}`;
  const label = atom => ({resn:atom.resn, chain:atom.chain, resi:atom.resi});

  // Undirected bond graph over atom indices: intra-residue bonds from the
  // tables, peptide C-N between consecutive residues of one chain, disulfides.
  function bondGraph(atoms) {
    const links = atoms.map(() => []), index = new Map();
    atoms.forEach((atom, i) => index.set(`${residueOf(atom)}\u0000${atom.name}`, i));
    const connect = (a, b) => { if (a !== undefined && b !== undefined && a !== b) { links[a].push(b); links[b].push(a); } };
    atoms.forEach((atom, i) => {
      if (atom.name === 'C') connect(i, index.get(`${atom.chain}\u0000${atom.resi + 1}\u0000N`));
      for (const [a, b] of BACKBONE.concat(SIDECHAIN[atom.resn] || [])) {
        if (atom.name === a) connect(i, index.get(`${residueOf(atom)}\u0000${b}`));
      }
    });
    atoms.forEach((atom, i) => { if (atom.name === 'SG') atoms.forEach((other, j) => { if (j > i && other.name === 'SG' && residueOf(other) !== residueOf(atom) && distance(atom, other) < DISULFIDE) connect(i, j); }); });
    return links;
  }

  function withinBonds(links, a, b, limit) {
    let frontier = [a], depth = 0;
    const seen = new Set([a]);
    while (frontier.length && depth < limit) {
      const next = [];
      for (const current of frontier) for (const neighbour of links[current]) {
        if (neighbour === b) return true;
        if (!seen.has(neighbour)) { seen.add(neighbour); next.push(neighbour); }
      }
      frontier = next; depth++;
    }
    return false;
  }

  function compute(atoms, options) {
    const list = (atoms || []).filter(atom => AMINO.has(atom.resn) && RADII[atom.name[0]] && atom.xyz.every(Number.isFinite));
    if (!list.length) throw new Error('结构中没有可分析的标准氨基酸重原子（空文件或非蛋白链）');
    const cutoff = options?.cutoff ?? CUTOFF, allowance = options?.allowance ?? ALLOWANCE, maxBonds = options?.maxBonds ?? MAX_BONDS;
    const links = bondGraph(list), cell = 2 * (RADII.S - cutoff), grid = new Map();
    const cellOf = (x, y, z) => `${Math.floor(x / cell)} ${Math.floor(y / cell)} ${Math.floor(z / cell)}`;
    list.forEach((atom, i) => {
      const key = cellOf(...atom.xyz);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    });
    const rows = [];
    list.forEach((atom, i) => {
      const [cx, cy, cz] = atom.xyz.map(value => Math.floor(value / cell));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const j of grid.get(`${cx + dx} ${cy + dy} ${cz + dz}`) || []) {
          if (j <= i || residueOf(list[j]) === residueOf(atom)) continue;
          const overlap = RADII[atom.name[0]] + RADII[list[j].name[0]] - distance(atom, list[j]) - (polar(atom) && polar(list[j]) ? allowance : 0);
          if (overlap < cutoff || withinBonds(links, i, j, maxBonds)) continue;
          rows.push({first:label(atom), second:label(list[j]), atoms:`${atom.name}–${list[j].name}`, distance:distance(atom, list[j]), overlap});
        }
      }
    });
    const sorted = rows.sort((a, b) => b.overlap - a.overlap || a.first.chain.localeCompare(b.first.chain) || a.first.resi - b.first.resi);
    return {rows: sorted.slice(0, MAX_ROWS), total: rows.length, truncated: Math.max(0, rows.length - MAX_ROWS), atoms: list.length, perThousand: rows.length * 1000 / list.length};
  }

  return {CUTOFF, ALLOWANCE, MAX_BONDS, RADII, compute};
});
