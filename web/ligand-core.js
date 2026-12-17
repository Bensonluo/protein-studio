/* Ligands and their binding residues — pure functions, no DOM.
   A ligand is every residue that is neither a standard amino acid nor
   water (small molecules, ions, nucleotides, glycans). Its binding residues
   are the amino-acid residues with any heavy atom within `cutoff` of any
   ligand heavy atom — the ChimeraX `select zone <ligand> <cutoff>
   residues true` rule: a residue counts as soon as one of its atoms is in
   the zone. The default 4.0 A is a common pocket definition and is a
   setting, not a physical constant. Only heavy atoms are considered.
   In the browser the module exposes window.FoldspaceLigand. */
(function (root, factory) {
  const lib = factory(root.FoldspaceInterfaceBonds);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceLigand = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bonds) {
  'use strict';
  const CUTOFF = 4, MAX_LIGANDS = 200, MAX_ATOMS = 3000;
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const WATER = new Set(['HOH','WAT','DOD','H2O']);
  const distance = (a, b) => Math.hypot(a.xyz[0]-b.xyz[0], a.xyz[1]-b.xyz[1], a.xyz[2]-b.xyz[2]);
  const heavy = (name, element) => element ? element.toUpperCase() !== 'H' : !/^\d*H\d*[ABGDEZ]?\d*$/i.test(name);

  // Every heavy atom of the first model, alternate location A / blank only,
  // amino acids and everything else alike. PDB fixed columns or mmCIF.
  function parseAtoms(text, format) {
    const out = [], rows = String(text || '').split('\n');
    const put = (name, resn, chain, resi, xyz, element) => {
      if (Number.isInteger(resi) && xyz.every(Number.isFinite) && heavy(name, element)) out.push({name, resn, chain: chain || 'A', resi, xyz});
    };
    if (format === 'cif' || format === 'mmcif') {
      for (let i = 0; i < rows.length; i++) {
        if (rows[i].trim() !== 'loop_') continue;
        const tags = [];
        let j = i + 1;
        while (j < rows.length && rows[j].trim().startsWith('_')) tags.push(rows[j++].trim());
        if (!tags.includes('_atom_site.label_atom_id')) { i = j; continue; }
        const col = name => tags.indexOf(name), model = col('_atom_site.pdbx_PDB_model_num'), alt = col('_atom_site.label_alt_id'), symbol = col('_atom_site.type_symbol');
        const atom = col('_atom_site.label_atom_id'), comp = col('_atom_site.label_comp_id'), asym = Math.max(col('_atom_site.auth_asym_id'), col('_atom_site.label_asym_id')), seq = Math.max(col('_atom_site.auth_seq_id'), col('_atom_site.label_seq_id'));
        while (j < rows.length && rows[j].trim() && !rows[j].trim().startsWith('#')) {
          const tk = rows[j].trim().split(/\s+/); j++;
          if (model >= 0 && tk[model] !== '1') continue;
          if (alt >= 0 && tk[alt] !== '.' && tk[alt] !== 'A' && tk[alt] !== '?') continue;
          put(tk[atom], tk[comp], (tk[asym]||'').replace(/"/g, ''), parseInt(tk[seq], 10), [Number(tk[tags.indexOf('_atom_site.Cartn_x')]), Number(tk[tags.indexOf('_atom_site.Cartn_y')]), Number(tk[tags.indexOf('_atom_site.Cartn_z')])], symbol >= 0 ? tk[symbol] : '');
        }
        i = j;
      }
      return out;
    }
    for (const line of rows) {
      if (!(line.startsWith('ATOM') || line.startsWith('HETATM'))) continue;
      if (line[16] !== ' ' && line[16] !== 'A') continue;
      put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))], line.substr(76, 2).trim());
    }
    return out;
  }

  function compute(all, options = {}) {
    const cutoff = Number.isFinite(options.cutoff) && options.cutoff > 0 ? options.cutoff : CUTOFF;
    const atoms = (all || []).filter(atom => AMINO.has(atom.resn) || !WATER.has(atom.resn));
    if (!atoms.length) throw new Error('结构中没有可分析的重原子（空文件或非蛋白链）');
    const protein = atoms.filter(atom => AMINO.has(atom.resn));
    const groups = new Map(); // chain|resi|resn -> ligand atoms
    for (const atom of atoms) {
      if (AMINO.has(atom.resn)) continue;
      const key = `${atom.chain}\u0000${atom.resi}\u0000${atom.resn}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(atom);
    }
    const residues = new Map(); // chain|resi -> protein atoms of one residue
    for (const atom of protein) {
      const key = `${atom.chain}\u0000${atom.resi}`;
      if (!residues.has(key)) residues.set(key, []);
      residues.get(key).push(atom);
    }
    const ligands = [...groups.keys()].sort();
    const rows = ligands.slice(0, MAX_LIGANDS).map(key => {
      const own = groups.get(key), first = own[0];
      const contacts = [];
      for (const [residueKey, list] of residues) {
        let nearest = Infinity;
        for (const a of own) for (const b of list) { const d = distance(a, b); if (d < nearest) nearest = d; }
        if (nearest <= cutoff) contacts.push({resn: list[0].resn, chain: list[0].chain, resi: list[0].resi, nearest});
      }
      contacts.sort((x, y) => x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1);
      const bound = contacts.length ? Math.min(...contacts.map(c => c.nearest)) : null;
      return {resn: first.resn, chain: first.chain, resi: first.resi, atoms: own.length, contacts, residues: contacts.length, nearest: bound};
    });
    // Ligands with the most binding residues first; ties keep residue number order.
    rows.sort((x, y) => y.residues - x.residues || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return {rows, total: ligands.length, truncated: ligands.length > MAX_LIGANDS, cutoff, proteinAtoms: protein.length, capped: atoms.length > MAX_ATOMS};
  }
  return {parseAtoms, compute, CUTOFF, MAX_LIGANDS};
});
