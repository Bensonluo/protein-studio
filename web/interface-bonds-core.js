/* Interface salt bridges and polar contacts — pure functions, no DOM.
   Salt bridge: a charged nitrogen (Lys NZ, Arg NE/NH1/NH2) within 4.0 Å of
   a charged oxygen (Asp OD1/OD2, Glu OE1/OE2) — Barlow & Thornton 1983,
   J Mol Biol 168:429-448 (restated in Donald et al. 2011, Proteins
   39:1871-1881). Polar contact: a donor heavy atom within 3.5 Å of an
   acceptor heavy atom. Predicted structures carry no hydrogens, so this
   is a distance-only approximation of a hydrogen bond (the full Baker &
   Hubbard 1984 criterion adds H···A < 2.5 Å and a D-H···A angle > 120°).
   Only pairs on different chains are reported; standard amino acids only.
   In the browser the module exposes window.FoldspaceInterfaceBonds. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceInterfaceBonds = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SALT_CUTOFF = 4.0, POLAR_CUTOFF = 3.5, MAX_ROWS = 200;
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const same = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  const CHARGED_N = {LYS:['NZ'], ARG:['NE','NH1','NH2']};
  const CHARGED_O = {ASP:['OD1','OD2'], GLU:['OE1','OE2']};
  const DONOR = {LYS:['NZ'], ARG:['NE','NH1','NH2'], ASN:['ND2'], GLN:['NE2'], HIS:['ND1','NE2'], TRP:['NE1'], SER:['OG'], THR:['OG1'], TYR:['OH']};
  const ACCEPTOR = {ASP:['OD1','OD2'], GLU:['OE1','OE2'], ASN:['OD1'], GLN:['OE1'], HIS:['ND1','NE2'], SER:['OG'], THR:['OG1'], TYR:['OH']};
  const isDonor = a => a.name==='N' ? a.resn!=='PRO' : (DONOR[a.resn]||[]).includes(a.name);
  const isAcceptor = a => a.name==='O' || a.name==='OXT' || (ACCEPTOR[a.resn]||[]).includes(a.name);
  const isChargedN = a => (CHARGED_N[a.resn]||[]).includes(a.name);
  const isChargedO = a => (CHARGED_O[a.resn]||[]).includes(a.name);
  const distance = (a, b) => Math.hypot(a.xyz[0]-b.xyz[0], a.xyz[1]-b.xyz[1], a.xyz[2]-b.xyz[2]);

  // Protein heavy atoms of the first model, alternate location A / blank
  // only. PDB fixed columns; mmCIF _atom_site loops.
  function parseHeavyAtoms(text, format) {
    const out = [], rows = String(text || '').split('\n');
    const put = (name, resn, chain, resi, xyz) => {
      if (AMINO.has(resn) && Number.isInteger(resi) && xyz.every(Number.isFinite)) out.push({name, resn, chain: chain || 'A', resi, xyz});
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
      if (!(line.startsWith('ATOM') || line.startsWith('HETATM'))) continue;
      if (line[16] !== ' ' && line[16] !== 'A') continue;
      put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))]);
    }
    return out;
  }

  // Pairs between two atom lists within a cutoff that satisfy a predicate.
  function pairs(left, right, cutoff, test) {
    const found = [];
    for (const a of left) for (const b of right) {
      const d = distance(a, b);
      if (d <= cutoff && test(a, b)) found.push({a, b, distance: d});
    }
    return found;
  }
  // Atom pairs become one row per residue pair and type, keeping the closest atoms.
  function groupPairs(found, type) {
    const best = new Map();
    for (const {a, b, distance} of found) {
      const [first, second] = a.chain < b.chain || (a.chain === b.chain && a.resi <= b.resi) ? [a, b] : [b, a];
      const key = `${first.chain}|${first.resi}|${second.chain}|${second.resi}`;
      if (!best.has(key) || distance < best.get(key).distance) best.set(key, {type, first, second, atoms: `${a.name}–${b.name}`, distance});
    }
    return [...best.values()];
  }
  // left / right are atom lists of one structure each; cross-chain pairs only.
  function find(left, right, cutoffs = [SALT_CUTOFF, POLAR_CUTOFF]) {
    const [saltCut, polarCut] = cutoffs;
    const cross = f => f.filter(({a, b}) => a.chain !== b.chain);
    const salt = cross(pairs(left, right, saltCut, (a, b) => (isChargedN(a) && isChargedO(b)) || (isChargedO(a) && isChargedN(b))));
    const polar = cross(pairs(left, right, polarCut, (a, b) => (isDonor(a) && isAcceptor(b)) || (isDonor(b) && isAcceptor(a))));
    const saltKeys = new Set(salt.map(({a, b}) => `${a.chain}|${a.resi}|${b.chain}|${b.resi}`));
    const isSalt = ({a, b}) => saltKeys.has(`${a.chain}|${a.resi}|${b.chain}|${b.resi}`) || saltKeys.has(`${b.chain}|${b.resi}|${a.chain}|${a.resi}`);
    return [...groupPairs(salt, 'salt'), ...groupPairs(polar.filter(f => !isSalt(f)), 'polar')];
  }
  function compute(atoms, options = {}) {
    // Only atoms that can carry a donor, acceptor or charge matter; a Cα-only
    // file has none and is refused rather than reported as "no bonds".
    const capable = (atoms || []).filter(a => isDonor(a) || isAcceptor(a) || isChargedN(a) || isChargedO(a));
    if (!capable.length) throw new Error('结构中没有可分析的重原子（仅 Cα 或空文件）');
    const rows = find(capable, capable, options.cutoffs);
    if (!rows.length) return {rows: [], salt: 0, polar: 0, truncated: 0, chains: [...new Set(capable.map(a => a.chain))]};
    // Salt bridges first, then the order in which the pairs occur in the file.
    return {rows: rows.slice(0, MAX_ROWS), salt: rows.filter(r => r.type === 'salt').length, polar: rows.filter(r => r.type === 'polar').length, truncated: Math.max(0, rows.length - MAX_ROWS), chains: [...new Set(capable.map(a => a.chain))]};
  }
  return {SALT_CUTOFF, POLAR_CUTOFF, MAX_ROWS, parseHeavyAtoms, find, compute};
});
