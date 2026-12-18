/* Helices from backbone hydrogen bonds — pure functions, no DOM.
   Follows DSSP 4 (libcif-dssp libdssp/src/dssp.cpp, the reference
   implementation of Kabsch & Sander 1983, Biopolymers 22:2577-2637), which
   is the assignment ChimeraX, PyMOL and the RCSB also offer:
     - the amide hydrogen is virtual: 1.01 Å from N along the C=O direction
       of the previous residue (assignHydrogen);
     - the hydrogen-bond energy between C=O of residue i and N-H of residue j
       is the Kabsch-Sander electrostatic expression, rounded to 3 decimals;
       a bond exists when C=O of i is one of the two best acceptors of the
       N-H of j (TestBond) at an energy below -0.5 kcal/mol; only residue
       pairs within 9 Å in CA distance are compared;
     - an n-turn starts at i when C=O(i) bonds to N-H(i+n), n = 3, 4, 5.
       Residues i..i+3 are alpha-helix when 4-turns start at i-1 and i; the
       3-10 window i..i+2 needs 3-turn starts at i-1 and i and no alpha
       residue inside; the pi window i..i+4 needs 5-turn starts at i-1 and i
       and no 3-10 residue inside, so pi replaces alpha
       (CalculateAlphaHelices, preferPiHelices; DSSP before 2.1.0 preferred
       alpha);
     - helices shorter than 3 residues are not reported (ChimeraX
       minHelixLen default);
     - a bridge joins residues x and y (TestBridge). Parallel: N-H of y
       bonds to C=O of x+1 and of x-1, or N-H of x bonds to C=O of y+1 and
       y-1. Antiparallel: x+1 and y-1 bond mutually, or x and y do. A
       residue lies in a strand when it takes part in any bridge; runs of at
       least 3 such residues that are not helical are reported as strands
       (ChimeraX minStrandLen default; DSSP's ladder and bulge merging is
       not reproduced). Bridges are looked for between all chains, never
       between residues less than three apart in one run.
   Helix takes precedence over strand. Proline has no amide hydrogen and only
   acts as an acceptor. In the browser the module exposes window.FoldspaceHelix. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceHelix = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ENERGY_CUTOFF = -0.5, MIN_HELIX_LENGTH = 3, MIN_STRAND_LENGTH = 3, N_H = 1.01, MAX_STRAND_RESIDUES = 3000, MAX_BOND_RESIDUES = 3000, CA_DISTANCE = 9, MAX_PARTNERS = 3;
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
        if (line.startsWith('ENDMDL')) break; // an ensemble: only the first model is analysed, as the mmCIF branch does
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

  // Virtual amide hydrogen of a residue (DSSP 4 assignHydrogen): 1.01 Å from
  // N along the C=O direction of the previous residue; null for proline or
  // when the previous residue's C / O are missing.
  function hydrogen(residue, previous) {
    const {N, CA} = residue.atoms, pc = previous?.atoms;
    if (!N || !CA || !pc?.C || !pc?.O || residue.resn === 'PRO') return null;
    const direction = unit(sub(pc.C, pc.O));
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

  // DSSP bond predicate of one run: bonded(i, j) when C=O of i is one of the
  // two best acceptors of the N-H of j (TestBond) at an energy below the
  // cutoff. Only residue pairs within 9 Å in CA distance are compared
  // (kMinimalCADistance); a non-adjacent pair is ranked in both directions,
  // an adjacent one only as N-H of j to C=O of j-1. Runs too long for the
  // all-pairs comparison rank the i to i+n pairs of the n-turns only.
  function bondMap(residues) {
    const size = residues.length, hyd = residues.map((residue, k) => hydrogen(residue, residues[k - 1]));
    const best = residues.map(() => [{energy: Infinity, other: -1}, {energy: Infinity, other: -1}]);
    const consider = (i, j) => {
      const value = energy(residues[i], residues[j], hyd[j]);
      if (!Number.isFinite(value)) return;
      const rounded = Math.round(value * 1000) / 1000, rank = best[j];
      if (rounded >= rank[1].energy) return;
      rank[1] = rounded < rank[0].energy ? rank[0] : {energy: rounded, other: i};
      if (rounded < rank[0].energy) rank[0] = {energy: rounded, other: i};
    };
    if (size <= MAX_BOND_RESIDUES) {
      for (let i = 0; i < size - 1; i++) for (let j = i + 1; j < size; j++) {
        const a = residues[i].atoms.CA, b = residues[j].atoms.CA;
        if (a && b && norm(sub(a, b)) <= CA_DISTANCE) {
          consider(j, i); // N-H of j+1 to C=O of j is ranked too and takes a slot
          if (j - i > 2) consider(i, j);
        }
      }
    } else for (let i = 0; i < size; i++) for (const n of [3, 4, 5]) if (i + n < size) consider(i, i + n);
    return (i, j) => {
      if (i < 0 || i >= size || j < 0 || j >= size) return false;
      const rank = best[j], cut = value => value.other === i && value.energy < ENERGY_CUTOFF;
      return cut(rank[0]) || cut(rank[1]);
    };
  }

  // Helix code per residue of one run: H, G, I or '' (see the header).
  function helixCodes(residues) {
    const bonded = bondMap(residues);
    // An n-turn starts at i when C=O of i bonds to N-H of i+n.
    const start = (n, i) => bonded(i, i + n);
    // Marks i..i+width-1 when turns start at i and i-1 and no residue of that
    // window holds `blocked`; the first qualifying i (lowest) wins.
    const fill = (codes, n, width, blocked, tag) => codes.map((code, k) => {
      if (code) return code;
      for (let i = Math.max(0, k - width + 1); i <= k; i++) {
        if (start(n, i) && start(n, i - 1) && codes.slice(i, i + width).every(inner => inner !== blocked)) return tag;
      }
      return code;
    });
    const alpha = fill(residues.map(() => ''), 4, 4, 'H', 'H');
    const mixed = fill(alpha, 3, 3, 'H', 'G');
    return fill(mixed, 5, 5, 'G', 'I');
  }

  // Ladder membership per residue, over all runs at once: `between` is the
  // bond predicate on global indices, `previous` maps a residue to its
  // predecessor in the same run (-1 at a run start).
  function ladderFlags(all, previous, between) {
    const size = all.length;
    const bond = (i, j) => i >= 0 && j >= 0 && i < size && j < size && between(i, j);
    const mutual = (i, j) => bond(i, j) && bond(j, i);
    const parallel = (x, y) => (bond(y, x + 1) && bond(x - 1, y)) || (bond(x, y + 1) && bond(y - 1, x));
    const antiparallel = (x, y) => mutual(x + 1, y - 1) || mutual(x, y);
    return all.map((_, i) => {
      for (let t = 0; t < size; t++) if (parallel(i, t) || antiparallel(i, t)) return true;
      return false;
    });
  }

  // Bridge type between residue i and residue t: 'antiparallel' or
  // 'parallel' when one of the bridge expressions above contains the pair,
  // '' for none.
  function bridgeKind(i, t, bond) {
    const mutual = (a, b) => bond(a, b) && bond(b, a);
    const type = (x, y) => {
      if ((bond(y, x + 1) && bond(x - 1, y)) || (bond(x, y + 1) && bond(y - 1, x))) return 'parallel';
      return mutual(x + 1, y - 1) || mutual(x, y) ? 'antiparallel' : '';
    };
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      const kind = type(i + dx, t + dy);
      if (kind) return kind;
    }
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

  // Secondary structure annotated in the structure file itself, for comparison
  // with the computed segments. PDB: HELIX and SHEET records on the wwPDB 3.3
  // columns. mmCIF: the _struct_conf (helix types HELX*) and
  // _struct_sheet_range loops, read on the author chain and numbering
  // (_auth_), the numbering of the computed segments. Insertion codes and
  // ranges that change chain are not kept.
  function parseAnnotations(text) {
    if (/(^|\n)data_/.test(text || '') && /_atom_site\./.test(text || '')) return cifAnnotations(String(text || '').split('\n'));
    const rows = String(text || '').split('\n');
    const number = (line, from, width) => { const value = parseInt(line.substr(from, width), 10); return Number.isInteger(value) ? value : null; };
    const found = [];
    for (const line of rows) {
      if (line.startsWith('HELIX')) found.push({type: 'helix', chain: (line[19] || ' ').trim(), from: number(line, 21, 4), to: number(line, 33, 4)});
      else if (line.startsWith('SHEET')) found.push({type: 'strand', chain: (line[21] || ' ').trim(), from: number(line, 22, 4), to: number(line, 33, 4)});
    }
    return found.filter(row => row.chain && row.from !== null && row.to !== null);
  }

  // Helix and strand ranges of an mmCIF file, in file order.
  function cifAnnotations(rows) {
    const found = [];
    for (const [prefix, type] of [['_struct_conf.', 'helix'], ['_struct_sheet_range.', 'strand']]) {
      let i = 0;
      while (i < rows.length) {
        if (rows[i].trim() !== 'loop_') { i++; continue; }
        const tags = [];
        let j = i + 1;
        while (j < rows.length && rows[j].trim().startsWith('_')) tags.push(rows[j++].trim());
        i = j;
        if (tags[0] !== prefix + (type === 'helix' ? 'conf_type_id' : 'sheet_id')) continue;
        const col = name => tags.indexOf(prefix + name), kind = col('conf_type_id');
        const pick = (tk, a, b) => (col(a) >= 0 ? tk[col(a)] : tk[col(b)]).replace(/^["']|["']$/g, '');
        while (j < rows.length && rows[j].trim() && !rows[j].trim().startsWith('#')) {
          const tk = rows[j++].trim().split(/\s+/);
          if (kind >= 0 && !tk[kind].startsWith('HELX')) continue;
          const from = parseInt(pick(tk, 'beg_auth_seq_id', 'beg_label_seq_id'), 10), to = parseInt(pick(tk, 'end_auth_seq_id', 'end_label_seq_id'), 10);
          if (Number.isInteger(from) && Number.isInteger(to)) found.push({type, chain: pick(tk, 'beg_auth_asym_id', 'beg_label_asym_id'), from, to});
        }
      }
    }
    return found;
  }

  function compute(backbone) {
    const runs = backbone || [];
    const all = [], previous = [], owner = [], offset = [];
    runs.forEach((run, r) => run.forEach((residue, k) => {
      previous.push(k ? all.length - 1 : -1); owner.push(r); offset.push(k); all.push(residue);
    }));
    const bonds = runs.map(bondMap);
    const between = (i, j) => owner[i] === owner[j] && Math.abs(offset[i] - offset[j]) > 2 && bonds[owner[i]](offset[i], offset[j]);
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
      // One row per backbone residue with the DSSP letter: H, G, I, E, or '-'.
      const letters = [...codes[r]];
      rows.filter(row => row.type === 'strand').forEach(row => row.residues.forEach(resi => { letters[residues.findIndex(residue => residue.resi === resi)] = 'E'; }));
      return {table: residues.map((residue, k) => [residues[0].chain, residue.resi, residue.resn, letters[k] || '-']),
        chain: residues[0].chain, residues: residues.length, helical: rows.filter(row => row.type !== 'strand').reduce((sum, row) => sum + row.length, 0),
        rows, codes: codes[r].join('')};
    });
    return result;
  }
  return {parseAnnotations, ENERGY_CUTOFF, MIN_HELIX_LENGTH, MIN_STRAND_LENGTH, N_H, TYPES, LABELS, parseBackbone, hydrogen, energy, compute};
});
