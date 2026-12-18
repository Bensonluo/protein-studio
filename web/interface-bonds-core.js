/* Interface salt bridges and polar contacts — pure functions, no DOM.
   Salt bridge: a charged nitrogen (Lys NZ, Arg NE/NH1/NH2) within 4.0 Å of
   a charged oxygen (Asp OD1/OD2, Glu OE1/OE2) — Barlow & Thornton 1983,
   J Mol Biol 168:429-448 (restated in Donald et al. 2011, Proteins
   39:1871-1881). Polar contact: a donor heavy atom within 3.5 Å of an
   acceptor heavy atom. Predicted structures carry no hydrogens, so this is
   a distance-only approximation of a hydrogen bond; backbone amide contacts
   are additionally graded by geometry. The amide hydrogen is placed 1.0 Å
   from N opposite the C(i-1) and Cα directions (as DSSP places it); the
   precise criterion is Baker & Hubbard 1984 (H···A ≤ 2.5 Å, D-H···A angle
   ≥ 120°), relaxed by the tolerances of ChimeraX hbonds (distSlop 0.4 Å,
   angleSlop 20°). Groups whose hydrogen position the heavy atoms do not fix
   (rotatable hydroxyls, or a missing neighbour) stay distance-only and are
   graded unknown. Only pairs on different chains are reported; standard
   amino acids only. In the browser the module exposes
   window.FoldspaceInterfaceBonds. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceInterfaceBonds = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SALT_CUTOFF = 4.0, POLAR_CUTOFF = 3.5, MAX_ROWS = 200;
  const H_DISTANCE = 2.5, H_ANGLE = 120, DIST_SLOP = 0.4, ANGLE_SLOP = 20, N_H = 1.0;
  const GRADE = ['precise', 'relaxed', 'poor'];
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const CHARGED_N = {LYS:['NZ'], ARG:['NE','NH1','NH2']};
  const NUCLEIC = ['A','C','G','U','I','DA','DC','DG','DT','DI']; // standard RNA and DNA residues, the names a protein-nucleic acid analysis reads in addition
  // Modified nucleotides mapped to the base they derive from (the eleven modifications of yeast tRNA Phe, PDB 1EHZ): they are read with the standard ones and pair and accept contacts as their parent base. Modified atoms keep the ring names of the parent, so no geometry changes.
  const MODIFIED = {'1MA':'A', '2MG':'G', '5MC':'C', '5MU':'U', '7MG':'G', H2U:'U', M2G:'G', OMC:'C', OMG:'G', PSU:'U', YYG:'G'};
  const NUCLEOTIDES = NUCLEIC.concat(Object.keys(MODIFIED)); // standard and modified residues, the names the nucleic-acid analyses read
  const PHOSPHATE = new Set(['O1P','O2P','OP1','OP2']); // the two charged oxygens of a phosphodiester group (PDB v2 and v3 names)
  // Donor and acceptor nitrogens and oxygens of the bases (the Watson-Crick and Hoogsteen edges); the sugar and the backbone are not base atoms.
  const BASE = {A:{donor:['N6'], acceptor:['N1','N3','N7']}, G:{donor:['N1','N2'], acceptor:['N3','N7','O6']}, I:{donor:['N1'], acceptor:['N3','N7']},
    C:{donor:['N4'], acceptor:['N3','O2']}, U:{donor:['N3'], acceptor:['O2','O4']}};
  const BASE_OF = Object.assign({DA:'A', DG:'G', DI:'I', DC:'C', DT:'U', A:'A', G:'G', I:'I', C:'C', U:'U'}, MODIFIED);
  const CHARGED_O = {ASP:['OD1','OD2'], GLU:['OE1','OE2']};
  const DONOR = {LYS:['NZ'], ARG:['NE','NH1','NH2'], ASN:['ND2'], GLN:['NE2'], HIS:['ND1','NE2'], TRP:['NE1'], SER:['OG'], THR:['OG1'], TYR:['OH']};
  const ACCEPTOR = {ASP:['OD1','OD2'], GLU:['OE1','OE2'], ASN:['OD1'], GLN:['OE1'], HIS:['ND1','NE2'], SER:['OG'], THR:['OG1'], TYR:['OH']};
  const isDonor = a => a.name==='N' ? a.resn!=='PRO' : (DONOR[a.resn]||[]).includes(a.name);
  const isAcceptor = a => a.name==='O' || a.name==='OXT' || (ACCEPTOR[a.resn]||[]).includes(a.name);
  const isChargedN = a => (CHARGED_N[a.resn]||[]).includes(a.name);
  const isChargedO = a => (CHARGED_O[a.resn]||[]).includes(a.name);
  const distance = (a, b) => Math.hypot(a.xyz[0]-b.xyz[0], a.xyz[1]-b.xyz[1], a.xyz[2]-b.xyz[2]);

  // Protein heavy atoms of the first model, alternate location A / blank
  // only. PDB fixed columns; mmCIF _atom_site loops. `extra` names further
  // residues to read (NUCLEIC for the protein-nucleic acid analysis); the
  // default stays amino acids only.
  function parseHeavyAtoms(text, format, extra) {
    const out = [], rows = String(text || '').split('\n'), wanted = extra ? new Set([...AMINO, ...extra]) : AMINO;
    const put = (name, resn, chain, resi, xyz) => {
      if (wanted.has(resn) && Number.isInteger(resi) && xyz.every(Number.isFinite)) out.push({name, resn, chain: chain || 'A', resi, xyz});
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
        while (j < rows.length && rows[j].trim() && !rows[j].trim().startsWith('#')) {
          const tk = rows[j].trim().split(/\s+/); j++;
          if (modelCol >= 0 && tk[modelCol] !== '1') continue;
          if (altCol >= 0 && tk[altCol] !== '.' && tk[altCol] !== 'A' && tk[altCol] !== '?') continue;
          put(tk[atomCol], tk[compCol], (tk[chainCol]||'').replace(/"/g, ''), parseInt(tk[resCol], 10), [Number(tk[xCol]), Number(tk[yCol]), Number(tk[zCol])]);
        }
        i = j;
      }
      return out;
    }
    for (const line of rows) {
      if (line.startsWith('ENDMDL')) break; // an ensemble: only the first model is analysed, as the mmCIF branch does
      if (!(line.startsWith('ATOM') || line.startsWith('HETATM'))) continue;
      if (line[16] !== ' ' && line[16] !== 'A') continue;
      put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))]);
    }
    return out;
  }

  // Amide hydrogen of a backbone N: 1.0 Å from N, opposite the bisector of
  // the unit vectors to the preceding residue's C and to its own Cα. Null
  // when either neighbour is missing or the atom is not a backbone donor.
  function hydrogen(atom, byResidue) {
    if (atom.name !== 'N' || !isDonor(atom)) return null;
    const unit = other => {
      if (!other) return null;
      const v = [other.xyz[0] - atom.xyz[0], other.xyz[1] - atom.xyz[1], other.xyz[2] - atom.xyz[2]], length = Math.hypot(v[0], v[1], v[2]);
      return length > 0 ? v.map(c => c / length) : null;
    };
    const toCa = unit(byResidue.get(`${atom.chain}|${atom.resi}`)?.get('CA')), toC = unit(byResidue.get(`${atom.chain}|${atom.resi - 1}`)?.get('C'));
    if (!toCa || !toC) return null;
    const bisector = toCa.map((value, k) => -(value + toC[k])), size = Math.hypot(bisector[0], bisector[1], bisector[2]);
    if (size < 1e-6) return null;
    return atom.xyz.map((value, k) => value + N_H * bisector[k] / size);
  }
  const byResidue = atoms => {
    const map = new Map();
    for (const atom of atoms) {
      const key = `${atom.chain}|${atom.resi}`;
      if (!map.has(key)) map.set(key, new Map());
      map.get(key).set(atom.name, atom);
    }
    return map;
  };

  // Pairs between two atom lists within a cutoff that satisfy a predicate.
  function pairs(left, right, cutoff, test) {
    const found = [];
    for (const a of left) for (const b of right) {
      const d = distance(a, b);
      if (d <= cutoff && test(a, b)) found.push({a, b, distance: d});
    }
    return found;
  }

  // Geometry of one contact for every direction in which its hydrogen
  // position is fixed: the best grade seen, with the angle at the hydrogen
  // and the H···A distance of that grade. Null when no direction can be judged.
  function geometry(a, b, hyd) {
    let best = null;
    for (const [donor, acceptor] of [[a, b], [b, a]]) {
      const h = hyd.get(donor);
      if (!h || !isAcceptor(acceptor)) continue;
      const toDonor = donor.xyz.map((value, k) => value - h[k]), toAcceptor = acceptor.xyz.map((value, k) => value - h[k]);
      const hDistance = Math.hypot(toAcceptor[0], toAcceptor[1], toAcceptor[2]);
      const cosine = (toDonor[0] * toAcceptor[0] + toDonor[1] * toAcceptor[1] + toDonor[2] * toAcceptor[2]) / (N_H * hDistance);
      const angle = Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
      const grade = hDistance <= H_DISTANCE && angle >= H_ANGLE ? 'precise' : hDistance <= H_DISTANCE + DIST_SLOP && angle >= H_ANGLE - ANGLE_SLOP ? 'relaxed' : 'poor';
      if (!best || grade === 'precise' || (grade === 'relaxed' && best.grade !== 'precise')) best = {grade, angle, hDistance};
    }
    return best;
  }

  // Atom pairs become one row per residue pair and type, keeping the closest
  // atoms; graded contacts keep the best-graded pair and rank after that.
  function groupPairs(found, type) {
    const best = new Map();
    for (const {a, b, distance, geometry: geo} of found) {
      const [first, second] = a.chain < b.chain || (a.chain === b.chain && a.resi <= b.resi) ? [a, b] : [b, a];
      const key = `${first.chain}|${first.resi}|${second.chain}|${second.resi}`;
      const row = {type, first, second, atoms: `${a.name}–${b.name}`, distance, geometry: geo || null};
      const rank = row => (row.geometry ? GRADE.indexOf(row.geometry.grade) : GRADE.length);
      const held = best.get(key);
      if (!held || rank(row) < rank(held) || (rank(row) === rank(held) && distance < held.distance)) best.set(key, row);
    }
    return [...best.values()];
  }
  // left / right are atom lists of one structure each; cross-chain pairs only.
  // All atoms (not only the capable ones) supply the hydrogen neighbours.
  function find(left, right, cutoffs = [SALT_CUTOFF, POLAR_CUTOFF], all = left) {
    const [saltCut, polarCut] = cutoffs;
    const cross = f => f.filter(({a, b}) => a.chain !== b.chain);
    const salt = cross(pairs(left, right, saltCut, (a, b) => (isChargedN(a) && isChargedO(b)) || (isChargedO(a) && isChargedN(b))));
    const residues = byResidue(all), positions = new Map();
    const hydrogenOf = atom => {
      if (!positions.has(atom)) positions.set(atom, hydrogen(atom, residues));
      return positions.get(atom);
    };
    const polar = cross(pairs(left, right, polarCut, (a, b) => (isDonor(a) && isAcceptor(b)) || (isDonor(b) && isAcceptor(a))))
      .map(pair => ({...pair, geometry: geometry(pair.a, pair.b, new Map([[pair.a, hydrogenOf(pair.a)], [pair.b, hydrogenOf(pair.b)]]))}));
    const saltKeys = new Set(salt.map(({a, b}) => `${a.chain}|${a.resi}|${b.chain}|${b.resi}`));
    const isSalt = ({a, b}) => saltKeys.has(`${a.chain}|${a.resi}|${b.chain}|${b.resi}`) || saltKeys.has(`${b.chain}|${b.resi}|${a.chain}|${a.resi}`);
    return [...groupPairs(salt, 'salt'), ...groupPairs(polar.filter(f => !isSalt(f)), 'polar')];
  }
  // Protein-nucleic acid contacts, the two groups a protein-DNA or protein-RNA
  // interface is read in: a salt bridge from a charged Lys or Arg nitrogen to
  // a phosphate oxygen (the 4.0 A of the amino-acid bridge, the phosphate
  // being the anion that stands in for Asp and Glu), a hydrogen bond from any
  // other protein donor (Ser, Thr, Tyr hydroxyls, Asn, Gln, His, Trp side
  // chains, backbone amide) to a phosphate oxygen within 3.5 A, and a contact
  // between a protein donor or acceptor and a base donor or acceptor within
  // 3.5 A (both distance only: no hydrogens, so no geometry). A residue pair
  // that makes a salt bridge is not repeated as a hydrogen bond. Nucleotides count when they
  // form a chain (a neighbour numbered one less or more on the same chain), as
  // in the ligand analysis; an isolated nucleotide is a ligand. Cross-chain only.
  function computeNucleic(atoms) {
    const list = atoms || [], protein = list.filter(a => AMINO.has(a.resn)), numbered = new Set();
    list.forEach(a => { if (NUCLEOTIDES.includes(a.resn)) numbered.add(`${a.chain}|${a.resi}`); });
    const isChain = a => NUCLEOTIDES.includes(a.resn) && (numbered.has(`${a.chain}|${a.resi - 1}`) || numbered.has(`${a.chain}|${a.resi + 1}`));
    const nucleic = list.filter(isChain);
    if (!protein.length || !nucleic.length) return {rows: [], phosphate: 0, phosphateH: 0, base: 0, nucleotides: 0, chains: [], truncated: 0};
    const baseOf = a => BASE[BASE_OF[a.resn]] || {};
    const salt = pairs(protein, nucleic, SALT_CUTOFF, (a, b) => isChargedN(a) && PHOSPHATE.has(b.name)).filter(({a, b}) => a.chain !== b.chain);
    const saltKeys = new Set(salt.map(({a, b}) => `${a.chain}|${a.resi}|${b.chain}|${b.resi}`));
    const isSalt = ({a, b}) => saltKeys.has(`${a.chain}|${a.resi}|${b.chain}|${b.resi}`);
    const phosphateH = pairs(protein, nucleic, POLAR_CUTOFF, (a, b) => isDonor(a) && PHOSPHATE.has(b.name)).filter(({a, b}) => a.chain !== b.chain).filter(pair => !isSalt(pair));
    const contacts = pairs(protein, nucleic, POLAR_CUTOFF, (a, b) => (isDonor(a) && (baseOf(b).acceptor || []).includes(b.name)) || (isAcceptor(a) && (baseOf(b).donor || []).includes(b.name))).filter(({a, b}) => a.chain !== b.chain);
    const grouped = [...groupPairs(salt, 'phosphate'), ...groupPairs(phosphateH, 'phosphate-h'), ...groupPairs(contacts, 'base')], rows = grouped.slice(0, MAX_ROWS); // one row per residue pair and type, then capped
    return {rows, phosphate: rows.filter(row => row.type === 'phosphate').length, base: rows.filter(row => row.type === 'base').length, phosphateH: rows.filter(row => row.type === 'phosphate-h').length,
      nucleotides: new Set(nucleic.map(a => `${a.chain}|${a.resi}`)).size, chains: [...new Set(nucleic.map(a => a.chain))].sort(),
      truncated: grouped.length - rows.length};
  }
  function compute(atoms, options = {}) {
    // Only atoms that can carry a donor, acceptor or charge matter; a Cα-only
    // file has none and is refused rather than reported as "no bonds".
    const list = atoms || [];
    const capable = list.filter(a => isDonor(a) || isAcceptor(a) || isChargedN(a) || isChargedO(a));
    if (!capable.length) throw new Error('结构中没有可分析的重原子（仅 Cα 或空文件）');
    const rows = find(capable, capable, options.cutoffs, list);
    if (!rows.length) return {rows: [], salt: 0, polar: 0, precise: 0, relaxed: 0, poor: 0, unknown: 0, truncated: 0, chains: [...new Set(capable.map(a => a.chain))]};
    // Salt bridges first, then the order in which the pairs occur in the file.
    const shown = rows.slice(0, MAX_ROWS), grade = g => shown.filter(r => r.type === 'polar' && r.geometry?.grade === g).length;
    return {rows: shown, salt: shown.filter(r => r.type === 'salt').length, polar: shown.filter(r => r.type === 'polar').length,
      precise: grade('precise'), relaxed: grade('relaxed'), poor: grade('poor'), unknown: shown.filter(r => r.type === 'polar' && !r.geometry).length,
      truncated: Math.max(0, rows.length - MAX_ROWS), chains: [...new Set(capable.map(a => a.chain))]};
  }
  return {SALT_CUTOFF, POLAR_CUTOFF, H_DISTANCE, H_ANGLE, DIST_SLOP, ANGLE_SLOP, MAX_ROWS, parseHeavyAtoms, hydrogen, find, compute, computeNucleic, NUCLEIC, MODIFIED, NUCLEOTIDES};
});
