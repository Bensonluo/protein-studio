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
  // The interactions grouped by the pair of chains they cross, as PDBsum's
  // interface diagram counts the interaction types and the residues involved
  // on either side: one entry per pair, with the count of every type present.
  const PAIR_TYPES = ['salt', 'polar', 'pi-stack', 'cation-pi', 'ssbond', 'phosphate', 'phosphate-h', 'base', 'base-pair'];
  function byChainPair(result) {
    const rows = [...(result?.rows || []), ...((result?.aromatic && result.aromatic.rows) || []), ...(result?.disulfide || []), ...((result?.nucleic && result.nucleic.rows) || []), ...(result?.pairs || [])];
    const groups = new Map();
    for (const row of rows) {
      const chains = [...new Set([row.first.chain, row.second.chain])].sort(), key = chains.join('|');
      if (!groups.has(key)) groups.set(key, {key, chains, total: 0, counts: {}, residues: chains.map(() => new Set())});
      const group = groups.get(key);
      group.total++;
      group.counts[row.type] = (group.counts[row.type] || 0) + 1;
      group.residues[group.chains.indexOf(row.first.chain)].add(`${row.first.resn}\u0000${row.first.resi}`);
      group.residues[group.chains.indexOf(row.second.chain)].add(`${row.second.resn}\u0000${row.second.resi}`);
    }
    const types = PAIR_TYPES.filter(type => [...groups.values()].some(group => group.counts[type]));
    return {types, pairs: [...groups.values()].map(group => ({key: group.key, chains: group.chains, total: group.total, counts: group.counts,
      residues: Object.fromEntries(group.chains.map((chain, i) => [chain, group.residues[i].size]))}))
      .sort((x, y) => y.total - x.total || (x.key < y.key ? -1 : 1))};
  }
  // The same interactions grouped per residue pair, the residue-level view of
  // PDBsum's interface detail and of Arpeggio's residue fingerprints: the atom
  // contacts of one residue pair merge into one entry whatever their order,
  // with the count per type and the shortest distance.
  function residueOrder(side) { return `${side.chain}\u0000${String(+side.resi).padStart(8, '0')}\u0000${side.resi}`; }
  const residuePairKey = (a, b) => {const [first, second] = [a, b].sort((x, y) => residueOrder(x) < residueOrder(y) ? -1 : 1); return `${first.resn} ${first.chain}${first.resi} ↔ ${second.resn} ${second.chain}${second.resi}`;};
  byResiduePair.contacts = result => ((result || {}).contacts || []).filter(contact => contact.type === 'contact' && contact.total > 0);
  function byResiduePair(result) {
    const rows = [...(result?.rows || []), ...((result?.aromatic && result.aromatic.rows) || []), ...(result?.disulfide || []), ...((result?.nucleic && result.nucleic.rows) || []), ...(result?.pairs || [])];
    const groups = new Map();
    for (const row of rows) {
      const [first, second] = [row.first, row.second].sort((x, y) => residueOrder(x) < residueOrder(y) ? -1 : 1), key = `${first.resn} ${first.chain}${first.resi} ↔ ${second.resn} ${second.chain}${second.resi}`;
      if (!groups.has(key)) groups.set(key, {key, first: {resn: first.resn, chain: first.chain, resi: first.resi}, second: {resn: second.resn, chain: second.chain, resi: second.resi}, total: 0, counts: {}, minDistance: Infinity});
      const group = groups.get(key);
      group.total++;
      group.counts[row.type] = (group.counts[row.type] || 0) + 1;
      group.minDistance = Math.min(group.minDistance, row.distance);
    }
    for (const row of byResiduePair.contacts(result)) { // non-bonded contacts add their atom-pair count, not rows
      const key = residuePairKey(row.first, row.second);
      if (!groups.has(key)) groups.set(key, {key, first: row.first, second: row.second, total: 0, counts: {}, minDistance: Infinity});
      const group = groups.get(key);
      group.total += row.total;
      group.counts.contact = (group.counts.contact || 0) + row.total;
      group.minDistance = Math.min(group.minDistance, row.distance);
    }
    const later = (x, y) => residueOrder(x.first) < residueOrder(y.first) ? -1 : residueOrder(x.first) > residueOrder(y.first) ? 1 : residueOrder(x.second) < residueOrder(y.second) ? -1 : 1;
    return [...groups.values()].sort((x, y) => y.total - x.total || later(x, y))
      .map(group => ({...group, minDistance: +group.minDistance.toFixed(2)}));
  }
  // Disulfide bonds between two chains, the fourth interaction PDBsum lists
  // for a protein-protein interface: a pair of Cys SG at most SS_MAX apart,
  // the working rule of the disulfide card, with the CB-SG-SG'-CB' torsion (chi3)
  // when both CB are present.
  const SS_MAX = 2.5;
  function dihedralOf(p, q, r, t) {
    const b1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], b2 = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], b3 = [t[0] - r[0], t[1] - r[1], t[2] - r[2]];
    const n1 = [b1[1] * b2[2] - b1[2] * b2[1], b1[2] * b2[0] - b1[0] * b2[2], b1[0] * b2[1] - b1[1] * b2[0]], n2 = [b2[1] * b3[2] - b2[2] * b3[1], b2[2] * b3[0] - b2[0] * b3[2], b2[0] * b3[1] - b2[1] * b3[0]];
    const m = [n1[1] * b2[2] - n1[2] * b2[1], n1[2] * b2[0] - n1[0] * b2[2], n1[0] * b2[1] - n1[1] * b2[0]];
    const scale = (Math.hypot(...n1) * Math.hypot(...n2)) || 1, unitB2 = Math.hypot(...b2) || 1;
    return Math.atan2(m.reduce((sum, v, i) => sum + v * n2[i], 0) / unitB2, n1.reduce((sum, v, i) => sum + v * n2[i], 0)) * 180 / Math.PI;
  }
  function disulfides(atoms) {
    const list = atoms || [], sg = list.filter(atom => atom.resn === 'CYS' && atom.name === 'SG'), rows = [];
    for (let i = 0; i < sg.length; i++) for (let j = i + 1; j < sg.length; j++) {
      const [a, b] = [sg[i], sg[j]];
      if (a.chain === b.chain || distance(a, b) > SS_MAX) continue;
      const [first, second] = a.chain < b.chain ? [a, b] : [b, a], cb = own => list.find(atom => atom.chain === own.chain && atom.resi === own.resi && atom.name === 'CB');
      const [p, t] = [cb(first), cb(second)], point = own => ({resn: own.resn, chain: own.chain, resi: own.resi, name: 'SG', xyz: own.xyz});
      rows.push({type: 'ssbond', first: point(first), second: point(second), atoms: 'SG–SG', distance: distance(a, b), chi3: p && t ? dihedralOf(p.xyz, first.xyz, second.xyz, t.xyz) : null});
    }
    const order = (x, y) => x.first.chain < y.first.chain || (x.first.chain === y.first.chain && (+x.first.resi < +y.first.resi || (x.first.resi === y.first.resi && +x.second.resi < +y.second.resi))) ? -1 : 1;
    return rows.sort(order).slice(0, MAX_ROWS);
  }
  // A dashed line between two points, the chemistry convention for a non-covalent interaction: dashes of DASH
  // and gaps of GAP, whole periods only.
  const DASH = 0.45, GAP = 0.25;
  function dashes(a, b) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), count = Math.floor((length + 1e-9) / (DASH + GAP)), step = length > 0 ? 1 / length : 0, out = [];
    for (let i = 0; i < count; i++) out.push([0, DASH].map(t => {const f = (i * (DASH + GAP) + t) * step; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];}));
    return out;
  }
  // Non-bonded contacts, as HBPLUS and LIGPLOT define them for PDBsum: heavy-atom
  // pairs at most CONTACT_MAX apart where at least one atom is a carbon or a
  // sulphur, between two chains, counted per residue pair on a spatial grid.
  const CONTACT_MAX = 3.9, CONTACT_PAIRS = 1000; // the residue-pair list is capped, the card says so
  function nonBondedPairs(atoms) {
    const list = (atoms || []).filter(atom => atom.xyz && atom.xyz.every(Number.isFinite));
    const cell = Math.max(CONTACT_MAX, 4), keyOf = xyz => Math.floor(xyz[0] / cell) + ',' + Math.floor(xyz[1] / cell) + ',' + Math.floor(xyz[2] / cell), grid = new Map();
    list.forEach((atom, i) => {const k = keyOf(atom.xyz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);});
    const groups = new Map();
    list.forEach((a, i) => {
      const [x, y, z] = a.xyz.map(v => Math.floor(v / cell));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const j of grid.get((x + dx) + ',' + (y + dy) + ',' + (z + dz)) || []) {
          if (j <= i) continue;
          const b = list[j];
          if (a.chain === b.chain || (!'CS'.includes(a.name[0]) && !'CS'.includes(b.name[0]))) continue;
          const d = distance(a, b);
          if (d > CONTACT_MAX) continue;
          const [first, second] = residueOrder(a) < residueOrder(b) ? [a, b] : [b, a], key = first.chain + first.resi + '|' + second.chain + second.resi;
          if (!groups.has(key)) groups.set(key, {type: 'contact', first: {resn: first.resn, chain: first.chain, resi: first.resi}, second: {resn: second.resn, chain: second.chain, resi: second.resi}, total: 0, distance: Infinity, atoms: [[], []]});
          const group = groups.get(key);
          group.total++;
          group.distance = Math.min(group.distance, d);
          group.atoms[first === a ? 0 : 1].push(a.name);
          group.atoms[first === a ? 1 : 0].push(b.name);
        }
      }
    });
    return [...groups.values()].map(group => ({...group, firstAtoms: [...new Set(group.atoms[0])].sort(), secondAtoms: [...new Set(group.atoms[1])].sort(), atoms: undefined, distance: +group.distance.toFixed(2)}))
      .sort((x, y) => y.total - x.total || residueOrder(x.first) < residueOrder(y.first) ? -1 : residueOrder(x.first) > residueOrder(y.first) ? 1 : residueOrder(x.second) < residueOrder(y.second) ? -1 : 1).slice(0, CONTACT_PAIRS);
  }
  return {SALT_CUTOFF, POLAR_CUTOFF, H_DISTANCE, H_ANGLE, DIST_SLOP, ANGLE_SLOP, MAX_ROWS, SS_MAX, CONTACT_MAX, CONTACT_PAIRS, PAIR_TYPES, byChainPair, byResiduePair, residuePairKey, disulfides, dashes, DASH, GAP, nonBondedPairs, parseHeavyAtoms, hydrogen, find, compute, computeNucleic, NUCLEIC, MODIFIED, NUCLEOTIDES};
});
