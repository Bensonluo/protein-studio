/* Helices from backbone hydrogen bonds — pure functions, no DOM.
   Implements the helix part of the DSSP algorithm (Kabsch & Sander 1983,
   Biopolymers 22:2577-2637) as described for the ChimeraX dssp command:
     - the amide hydrogen is virtual: 1.01 Å from N along the bisector of the
       vector opposite the bisector of C-N-CA and the vector opposite the C=O
       of the previous residue;
     - the hydrogen-bond energy between C=O of residue i and N-H of residue j
       is the Kabsch-Sander electrostatic expression; a bond exists when it is
       at or below the energy cutoff of -0.5 kcal/mol;
     - an n-turn at i means C=O(i) bonds to N-H(i+n), n = 3, 4, 5. Residue k is
       alpha-helix when both the 3- and 4-turns exist at k-1 and at k-2,
       3-10-helix when the 3-turns exist there, pi-helix when the 5-turns do
       (in that order of precedence);
     - helices shorter than 3 residues are not reported (ChimeraX
       minHelixLen default);
     - strands follow the bridge and ladder step of the same algorithm: with
       B(i, j) for a bond from C=O of i to N-H of j, residues x and y form a
       parallel bridge when B(x, y+1) and B(y+1, x+2), or B(y, x+1) and
       B(x+1, y+2); an antiparallel bridge when B(x, y) and B(y, x), or
       B(x, y+2) and B(y, x+2). Residue i lies in a ladder when any of these
       holds for (i-1, t) with any residue t, i.e. when it or a neighbour
       makes a bridge. Runs of at least 3 such residues that are not helical
       are reported as strands (ChimeraX minStrandLen default); bridges are
       looked for between all chains, never between residues less than three
       apart in one run.
   Helix takes precedence over strand. Proline has no amide hydrogen and only
   acts as an acceptor. In the browser the module exposes window.FoldspaceHelix. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceHelix = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ENERGY_CUTOFF = -0.5, MIN_HELIX_LENGTH = 3, MIN_STRAND_LENGTH = 3, N_H = 1.01, MAX_STRAND_RESIDUES = 3000, MAX_PARTNERS = 3;
  const TYPES = {H: 'alpha', G: '3-10', I: 'pi'};
  const LABELS = {alpha: 'α-螺旋', '3-10': '3₁₀-螺旋', pi: 'π-螺旋', strand: 'β-折叠'};
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const s = norm(a); return s > 0 ? a.map(c => c / s) : null; };

  // Backbone heavy atoms (N, CA, C, O) of the first model, alternate location
  // A / blank only, grouped per chain in file order. PDB fixed columns;
  // mmCIF _atom_site loops.
  function parseBackbone(text, format) {
    const chains = new Map(), rows = String(text || '').split('\n');
    const put = (name, resn, chain, resi, xyz) => {
      if (!['N', 'CA', 'C', 'O'].includes(name) || !AMINO.has(resn) || !Number.isInteger(resi) || !xyz.every(Number.isFinite)) return;
      if (!chains.has(chain)) chains.set(chain, []);
      const list = chains.get(chain), last = list[list.length - 1];
      if (!last || last.resi !== resi) list.push({resn, chain, resi, atoms: {}});
      list[list.length - 1].atoms[name] = xyz;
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
          put(tk[atomCol], tk[compCol], (tk[chainCol] || 'A').replace(/"/g, ''), parseInt(tk[resCol], 10), [Number(tk[xCol]), Number(tk[yCol]), Number(tk[zCol])]);
        }
        i = j;
      }
    } else {
      for (const line of rows) {
        if (!(line.startsWith('ATOM') || line.startsWith('HETATM')) || (line[16] !== ' ' && line[16] !== 'A')) continue;
        put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))]);
      }
    }
    // Residues without a CA are left out; runs of less than two residues
    // cannot hold a helix. A gap in the numbering (missing residue or
    // insertion) ends the run, so no bond is made across it.
    const runs = [];
    for (const list of chains.values()) {
      list.filter(residue => residue.atoms.CA).forEach(residue => {
        const run = runs[runs.length - 1], last = run?.[run.length - 1];
        if (last && last.chain === residue.chain && residue.resi - last.resi === 1) run.push(residue); else runs.push([residue]);
      });
    }
    return runs.filter(run => run.length > 1);
  }

  // Virtual amide hydrogen of a residue; null for proline or when the
  // residue's own CA / C or the previous residue's C / O are missing.
  function hydrogen(residue, previous) {
    const {N, CA, C} = residue.atoms, pc = previous?.atoms;
    if (!N || !CA || !C || !pc?.C || !pc?.O || residue.resn === 'PRO') return null;
    const oppositeBisector = unit(sub(N, C).map((value, k) => value + unit(sub(N, CA))[k]));
    const oppositeCarbonyl = unit(sub(pc.C, pc.O));
    const direction = oppositeBisector && oppositeCarbonyl ? unit(oppositeBisector.map((value, k) => value + oppositeCarbonyl[k])) : null;
    return direction ? N.map((value, k) => value + N_H * direction[k]) : null;
  }

  // Kabsch-Sander hydrogen-bond energy (kcal/mol) between C=O of `carbonyl`
  // and N-H of `amide`: q1·q2·332·(1/r(N···O) + 1/r(C···H) − 1/r(O···H) −
  // 1/r(N···C)) with q1 = 0.42 (on O), q2 = 0.20 (on H). The first two terms
  // are repulsive, the last two attractive. Infinite when an atom is missing.
  function energy(carbonyl, amide, hyd) {
    const {C, O} = carbonyl.atoms, N = amide.atoms.N;
    if (!C || !O || !N || !hyd) return Infinity;
    return 0.42 * 0.20 * 332 * (1 / norm(sub(N, O)) + 1 / norm(sub(C, hyd)) - 1 / norm(sub(O, hyd)) - 1 / norm(sub(N, C)));
  }

  // Helix code per residue of one run: H, G, I or '' (see the header).
  function helixCodes(residues) {
    const hyd = residues.map((residue, i) => hydrogen(residue, residues[i - 1]));
    const bonded = (i, j) => i >= 0 && j < residues.length && energy(residues[i], residues[j], hyd[j]) <= ENERGY_CUTOFF;
    const turn = (i, n) => i >= 0 && i + n < residues.length && bonded(i, i + n);
    return residues.map((_, k) => {
      const t = n => turn(k - 1, n) && turn(k - 2, n);
      return t(4) ? 'H' : t(3) ? 'G' : t(5) ? 'I' : '';
    });
  }

  // Ladder membership per residue, over all runs at once: `between` is the
  // bond predicate on global indices, `previous` maps a residue to its
  // predecessor in the same run (-1 at a run start).
  function ladderFlags(all, previous, between) {
    const size = all.length;
    const bond = (i, j) => i >= 0 && j >= 0 && i < size && j < size && between(i, j);
    const mutual = (i, j) => bond(i, j) && bond(j, i);
    const parallel = (x, y) => (bond(x, y + 1) && bond(y + 1, x + 2)) || (bond(y, x + 1) && bond(x + 1, y + 2));
    const antiparallel = (x, y) => mutual(x + 1, y + 1) || (bond(x, y + 2) && bond(y, x + 2));
    return all.map((_, i) => {
      const x = previous[i];
      if (x < 0) return false;
      for (let t = 0; t < size; t++) if (parallel(x, t) || antiparallel(x, t)) return true;
      return false;
    });
  }

  // Bridge type between residue i and residue t: 'antiparallel' or
  // 'parallel' when one of the bridge expressions above contains the pair,
  // '' for none.
  function bridgeKind(i, t, bond) {
    const mutual = (a, b) => bond(a, b) && bond(b, a);
    if (mutual(i, t) || (bond(i - 1, t + 1) && bond(t - 1, i + 1))) return 'antiparallel';
    if ((bond(i, t) && bond(t, i + 2)) || (bond(t - 1, i + 1) && bond(i + 1, t))) return 'parallel';
    return '';
  }

  // Consecutive stretches of flagged residues inside one run, at least
  // `min` long and not carrying a helix code.
  function stretches(run, flags, codes, min) {
    const found = [];
    flags.forEach((value, k) => {
      if (!value || codes[k]) return;
      const last = found[found.length - 1];
      if (last && last.end === k - 1) last.end = k; else found.push({start: k, end: k});
    });
    return found.filter(span => span.end - span.start + 1 >= min);
  }

  function compute(backbone) {
    const runs = backbone || [];
    const all = [], previous = [], owner = [], offset = [];
    runs.forEach((run, r) => run.forEach((residue, k) => {
      previous.push(k ? all.length - 1 : -1); owner.push(r); offset.push(k); all.push(residue);
    }));
    const hyd = all.map((residue, i) => hydrogen(residue, previous[i] < 0 ? undefined : all[previous[i]]));
    const between = (i, j) => (owner[i] !== owner[j] || Math.abs(offset[i] - offset[j]) > 2) && hyd[j] !== null && energy(all[i], all[j], hyd[j]) <= ENERGY_CUTOFF;
    const flags = all.length <= MAX_STRAND_RESIDUES ? ladderFlags(all, previous, between) : all.map(() => false);
    const codes = runs.map(helixCodes);
    const spans = runs.map((run, r) => stretches(run, flags.filter((_, i) => owner[i] === r), codes[r], MIN_STRAND_LENGTH));
    const strandRows = spans.map((list, r) => list.map(span => ({
      type: 'strand', label: LABELS.strand, chain: runs[r][0].chain,
      from: runs[r][span.start].resi, to: runs[r][span.end].resi, length: span.end - span.start + 1,
      residues: runs[r].slice(span.start, span.end + 1).map(residue => residue.resi),
      partners: [], members: [], index: 0
    })));
    const flat = strandRows.flat();
    flat.forEach((row, k) => { row.index = k; });
    runs.forEach((run, r) => { const first = runs.slice(0, r).reduce((sum, other) => sum + other.length, 0);
      strandRows[r].forEach((row, k) => { row.members = row.residues.map((_, m) => first + spans[r][k].start + m); }); });
    // Partner strands: the listed strands a strand is bridged to, by number of bridges.
    const membership = new Map(); // global residue index -> listed strand number
    flat.forEach(row => row.members.forEach(i => membership.set(i, row.index)));
    const bond = (i, j) => i >= 0 && j >= 0 && i < all.length && j < all.length && between(i, j);
    flat.forEach(row => {
      const tally = new Map();
      row.members.forEach(i => all.forEach((_, t) => {
        const other = membership.get(t), kind = other === undefined || other === row.index ? '' : bridgeKind(i, t, bond);
        if (!kind) return;
        const entry = tally.get(other) || {index: other, bonds: 0, parallel: false};
        entry.bonds += 1; entry.parallel = entry.parallel || kind === 'parallel';
        tally.set(other, entry);
      }));
      row.partners = [...tally.values()].sort((x, y) => y.bonds - x.bonds || x.index - y.index).slice(0, MAX_PARTNERS)
        .map(entry => ({chain: flat[entry.index].chain, from: flat[entry.index].from, to: flat[entry.index].to, parallel: entry.parallel}));
      delete row.members; delete row.index;
    });
    const result = runs.map((residues, r) => {
      const helical = [];
      codes[r].forEach((value, k) => {
        const last = helical[helical.length - 1];
        if (value && last?.type === TYPES[value] && last.end === k - 1) last.end = k;
        else if (value) helical.push({type: TYPES[value], start: k, end: k});
      });
      const rows = helical.filter(span => span.end - span.start + 1 >= MIN_HELIX_LENGTH).map(span => ({
        type: span.type, label: LABELS[span.type], chain: residues[0].chain,
        from: residues[span.start].resi, to: residues[span.end].resi, length: span.end - span.start + 1,
        residues: residues.slice(span.start, span.end + 1).map(residue => residue.resi)
      })).concat(strandRows[r]).sort((a, b) => a.from - b.from);
      return {chain: residues[0].chain, residues: residues.length, helical: rows.filter(row => row.type !== 'strand').reduce((sum, row) => sum + row.length, 0),
        rows, codes: codes[r].join('')};
    });
    return result;
  }
  return {ENERGY_CUTOFF, MIN_HELIX_LENGTH, MIN_STRAND_LENGTH, N_H, TYPES, LABELS, parseBackbone, hydrogen, energy, compute};
});
