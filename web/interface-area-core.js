/* Interface buried area — pure functions, no DOM.
   Buried area between two chain sets, after ChimeraX `measure buriedarea`:
   ½ (SASA₁ + SASA₂ − SASA₁₂), where SASA₁₂ is the area of both sets
   together. A residue belongs to the interface when at least 1.0 Å² of its
   area is buried (SASA in its own chain minus SASA in the pair). SASA is
   Shrake & Rupley (1973) with N test points per atom and a 1.4 Å probe, as
   in FreeSASA (`--shrake-rupley -n <points> --probe-radius <r>`). Radii are
   Bondi (1964) values for C, N, O, S, P; standard amino-acid heavy atoms
   only, plus with {nucleic:true} the nucleotides that form a nucleic-acid
   chain (ChimeraX `interfaces` does not exclude nucleic acids either).
   In the browser the module exposes window.FoldspaceInterfaceArea. */
(function (root, factory) {
  const lib = factory(root.FoldspaceInterfaceBonds || (typeof require === 'function' ? require('./interface-bonds-core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceInterfaceArea = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bonds) {
  'use strict';
  const PROBE_RADIUS = 1.4, POINTS = 240, RESIDUE_CUTOFF = 1.0, PAIR_CUTOFF = 1.0, MAX_CHAINS = 20, MAX_RESIDUES = 60;
  const RADII = {C:1.70, N:1.55, O:1.52, S:1.80, P:1.80};
  const NUCLEOTIDE = new Set(['A','C','G','U','I','DA','DC','DG','DT','DI']);
  const DEFAULT_RADIUS = 1.70, MAX_RADIUS = 1.80;
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const radiusOf = atom => RADII[atom.name[0]] || DEFAULT_RADIUS;
  const elementOf = atom => atom.name[0];
  const keyOf = atom => `${atom.chain}\u0000${atom.resi}\u0000${atom.resn}`;
  const isPolar = atom => elementOf(atom) === 'N' || elementOf(atom) === 'O';
  const sum = values => values.reduce((total, value) => total + value, 0);

  // Evenly spread directions on the unit sphere (golden spiral).
  function spherePoints(count) {
    const out = [], golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const z = 1 - (2 * i + 1) / count, r = Math.sqrt(Math.max(0, 1 - z * z)), angle = golden * i;
      out.push([r * Math.cos(angle), r * Math.sin(angle), z]);
    }
    return out;
  }

  // Shrake–Rupley: per atom, the fraction of its probe-centre sphere that
  // lies outside every other atom's probe-centre sphere. Neighbour grid of
  // cubic cells one probe-diameter-plus wide keeps it near linear.
  function sasaPerAtom(atoms, options) {
    const probe = options?.probe ?? PROBE_RADIUS, points = spherePoints(options?.points ?? POINTS);
    if (!atoms.length) return [];
    const reach = MAX_RADIUS + probe, cell = reach * 2, grid = new Map();
    const cellKey = (x, y, z) => `${Math.floor(x / cell)} ${Math.floor(y / cell)} ${Math.floor(z / cell)}`;
    atoms.forEach((atom, index) => {
      const key = cellKey(atom.xyz[0], atom.xyz[1], atom.xyz[2]);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(index);
    });
    return atoms.map((atom, index) => {
      const own = radiusOf(atom) + probe, neighbours = [];
      const cx = Math.floor(atom.xyz[0] / cell), cy = Math.floor(atom.xyz[1] / cell), cz = Math.floor(atom.xyz[2] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        (grid.get(`${cx + dx} ${cy + dy} ${cz + dz}`) || []).forEach(other => {
          const reach2 = own + radiusOf(atoms[other]) + probe, d = atoms[other].xyz;
          if (other !== index && Math.hypot(d[0]-atom.xyz[0], d[1]-atom.xyz[1], d[2]-atom.xyz[2]) < reach2) neighbours.push({xyz:d, r:radiusOf(atoms[other]) + probe});
        });
      }
      if (!neighbours.length) return 4 * Math.PI * own * own;
      let free = 0;
      for (const p of points) {
        const px = atom.xyz[0] + own * p[0], py = atom.xyz[1] + own * p[1], pz = atom.xyz[2] + own * p[2];
        if (!neighbours.some(n => Math.hypot(n.xyz[0]-px, n.xyz[1]-py, n.xyz[2]-pz) < n.r)) free++;
      }
      return 4 * Math.PI * own * own * free / points.length;
    });
  }

  const chainOrder = atoms => [...new Set(atoms.map(atom => atom.chain))];

  function analysePair(atoms, alone, first, second, options) {
    const left = atoms.filter(atom => atom.chain === first), right = atoms.filter(atom => atom.chain === second);
    const together = sasaPerAtom(left.concat(right), options);
    const delta = new Map(); // residue key -> buried area
    left.concat(right).forEach((atom, index) => {
      const buried = alone.get(atom.chain).atoms.get(atom) - together[index];
      if (buried <= 0) return;
      const previous = delta.get(keyOf(atom)) || {resn:atom.resn, chain:atom.chain, resi:atom.resi, buried:0, polar:0};
      delta.set(keyOf(atom), {...previous, buried:previous.buried + buried, polar:previous.polar + (isPolar(atom) ? buried : 0)});
    });
    const total = sum([...delta.values()].map(entry => entry.buried));
    const residues = [...delta.values()].filter(entry => entry.buried >= RESIDUE_CUTOFF).sort((a, b) => b.buried - a.buried || a.chain.localeCompare(b.chain) || a.resi - b.resi);
    return {
      first, second, area: Math.max(0, total) / 2, polar: total > 0 ? sum([...delta.values()].map(entry => entry.polar)) / total : 0,
      residueCount: residues.length, residues: residues.slice(0, MAX_RESIDUES)
    };
  }

  // Nucleotides adjacent in sequence number on the same chain, as in ligand-core nucleicPolymer; an isolated nucleotide is a ligand.
  function chainNucleotides(atoms) {
    const numbered = new Set();
    (atoms || []).forEach(atom => { if (NUCLEOTIDE.has(atom.resn)) numbered.add(`${atom.chain}|${atom.resi}`); });
    return new Set((atoms || []).filter(atom => NUCLEOTIDE.has(atom.resn) && (numbered.has(`${atom.chain}|${atom.resi - 1}`) || numbered.has(`${atom.chain}|${atom.resi + 1}`))).map(atom => `${atom.chain}|${atom.resi}`));
  }

  function compute(atoms, options) {
    const nucleic = options?.nucleic ? chainNucleotides(atoms) : new Set();
    const isPolymer = atom => (AMINO.has(atom.resn) || nucleic.has(`${atom.chain}|${atom.resi}`)) && RADII[elementOf(atom)] && atom.xyz.every(Number.isFinite);
    const list = (atoms || []).filter(isPolymer);
    if (!list.length) throw new Error(nucleic.size ? '结构中没有可分析的标准氨基酸或核酸链重原子（空文件或没有坐标）' : '结构中没有可分析的标准氨基酸重原子（空文件或非蛋白链）');
    const kept = chainOrder(list).slice(0, MAX_CHAINS);
    const subset = list.filter(atom => kept.includes(atom.chain));
    // SASA of every chain on its own, kept per atom so pair runs cost one SASA each.
    const alone = new Map(kept.map(chain => {
      const own = subset.filter(atom => atom.chain === chain), perAtom = sasaPerAtom(own, options);
      return [chain, {atoms:new Map(own.map((atom, index) => [atom, perAtom[index]]))}];
    }));
    const pairs = [];
    for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) {
      const pair = analysePair(subset, alone, kept[i], kept[j], options);
      if (pair.area >= PAIR_CUTOFF) pairs.push(pair);
    }
    pairs.sort((a, b) => b.area - a.area || a.first.localeCompare(b.first) || a.second.localeCompare(b.second));
    const chainSasa = Object.fromEntries(kept.map(chain => [chain, sum([...alone.get(chain).atoms.values()])])); // each chain's own SASA, the minuend of the formula
    return {pairs, chains: kept, chainSasa, truncated: chainOrder(list).length > MAX_CHAINS};
  }

  return {PROBE_RADIUS, POINTS, RESIDUE_CUTOFF, MAX_CHAINS, RADII, sasaPerAtom, chainNucleotides, compute};
});
