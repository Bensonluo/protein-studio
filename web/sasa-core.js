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
   A second normalisation follows PyMOL's get_sasa_relative: the reference is the
   residue's own area in an isolated tripeptide (with its two sequence
   neighbours), measured with the same algorithm and radii.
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
    // Hydrophobic residue set of Amann et al. 2026 (Protein Sci, DOI 10.1002/pro.70614): the
  // hydrophobic surface fraction is the area of these residues over the total area.
  const HYDROPHOBIC = new Set(['CYS', 'ALA', 'VAL', 'ILE', 'LEU', 'MET', 'PHE', 'TRP', 'TYR', 'PRO']);
  const BACKBONE = new Set(['N', 'CA', 'C', 'O', 'OXT']); // backbone atoms with the C-terminal oxygen; the rest is the side chain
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
        if (line.startsWith('ENDMDL')) break; // an ensemble files every model after the first; only the first is analysed, as the mmCIF branch does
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
  // `total` the area in Å², `hydrophobic` the area of the hydrophobic residues and
  // `hydrophobicFraction` its share of `total`.
  function compute(atoms) {
    const areas = atomAreas(atoms || []), chains = [], index = new Map();
    (atoms || []).forEach((atom, i) => {
      const key = atom.chain + '\n' + atom.resi;
      let chain = index.get(atom.chain);
      if (!chain) { chain = {chain: atom.chain, residues: []}; index.set(atom.chain, chain); chains.push(chain); }
      let residue = index.get(key);
      if (!residue) { residue = {chain: atom.chain, resi: atom.resi, resn: atom.resn, sasa: 0, rsa: 0, rsaTripeptide: 0, sasaSide: 0, rsaSideTripeptide: 0, atoms: [], complete: false}; index.set(key, residue); chain.residues.push(residue); }
      residue.sasa += areas[i];
      if (!BACKBONE.has(atom.name)) residue.sasaSide += areas[i]; // side chain, as PyMOL get_sasa_relative(subsele='sidechain')
      residue.atoms.push(i);
      if (atom.name === 'CA') residue.complete = true; // a residue without a CA is not a residue
    });
    chains.forEach(chain => {
      chain.residues = chain.residues.filter(residue => residue.complete);
      chain.residues.forEach(residue => { residue.rsa = residue.sasa / MAX_ASA[residue.resn]; });
      chain.residues.forEach((residue, k) => {
        const middle = [chain.residues[k - 1], residue, chain.residues[k + 1]].filter(Boolean).flatMap(neighbour => neighbour.atoms);
        const isolated = atomAreas(middle.map(i => atoms[i]));
        const exposed = residue.atoms.filter(i => !BACKBONE.has(atoms[i].name)).reduce((sum, i) => sum + isolated[middle.indexOf(i)], 0);
        residue.rsaSideTripeptide = exposed ? residue.sasaSide / exposed : 0;
        residue.rsaTripeptide = residue.sasa / residue.atoms.reduce((sum, i) => sum + isolated[middle.indexOf(i)], 0);
      });
      chain.hydrophobic = chain.residues.reduce((sum, residue) => sum + (HYDROPHOBIC.has(residue.resn) ? residue.sasa : 0), 0);
      chain.hydrophobicFraction = chain.hydrophobic / chain.residues.reduce((sum, residue) => sum + residue.sasa, 0);
      chain.meanSideTripeptide = chain.residues.reduce((sum, residue) => sum + residue.rsaSideTripeptide, 0) / (chain.residues.length || 1);
      chain.meanTripeptide = chain.residues.reduce((sum, residue) => sum + residue.rsaTripeptide, 0) / (chain.residues.length || 1);
      chain.mean = chain.residues.length ? chain.residues.reduce((sum, residue) => sum + residue.rsa, 0) / chain.residues.length : 0;
    });
    const total = areas.reduce((sum, area) => sum + area, 0), hydrophobic = chains.reduce((sum, chain) => sum + chain.hydrophobic, 0);
    return {total, hydrophobic, hydrophobicFraction: total ? hydrophobic / total : 0, chains};
  }
  // Per-residue table, one row per residue in chain order (the per-residue listing
  // of PyMOL get_sasa_relative with outfile).
  function table(result) {
    const fixed = value => value.toFixed(3);
    return [['chain', 'resi', 'resn', 'sasa_A2', 'relative_tien', 'relative_tripeptide', 'relative_sidechain', 'hydrophobic'],
      ...(result?.chains || []).flatMap(chain => chain.residues.map(residue => [chain.chain, residue.resi, residue.resn,
        fixed(residue.sasa), fixed(residue.rsa), fixed(residue.rsaTripeptide), fixed(residue.rsaSideTripeptide), HYDROPHOBIC.has(residue.resn) ? 1 : 0]))];
  }
  return {table, PROBE_RADIUS, POINTS, MAX_ATOMS, RADII, MAX_ASA, HYDROPHOBIC, parseAtoms, spherePoints, atomAreas, compute};
});
