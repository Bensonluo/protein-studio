/* Base pairs — pure functions, no DOM.
   After DSSR (Lu, Bussemaker & Olson, Nucleic Acids Research 2015,
   PMC4666379): two bases form a pair when at least one hydrogen bond joins
   a base atom of one to a base atom of the other, the base rings are
   coplanar (normals within 65°), less than 2.5 Å apart vertically and at
   most 15 Å apart. DSSR finds its hydrogen bonds among all N/O pairs
   with angle filters; here, without them, a bond joins a base donor
   (amino or imino N) of one nucleobase to a base acceptor (ring N or
   keto O) of the other within 3.5 Å. A pair of A-U/T, G-C or G-U bases
   with a hydrogen bond of the Watson-Crick or wobble geometry is
   Watson-Crick (wc) or a wobble; every other pair is non-canonical
   (other). Modified nucleotides pair as the base they derive from. In
   the browser the module exposes window.FoldspaceBasePairs. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceBasePairs = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HB_CUTOFF = 3.5, SEPARATION = 2.5, ANGLE = 65, DISTANCE = 15, STACK_DISTANCE = 4.5, MIN_AREA = 0.1, MIN_PAIRS = 2, MAX_ROWS = 400, MAX_LISTED = 8;
  const BRACKETS = ['()', '[]', '{}', '<>']; // the orders of pseudoknots, the innermost first
  const STEP_RESIDUES = 3; // between two stacked pairs, the stretch along each strand is read as part of the helix up to this many nucleotides, else only the paired ones (a coaxial stack jumps from one arm of an RNA to another)
  const BASE_OF = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'U'};
  // Modified nucleotides and the base they derive from; the same table as MODIFIED of interface-bonds-core.js, which reads their atoms.
  const MODIFIED = {'1MA':'A', '2MG':'G', '5MC':'C', '5MU':'U', '7MG':'G', H2U:'U', M2G:'G', OMC:'C', OMG:'G', PSU:'U', YYG:'G'};
  const LETTER = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'T'};
  for (const [name, base] of Object.entries(MODIFIED)) { BASE_OF[name] = base; LETTER[name] = {PSU:'P', '5MU':'t'}[name] || base.toLowerCase(); } // DSSR writes a modified nucleotide in lower case, pseudouridine as P
  // donor of the first base – acceptor of the second, the canonical hydrogen bonds; the wobble G-U has the two of Varani & McClain (Acc. Chem. Res. 2000), O6-N3 and N1-O2
  const BONDS = {AU:[['N6','O4'], ['N1','N3']], GC:[['O6','N4'], ['N1','N3'], ['N2','O2']], GU:[['O6','N3'], ['N1','O2']]};
  // Donors and acceptors of a base ring, shared by every pairing geometry.
  const AMINO = new Set(['N2', 'N4', 'N6']); // donors with two hydrogens
  const EDGES = {A:[['N6'], ['N1','N3','N7']], G:[['N1','N2'], ['N3','N7','O6']], I:[['N1'], ['N3','N7']], C:[['N4'], ['N3','O2']], U:[['N3'], ['O2','O4']]};
  const RING = ['N1','C2','N3','C4','C5','C6']; // the six-membered ring every standard base has
  const FUSED = ['N9','C8','N7','C5','C6','N1','C2','N3','C4']; // the nine-membered ring of a purine
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = v => Math.hypot(v[0], v[1], v[2]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // Centre and unit normal of a ring of six points (Newell's method).
  function plane(points) {
    const centre = [0, 1, 2].map(i => points.reduce((sum, p) => sum + p[i], 0) / points.length);
    const normal = [0, 0, 0];
    points.forEach((p, i) => {
      const a = sub(p, centre), b = sub(points[(i + 1) % points.length], centre);
      normal[0] += a[1] * b[2] - a[2] * b[1]; normal[1] += a[2] * b[0] - a[0] * b[2]; normal[2] += a[0] * b[1] - a[1] * b[0];
    });
    const length = norm(normal);
    return {centre, normal: length ? normal.map(value => value / length) : [0, 0, 1]};
  }
  const angleBetween = (a, b) => Math.acos(Math.min(1, Math.abs(dot(a, b)))) * 180 / Math.PI;
  const label = item => ({chain: item.chain, resi: item.resi, resn: item.resn, base: item.base, letter: LETTER[item.resn]});

  // Nucleotides with every ring atom, grouped by chain and residue number.
  function nucleobases(atoms) {
    const bases = new Map();
    for (const atom of atoms || []) {
      const base = BASE_OF[atom.resn];
      if (!base || !atom.xyz.every(Number.isFinite)) continue;
      const key = `${atom.chain}\u0000${atom.resi}`;
      if (!bases.has(key)) bases.set(key, {chain: atom.chain, resi: atom.resi, resn: atom.resn, base, order: bases.size, byName: new Map()}); // the residue name is kept for the display
      bases.get(key).byName.set(atom.name, atom);
    }
    return [...bases.values()].filter(item => RING.every(name => item.byName.has(name)));
  }
  // The hydrogen bonds of two nucleobases that follow one canonical geometry; null when the bases fit none.
  // onSecond: the donor sits on the second nucleobase. donorAtom / acceptorAtom are the atoms themselves.
  function canonicalBonds(first, second) {
    const table = [BONDS[first.base + second.base], BONDS[second.base + first.base]].find(Boolean);
    if (!table) return null;
    const swapped = !BONDS[first.base + second.base], donor = swapped ? second : first, acceptor = swapped ? first : second;
    return table.filter(([d, a]) => donor.byName.has(d) && acceptor.byName.has(a)).map(([d, a]) => ({
      donor: d, acceptor: a, donorAtom: donor.byName.get(d), acceptorAtom: acceptor.byName.get(a), distance: norm(sub(donor.byName.get(d).xyz, acceptor.byName.get(a).xyz)), onSecond: swapped
    }));
  }
  // Every hydrogen bond of two nucleobases: the bonds of the canonical geometry of their bases come first, in its order, then each other donor-acceptor pair within the cutoff.
  function baseBonds(first, second, hbCutoff) {
    const canonical = canonicalBonds(first, second) || [], known = new Set(canonical.map(bond => bond.donor + bond.acceptor)), others = [];
    for (const [donor, acceptor, onSecond] of [[first, second, false], [second, first, true]]) {
      for (const d of EDGES[donor.base][0]) for (const a of EDGES[acceptor.base][1]) {
        if (known.has(d + a) || !donor.byName.has(d) || !acceptor.byName.has(a)) continue;
        const distance = norm(sub(donor.byName.get(d).xyz, acceptor.byName.get(a).xyz));
        if (distance <= hbCutoff) others.push({donor: d, acceptor: a, donorAtom: donor.byName.get(d), acceptorAtom: acceptor.byName.get(a), distance, onSecond});
      }
    }
    // beyond the canonical geometry a donor keeps one acceptor, its nearest (two for an amino group with two hydrogens), counting the canonical-geometry bond its donor atom may already have, as donor or acceptor: N1 of a G bonded to N3 does not also bond O2 of the C at 3.4 A
    const keeps = new Map();
    const kept = others.sort((a, b) => a.distance - b.distance).filter(bond => { const id = (bond.onSecond ? '2' : '1') + bond.donor, used = canonical.filter(other => other.distance <= hbCutoff && (other.donorAtom === bond.donorAtom || other.acceptorAtom === bond.donorAtom)).length, count = (keeps.get(id) || 0) + used; keeps.set(id, count + 1); return count < (AMINO.has(bond.donor) ? 2 : 1); });
    return canonical.filter(bond => bond.distance <= hbCutoff).concat(kept);
  }
  // One row per hydrogen bond, in the shape of a contact row of interface-bonds-core.js; the atoms follow the order of the residue pair.
  function hydrogenBonds(pairs) {
    return (pairs || []).filter(pair => pair.bonds?.length).flatMap(pair => pair.bonds.map(bond => {
      const [first, second] = bond.onSecond ? [bond.acceptorAtom, bond.donorAtom] : [bond.donorAtom, bond.acceptorAtom];
      return {type: 'base-pair', first, second, atoms: `${first.name}–${second.name}`, distance: bond.distance, pair: pair.type};
    }));
  }
  // Ring atoms of the overlap polygon, after 3DNA: the nine-membered ring of a purine, the six-membered ring of a pyrimidine.
  const PURINE = ['A', 'G', 'I'];
  const outline = item => (PURINE.includes(item.base) ? FUSED : RING).filter(name => item.byName.has(name)).map(name => item.byName.get(name).xyz);
  // The exocyclic base atoms (the amino, keto and imino N/O of a standard base) outside the ring; the convex hull of ring and exocyclic atoms is the polygon 3DNA calls extended.
  const extended = item => [...item.byName].filter(([name, atom]) => /^[NO]\d?$/.test(name) && atom.xyz.every(Number.isFinite)).map(([, atom]) => atom.xyz);
  // Convex hull of two-dimensional points (Andrew's monotone chain), counter-clockwise.
  function hull(points) {
    const sorted = points.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    for (const p of sorted) { while (lower.length > 1 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
    for (const p of sorted.reverse()) { while (upper.length > 1 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }
  const signedArea = points => points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const area = points => Math.abs(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  // Sutherland-Hodgman: the part of polygon a inside the convex polygon b, both in two dimensions.
  function overlap(a, b) {
    if (signedArea(b) < 0) b = b.slice().reverse(); // the clip below walks the edges of b counter-clockwise
    const inside = (p, c, d) => (d[0] - c[0]) * (p[1] - c[1]) - (d[1] - c[1]) * (p[0] - c[0]) >= -1e-9;
    const cross = (p, q, c, d) => { const t = ((c[0] - p[0]) * (d[1] - c[1]) - (c[1] - p[1]) * (d[0] - c[0])) / ((q[0] - p[0]) * (d[1] - c[1]) - (q[1] - p[1]) * (d[0] - c[0])); return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]; };
    let out = a;
    for (let i = 0; i < b.length && out.length; i++) {
      const c = b[i], d = b[(i + 1) % b.length], next = [];
      out.forEach((p, j) => {
        const q = out[(j + 1) % out.length], pin = inside(p, c, d), qin = inside(q, c, d);
        if (pin) next.push(p);
        if (pin !== qin) next.push(cross(p, q, c, d));
      });
      out = next;
    }
    return out;
  }
  // Two nucleobases stack after 3DNA and DSSR when the shortest distance between their ring atoms is within 4.5 Å, their normals are within 65°, they are not a pair, and their polygons overlap by at least 0.1 Å² once projected onto the mean plane of the two bases; the overlap area (Å², exocyclic atoms included, as DSSR reports outside the parentheses) measures the stacking.
  function computeStacks(atoms, pairs, options) {
    const distance = options?.distance ?? STACK_DISTANCE, angle = options?.angle ?? ANGLE, separation = options?.separation ?? SEPARATION, minArea = options?.minArea ?? MIN_AREA, maxRows = options?.maxRows ?? MAX_ROWS;
    const bases = nucleobases(atoms).map(item => ({...item, frame: plane(outline(item).length >= 6 ? outline(item) : RING.map(name => item.byName.get(name).xyz))}));
    const paired = new Set((pairs || []).map(pair => pairKey(pairKey(pair.first.chain, pair.first.resi), pairKey(pair.second.chain, pair.second.resi))));
    const all = [], near = []; // near: every face-to-face neighbour, whatever its overlap; it links base pairs into helices
    for (let i = 0; i < bases.length; i++) for (let j = i + 1; j < bases.length; j++) {
      const [first, second] = bases[j].order < bases[i].order ? [bases[j], bases[i]] : [bases[i], bases[j]]; // the nucleotide that comes first in the file is named first
      if (paired.has(pairKey(pairKey(first.chain, first.resi), pairKey(second.chain, second.resi)))) continue;
      const ringA = RING.map(name => first.byName.get(name).xyz), ringB = RING.map(name => second.byName.get(name).xyz);
      let gap = Infinity;
      for (const p of ringA) for (const q of ringB) gap = Math.min(gap, norm(sub(p, q)));
      if (gap > distance) continue;
      const a = first.frame, b = second.frame, flip = dot(a.normal, b.normal) < 0 ? -1 : 1, tilt = angleBetween(a.normal, b.normal);
      if (tilt > angle) continue;
      const normal = a.normal.map((value, k) => value + flip * b.normal[k]), length = norm(normal), z = length ? normal.map(value => value / length) : a.normal; // the mean plane
      const origin = a.centre.map((value, k) => (value + b.centre[k]) / 2), e1 = norm(sub(ringA[0], origin)) > 1e-6 ? sub(ringA[0], origin) : [1, 0, 0];
      const u = sub(e1, z.map(value => value * dot(e1, z))); u[0] /= norm(u); u[1] /= norm(u); u[2] /= norm(u);
      const v = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]];
      const flat = points => points.map(p => { const d = sub(p, origin); return [dot(d, u), dot(d, v)]; });
      if (Math.abs(dot(sub(a.centre, b.centre), z)) < separation) continue; // coplanar: a pair of another geometry or a coplanar association, not a stack
      near.push({first: label(first), second: label(second)});
      const footprint = item => hull(flat(outline(item)).concat(flat(extended(item)))); // the ring polygon with the exocyclic atoms
      const shared = area(overlap(footprint(first), footprint(second)));
      if (!(shared >= minArea)) continue; // too little overlap to be called stacked
      all.push({first: label(first), second: label(second), sameChain: first.chain === second.chain, area: shared, distance: gap, angle: tilt, rise: Math.abs(dot(sub(a.centre, b.centre), z))});
    }
    const rows = all.slice(0, maxRows), groups = new Map(); // pairs come out in file order: each nucleotide with every later one
    for (const row of rows) {
      const key = pairKey(row.first.chain, row.second.chain), [first, second] = key.split('\u0000');
      if (!groups.has(key)) groups.set(key, {first, second, total: 0, sameChain: 0, list: []});
      const group = groups.get(key);
      group.total += 1; group.sameChain += row.sameChain ? 1 : 0; group.list.push(row);
    }
    const byPair = [...groups.values()].map(group => ({...group, list: group.list.slice(0, MAX_LISTED), more: group.total - Math.min(group.total, MAX_LISTED)}));
    return {rows, byPair, near, total: rows.length, sameChain: rows.filter(row => row.sameChain).length, truncated: all.length - rows.length};
  }
  // Helices, after DSSR: an array of base pairs in which each pair stacks on the next on both strands (the near list of computeStacks; face-to-face neighbours join, whatever their overlap); a stem is a helix of Watson-Crick or wobble pairs whose nucleotides are consecutive on both strands. A run of pairs with non-canonical ones in it is a helix, and its stretches of canonical pairs are stems, as a helix of DSSR contains its stems.
  function computeHelices(atoms, pairs, near, options) {
    const minPairs = options?.minPairs ?? MIN_PAIRS;
    const key = item => `${item.chain}:${item.resi}`;
    const stacked = new Set((near || []).map(row => [key(row.first), key(row.second)].sort().join('|')));
    const joined = (a, b) => stacked.has([key(a.first), key(b.first)].sort().join('|')) && stacked.has([key(a.second), key(b.second)].sort().join('|'));
    const ordered = (pairs || []).map((pair, index) => ({...pair, index})).sort((a, b) => a.first.chain.localeCompare(b.first.chain) || +a.first.resi - +b.first.resi || a.second.chain.localeCompare(b.second.chain) || +a.second.resi - +b.second.resi);
    const runs = []; // pairs of one chain pair, each stacked on the previous one, across the jumps of a coaxial stack
    const sameChains = (a, b) => ['first', 'second'].every(side => key(a[side]).split(':')[0] === key(b[side]).split(':')[0]);
    for (const pair of ordered) { // a pair joins the latest run of its chain pair whose last pair stacks on it; the neighbours in the file of a pair's two bases need not pair with each other
      const run = runs.slice().reverse().find(run => sameChains(run[0], pair) && joined(run[run.length - 1], pair));
      if (run) run.push(pair); else runs.push([pair]);
    }
    const bases = nucleobases(atoms);
    const canonicalPair = pair => pair.type === 'wc' || pair.type === 'wobble';
    const region = (run, forced) => {
      const side = field => { const list = run.map(pair => +pair[field].resi); return {chain: run[0][field].chain, start: Math.min(...list), end: Math.max(...list)}; };
      const first = side('first'), second = side('second');
      const consecutive = field => { const list = run.map(pair => +pair[field].resi).sort((a, b) => a - b); return list.every((value, k) => !k || value - list[k - 1] === 1); };
      const canonical = run.every(pair => pair.type === 'wc' || pair.type === 'wobble');
      const numbers = [0, 1].map(k => new Set(run.flatMap(pair => [+pair[['first', 'second'][k]].resi]))); // each strand: the paired nucleotides, and those between two consecutive pairs when they lie close along the strand
      run.slice(1).forEach((pair, k) => ['first', 'second'].forEach((field, side) => {
        const from = +run[k][field].resi, to = +pair[field].resi;
        if (Math.abs(to - from) <= STEP_RESIDUES) for (let n = Math.min(from, to); n <= Math.max(from, to); n++) numbers[side].add(n);
      }));
      const residues = [first, second].map(side => side.chain).flatMap((chain, k) => {
        return bases.filter(base => base.chain === chain && numbers[k].has(+base.resi)).map(base => ({chain: base.chain, resi: base.resi, resn: base.resn}));
      });
      const spans = set => { const list = [...set].sort((a, b) => a - b), parts = []; list.forEach((value, k) => { if (!k || value - list[k - 1] > 1) parts.push([value, value]); else parts[parts.length - 1][1] = value; }); return parts.map(([low, high]) => `${low}–${high}`).join(', '); }; // 1–7, 49–54: a helix jumps from one arm of an RNA to another
      const stem = canonical && consecutive('first') && consecutive('second'); // consecutive Watson-Crick or wobble pairs
      return {first, second, pairs: run.length, type: forced || (stem ? 'stem' : 'helix'), residues, stems: stem ? 1 : 0, spans: [spans(numbers[0]), spans(numbers[1])], list: run.map(pair => pair.index)};
    };
    const rows = []; // per run: the run itself as a helix when a non-canonical pair or a jump in the numbering is part of it, and each of its consecutive canonical stretches (stems)
    for (const run of runs) {
      let start = 0, count = 0;
      const before = rows.length;
      const close = end => { if (end > start) { const part = run.slice(start, end); if (part.length >= minPairs && region(part).type === 'stem') { rows.push(region(part)); count += 1; } } };
      run.forEach((pair, k) => {
        const breaks = !canonicalPair(pair) || k && ['first', 'second'].some(field => Math.abs(+pair[field].resi - +run[k - 1][field].resi) > 2);
        if (breaks) close(k);
        if (breaks) start = canonicalPair(pair) ? k : k + 1;
      });
      close(run.length);
      if (run.length >= minPairs && region(run).type === 'helix') rows.push(region(run, 'helix'));
      if (rows.length > before) rows[rows.length - 1].stems = count; // the stems the row holds: two or more in one helix make a coaxial stack
    }
    return {rows: rows.sort((a, b) => b.pairs - a.pairs), truncated: false};
  }
  // Leontis–Westhof class of a pair (Leontis & Westhof, RNA 2001, 7:499; named as DSSR writes it): the edge each base pairs with, Watson–Crick (W), Hoogsteen (H) or Sugar (S), and the orientation of the two glycosidic bonds, cis (c) or trans (t), read as DSSR does from the virtual torsion of the two glycosidic bonds (Lu et al., Nucleic Acids Research 2015, PMC4666379). An edge is read from the base atoms of its hydrogen bonds; N6 of A, O6 and N2 of G, N4 and O2 of C, O4 and O2 of U lie on two edges, so a base bonded only through them is placed by direction in its ring: the angle of the bonded atoms about the ring centre, from C5 towards C2, read against the standard base coordinates (Olson et al., J. Mol. Biol. 2001, 313:229). Near the boundary of two edges the edge is left open ('.').
  const EDGE = {A:{N1:'W',N3:'S',N7:'H'}, G:{N1:'W',N3:'S',N7:'H'}, I:{N1:'W',N3:'S',N7:'H'}, C:{N3:'W'}, U:{N3:'W'}};
  const DIRECTIONS = {purine:{W:-90, H:-152.5, S:28}, pyrimidine:{W:88, H:148.5, S:0}}; // degrees, Watson–Crick edge opposite the glycosidic bond
  const BOUNDARY = 8, RANK = ['W', 'H', 'S', '.']; // listed Watson–Crick first, then Hoogsteen, then Sugar
  function ringFrame(item) {
    const frame = plane(RING.map(name => item.byName.get(name).xyz)), c2 = sub(item.byName.get('C2').xyz, item.byName.get('C5').xyz), length = norm(c2);
    const e1 = c2.map(value => value / length), n = frame.normal, e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    return {centre: frame.centre, e1, e2, angle: p => { const d = sub(p, frame.centre); return Math.atan2(dot(d, e2), dot(d, e1)) * 180 / Math.PI; }};
  }
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const wrap = value => ((value + 180) % 360 + 360) % 360 - 180;
  function pairEdge(item, names) {
    const edges = new Set(names.map(name => EDGE[item.base][name]).filter(Boolean));
    if (edges.size === 1) return [...edges][0];
    const frame = ringFrame(item), sum = [0, 0]; // the atoms of two edges: their mean direction decides
    for (const name of names) { const a = frame.angle(item.byName.get(name).xyz) * Math.PI / 180; sum[0] += Math.cos(a); sum[1] += Math.sin(a); }
    if (!names.length || norm(sum) < 0.2) return '.';
    const mean = Math.atan2(sum[1], sum[0]) * 180 / Math.PI, table = DIRECTIONS[PURINE.includes(item.base) ? 'purine' : 'pyrimidine'];
    const sorted = Object.values(table).sort((a, b) => a - b), lines = sorted.map((a, k) => (a + (k + 1 < sorted.length ? sorted[k + 1] : sorted[0] + 360)) / 2); // the boundaries between neighbouring edges
    if (lines.some(line => Math.abs(wrap(mean - line)) < BOUNDARY)) return '.';
    return Object.keys(table).find(edge => Math.abs(wrap(mean - table[edge])) === Math.min(...Object.values(table).map(value => Math.abs(wrap(mean - value)))));
  }
  function lwClass(first, second, bonds) {
    const names = item => bonds.flatMap(bond => [[bond.onSecond ? bond.acceptor : bond.donor, first], [bond.onSecond ? bond.donor : bond.acceptor, second]]).filter(([, owner]) => owner === item).map(([name]) => name);
    const one = pairEdge(first, names(first)), other = pairEdge(second, names(second));
    if (one === '.' && other === '.') return null;
    // cis or trans as DSSR reads it: the virtual torsion of the two glycosidic base atoms and the two C1' atoms, from the first nucleotide to the second (N1 of a pyrimidine, N9 of a purine); 90 degrees or wider is cis. Without the C1' atoms there is no class.
    const u = [first, first, second, second].map((item, k) => item.byName.get(k === 0 || k === 3 ? PURINE.includes(item.base) ? 'N9' : 'N1' : "C1'")?.xyz);
    if (!u.every(Boolean)) return null;
    const shift = sub(u[1], u[0]), axis = sub(u[2], u[1]), reach = sub(u[3], u[2]);
    const v = sub(shift, axis.map(value => value * dot(shift, axis) / dot(axis, axis))), w = sub(reach, axis.map(value => value * dot(reach, axis) / dot(axis, axis)));
    const torsion = Math.atan2(dot(cross(axis, v), w), dot(v, w)) * 180 / Math.PI, cis = Math.abs(torsion) >= 90;
    const [x, y] = RANK.indexOf(one) <= RANK.indexOf(other) ? [one, other] : [other, one];
    return (cis ? 'c' : 't') + x + y;
  }
  function pairKey(a, b) { return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`; }

  // Base triplets (the multiplets of DSSR): a nucleotide paired with two others between which the bases are coplanar and close, as a pair would be; two or three pairs hold the three bases together.
  function computeTriplets(atoms, pairs, options) {
    const separation = options?.separation ?? SEPARATION, angle = options?.angle ?? ANGLE, distance = options?.distance ?? DISTANCE;
    const id = item => `${item.chain}\u0000${item.resi}`, bases = new Map(nucleobases(atoms).map(base => [id(base), base])), partners = new Map(), paired = new Map();
    (pairs || []).forEach((pair, index) => {
      paired.set(pairKey(id(pair.first), id(pair.second)), index);
      [[pair.first, pair.second], [pair.second, pair.first]].forEach(([one, other]) => {
        const key = id(one);
        if (!partners.has(key)) partners.set(key, new Map());
        partners.get(key).set(id(other), other);
      });
    });
    const coplanar = (a, b) => {
      const first = bases.get(id(a)), second = bases.get(id(b));
      if (!first || !second) return false;
      const p = plane(RING.map(name => first.byName.get(name).xyz)), q = plane(RING.map(name => second.byName.get(name).xyz)), offset = sub(p.centre, q.centre);
      return angleBetween(p.normal, q.normal) <= angle && Math.max(Math.abs(dot(offset, p.normal)), Math.abs(dot(offset, q.normal))) <= separation && norm(offset) <= distance;
    };
    const rows = [];
    for (const [key, list] of partners) { // the shared nucleotide with each pair of its partners, both ways
      const others = [...list.values()], centre = bases.get(key);
      for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) {
        const [a, b] = [others[i], others[j]], index = paired.get(pairKey(id(a), id(b)));
        if (index === undefined && !coplanar(a, b)) continue;
        const members = [centre, bases.get(id(a)), bases.get(id(b))].sort((x, y) => x.order - y.order);
        rows.push({bases: members.map(label), pairs: index === undefined ? 2 : 3, list: [paired.get(pairKey(key, id(a))), paired.get(pairKey(key, id(b)))].concat(index === undefined ? [] : [index])});
      }
    }
    const sorted = rows.sort((a, b) => a.bases[0].chain.localeCompare(b.bases[0].chain) || +a.bases[0].resi - +b.bases[0].resi || +a.bases[1].resi - +b.bases[1].resi);
    return {rows: sorted.slice(0, MAX_ROWS), total: sorted.length, truncated: sorted.length > MAX_ROWS};
  }

  // Secondary structure in dot-bracket notation, as the .dbn file of DSSR: Watson-Crick and G-U pairs only; a nucleotide in several pairs keeps the pair
  // that encloses the others (the first by its ends); a pair takes the first class in which it is nested in, around or apart from every pair, () [] {} <> in
  // that order, and pairs beyond the third order are left out; chains and breaks between consecutive nucleotides take &.
  function dotBracket(atoms, rows) {
    const bases = nucleobases(atoms), chains = new Map();
    for (const base of bases) { // each chain by its first nucleotide in the file, its nucleotides by residue number
      if (!chains.has(base.chain)) chains.set(base.chain, []);
      chains.get(base.chain).push(base);
    }
    const sequence = [], structure = [], place = new Map();
    for (const list of chains.values()) {
      if (sequence.length) { sequence.push('&'); structure.push('&'); }
      list.sort((a, b) => +a.resi - +b.resi);
      list.forEach((base, k) => {
        if (k && +base.resi - +list[k - 1].resi !== 1) { sequence.push('&'); structure.push('&'); }
        place.set(base.chain + '\u0000' + base.resi, sequence.length);
        sequence.push(LETTER[base.resn]); structure.push('.');
      });
    }
    const pairs = [];
    for (const row of rows || []) {
      if (row.type !== 'wc' && row.type !== 'wobble') continue;
      const i = place.get(row.first.chain + '\u0000' + row.first.resi), j = place.get(row.second.chain + '\u0000' + row.second.resi);
      if (i !== undefined && j !== undefined) pairs.push(i < j ? [i, j] : [j, i]);
    }
    pairs.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const used = new Set(), orders = [], crossed = (p, list) => list.some(([a, b]) => !(p[1] < a || b < p[0] || a < p[0] && p[1] < b || p[0] < a && b < p[1])); // disjoint with, inside or around every pair of the class
    let dropped = 0;
    for (const pair of pairs) {
      if (used.has(pair[0]) || used.has(pair[1])) { dropped++; continue; }
      let level = orders.findIndex(list => !crossed(pair, list));
      if (level < 0) { if (orders.length >= BRACKETS.length) { dropped++; continue; } level = orders.length; orders.push([]); }
      orders[level].push(pair); used.add(pair[0]); used.add(pair[1]);
      structure[pair[0]] = BRACKETS[level][0]; structure[pair[1]] = BRACKETS[level][1];
    }
    return {sequence: sequence.join(''), structure: structure.join(''), pairs: used.size / 2, pseudoknots: orders.slice(1).reduce((sum, list) => sum + list.length, 0), dropped};
  }

  // Pairs of different residues, any two chains or one, in file order.
  function compute(atoms, options) {
    const hbCutoff = options?.hbCutoff ?? HB_CUTOFF, separation = options?.separation ?? SEPARATION, angle = options?.angle ?? ANGLE, distance = options?.distance ?? DISTANCE;
    const bases = nucleobases(atoms), all = [];
    for (let i = 0; i < bases.length; i++) for (let j = i + 1; j < bases.length; j++) {
      const [first, second] = bases[j].order < bases[i].order ? [bases[j], bases[i]] : [bases[i], bases[j]]; // the nucleotide that comes first in the file is named first
      const bonds = baseBonds(first, second, hbCutoff);
      if (!bonds.length) continue;
      const a = plane(RING.map(name => first.byName.get(name).xyz)), b = plane(RING.map(name => second.byName.get(name).xyz));
      const offset = sub(a.centre, b.centre), tilt = angleBetween(a.normal, b.normal), rise = Math.max(Math.abs(dot(offset, a.normal)), Math.abs(dot(offset, b.normal)));
      if (tilt > angle || rise > separation || norm(offset) > distance) continue;



      // Watson-Crick or wobble only with a hydrogen bond of that geometry: the same bases in another geometry (a reverse Hoogsteen U-A, a sheared G-A) pair otherwise.
      const geometry = BONDS[first.base + second.base] || BONDS[second.base + first.base] || [];
      const canonical = geometry.some(([d, a]) => bonds.some(bond => (bond.donor === d && bond.acceptor === a) || (bond.donor === a && bond.acceptor === d)));
      all.push({first: label(first), second: label(second), type: !canonical ? 'other' : {UG:1, GU:1}[first.base + second.base] ? 'wobble' : 'wc', lw: lwClass(first, second, bonds), bonds, separation: rise, angle: tilt});
    }
    const rows = all.slice(0, MAX_ROWS), groups = new Map(); // pairs come out in file order: each nucleotide with every later one

    for (const row of rows) {
      const key = pairKey(row.first.chain, row.second.chain), [first, second] = key.split('\u0000');
      if (!groups.has(key)) groups.set(key, {first, second, wc: 0, wobble: 0, other: 0, total: 0, list: []});
      const group = groups.get(key);
      group[row.type] += 1; group.total += 1; group.list.push(row);
    }
    const byPair = [...groups.values()].map(group => ({...group, list: group.list.slice(0, MAX_LISTED), all: group.list, more: group.total - Math.min(group.total, MAX_LISTED)}));
    const wc = rows.filter(row => row.type === 'wc').length, wobble = rows.filter(row => row.type === 'wobble').length;
    return {rows, byPair, wc, wobble, other: rows.length - wc - wobble, total: rows.length, truncated: all.length - rows.length};
  }
  return {HB_CUTOFF, SEPARATION, ANGLE, DISTANCE, STACK_DISTANCE, MIN_AREA, MAX_ROWS, MIN_PAIRS, MODIFIED, compute, computeStacks, computeHelices, computeTriplets, hydrogenBonds, lwClass, dotBracket};
});
