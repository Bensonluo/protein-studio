/* Solvent-accessible surface area of a protein — pure functions, no DOM.
   Shrake-Rupley numerical method: each atom is covered by a mesh of 92
   points on a sphere of its van der Waals radius plus the probe radius
   (1.4 Å, a water molecule); a point is accessible when no other atom's
   van der Waals sphere plus probe contains it. Residue area is the sum over
   its atoms. Relative solvent accessibility (RSA) is the residue area
   divided by the maximum area of that amino acid type from Tien et al.
   2013 (PLOS ONE 8:e80635, Table 1, ALLOWED region: Gly-X-Gly tripeptides
   surveyed over allowed backbone conformations). Those maxima were
   measured with DSSP, so values here are close to but not the same as DSSP.
   Heavy atoms of the standard amino acids only: no hydrogens, waters,
   ligands or ions. In the browser the module exposes window.FoldspaceSasa. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceSasa = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PROBE_RADIUS = 1.4, POINTS = 92, MAX_ATOMS = 20000;
  const RADII = {C: 1.70, N: 1.55, O: 1.52, S: 1.80}; // Bondi
  const MAX_ASA = {ALA: 129, ARG: 274, ASN: 195, ASP: 193, CYS: 167, GLN: 225, GLU: 223, GLY: 104, HIS: 224, ILE: 197,
    LEU: 201, LYS: 236, MET: 224, PHE: 240, PRO: 159, SER: 155, THR: 172, TRP: 285, TYR: 263, VAL: 174};
    const isAmino = resn => Object.prototype.hasOwnProperty.call(MAX_ASA, resn);

  // Element of a PDB atom name when the element column is empty.
  function elementOf(name) {
    return /^[0-9]/.test(name) ? name[1] : name[0];
  }

  // Heavy atoms of the standard amino acids, first model, alternate
  // location A / blank only. PDB fixed columns; mmCIF _atom_site loops.
  function parseAtoms(text, format) {
    const atoms = [], rows = String(text || '').split('\n');
    const put = (name, resn, chain, resi, xyz, element) => {
      const sym = (element || elementOf(name)).toUpperCase();
      if (!isAmino(resn) || sym === 'H' || !Number.isInteger(resi) || !xyz.every(Number.isFinite) || !Number.isFinite(RADII[sym])) return;
      atoms.push({name, resn, chain, resi, element: sym, xyz});
    };
    if (format === 'cif' || format === 'mmcif') {
      let i = 0;
      while (i < rows.length) {
        if (rows[i].trim() !== 'loop_') { i++; continue; }
        const tags = [];
        let j = i + 1;
        while (j < rows.length && rows[j].trim().startsWith('_')) tags.push(rows[j++].trim());
        if (!tags.includes('_atom_site.label_atom_id')) { i = j; continue; }
        const col = (...names) => tags.indexOf(names.find(n => tags.includes(n)));
        const atomCol = col('_atom_site.label_atom_id', '_atom_site.auth_atom_id'), altCol = tags.indexOf('_atom_site.label_alt_id');
        const compCol = col('_atom_site.label_comp_id'), chainCol = col('_atom_site.auth_asym_id', '_atom_site.label_asym_id');
        const resCol = col('_atom_site.auth_seq_id', '_atom_site.label_seq_id'), modelCol = tags.indexOf('_atom_site.pdbx_PDB_model_num');
        const xCol = tags.indexOf('_atom_site.Cartn_x'), yCol = tags.indexOf('_atom_site.Cartn_y'), zCol = tags.indexOf('_atom_site.Cartn_z');
        const typeCol = tags.indexOf('_atom_site.type_symbol');
        while (j < rows.length && rows[j].trim() && !rows[j].trim().startsWith('#')) {
          const tk = rows[j].trim().split(/\s+/); j++;
          if (modelCol >= 0 && tk[modelCol] !== '1') continue;
          if (altCol >= 0 && tk[altCol] !== '.' && tk[altCol] !== 'A' && tk[altCol] !== '?') continue;
          put(tk[atomCol], tk[compCol], (tk[chainCol] || 'A').replace(/"/g, ''), parseInt(tk[resCol], 10),
            [Number(tk[xCol]), Number(tk[yCol]), Number(tk[zCol])], typeCol >= 0 ? tk[typeCol] : '');
        }
        i = j;
      }
    } else {
      for (const line of rows) {
        if (!line.startsWith('ATOM') || (line[16] !== ' ' && line[16] !== 'A')) continue;
        put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))], line.length > 77 ? line.substr(76, 2).trim() : '');
      }
    }
    return atoms;
  }

  // `n` points spread evenly over the unit sphere by a Fibonacci spiral.
  function spherePoints(n) {
    const golden = Math.PI * (3 - Math.sqrt(5)), points = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, ring = Math.sqrt(Math.max(0, 1 - y * y)), phi = i * golden;
      points.push([Math.cos(phi) * ring, y, Math.sin(phi) * ring]);
    }
    return points;
  }

  // Shrake-Rupley. Throws for more than MAX_ATOMS atoms: the neighbour
  // search is a full pair scan.
  function atomAreas(atoms) {
    if (atoms.length > MAX_ATOMS) throw new Error(`结构过大（${atoms.length} 个原子），溶剂可及性最多计算 ${MAX_ATOMS} 个原子。`);
    const mesh = spherePoints(POINTS), reach = atoms.map(atom => RADII[atom.element] + PROBE_RADIUS);
    const areas = new Array(atoms.length).fill(0);
    atoms.forEach((atom, i) => {
      const neighbours = [];
      for (let j = 0; j < atoms.length; j++) {
        if (j === i) continue;
        const limit = reach[i] + RADII[atoms[j].element] + PROBE_RADIUS, d = sub(atom.xyz, atoms[j].xyz);
        if (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] < limit * limit) neighbours.push([j, RADII[atoms[j].element] + PROBE_RADIUS]);
      }
      let free = 0;
      for (const p of mesh) {
        const point = atom.xyz.map((value, k) => value + reach[i] * p[k]);
        if (neighbours.every(([j, r]) => sq(sub(point, atoms[j].xyz)) >= r * r)) free += 1;
      }
      areas[i] = 4 * Math.PI * reach[i] * reach[i] * free / POINTS;
    });
    return areas;
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], sq = a => a[0] * a[0] + a[1] * a[1] + a[2] * a[2];

  // Per chain in file order; residues need a CA. `mean` is the mean RSA,
  // `total` the area in Å².
  function compute(atoms) {
    const areas = atomAreas(atoms || []), chains = [], index = new Map();
    (atoms || []).forEach((atom, i) => {
      const key = atom.chain + '\n' + atom.resi;
      let chain = index.get(atom.chain);
      if (!chain) { chain = {chain: atom.chain, residues: []}; index.set(atom.chain, chain); chains.push(chain); }
      let residue = index.get(key);
      if (!residue) { residue = {chain: atom.chain, resi: atom.resi, resn: atom.resn, sasa: 0, rsa: 0, complete: false}; index.set(key, residue); chain.residues.push(residue); }
      residue.sasa += areas[i];
      if (atom.name === 'CA') residue.complete = true; // a residue without a CA is not a residue
    });
    chains.forEach(chain => {
      chain.residues = chain.residues.filter(residue => residue.complete);
      chain.residues.forEach(residue => { residue.rsa = residue.sasa / MAX_ASA[residue.resn]; });
      chain.mean = chain.residues.length ? chain.residues.reduce((sum, residue) => sum + residue.rsa, 0) / chain.residues.length : 0;
    });
    return {total: areas.reduce((sum, area) => sum + area, 0), chains};
  }
  return {PROBE_RADIUS, POINTS, MAX_ATOMS, RADII, MAX_ASA, parseAtoms, spherePoints, atomAreas, compute};
});
