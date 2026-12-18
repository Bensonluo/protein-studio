/* Base pairs — pure functions, no DOM.
   After DSSR (Lu, Bussemaker & Olson, Nucleic Acids Research 2015,
   PMC4666379): two bases form a pair when at least one hydrogen bond joins
   a base atom of one to a base atom of the other, the base rings are
   coplanar (normals within 65°), less than 2.5 Å apart vertically and at
   most 15 Å apart. DSSR finds its hydrogen bonds among all N/O pairs with
   angle filters; here, without them, a bond is one of the donor-acceptor
   pairs of a canonical Watson-Crick or wobble G-U geometry within 3.5 Å.
   A pair is Watson-Crick (A-U/T, G-C) or a wobble (G-U) by the bases. In
   the browser the module exposes window.FoldspaceBasePairs. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceBasePairs = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HB_CUTOFF = 3.5, SEPARATION = 2.5, ANGLE = 65, DISTANCE = 15, STACK_DISTANCE = 4.5, MIN_AREA = 0.1, MAX_ROWS = 400, MAX_LISTED = 8;
  const BASE_OF = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'U'};
  const LETTER = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'T'};
  // donor of the first base – acceptor of the second, the canonical hydrogen bonds
  const BONDS = {AU:[['N6','O4'], ['N1','N3']], GC:[['O6','N4'], ['N1','N3'], ['N2','O2']], GU:[['O6','N3'], ['N1','O2'], ['N2','O4']]};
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
      if (!bases.has(key)) bases.set(key, {chain: atom.chain, resi: atom.resi, resn: atom.resn, base, order: bases.size, byName: new Map()});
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
  // One row per hydrogen bond, in the shape of a contact row of interface-bonds-core.js; the atoms follow the order of the residue pair.
  function hydrogenBonds(pairs) {
    return (pairs || []).filter(pair => pair.type === 'wc' || pair.type === 'wobble').flatMap(pair => pair.bonds.map(bond => {
      const [first, second] = bond.onSecond ? [bond.acceptorAtom, bond.donorAtom] : [bond.donorAtom, bond.acceptorAtom];
      return {type: 'base-pair', first, second, atoms: `${first.name}–${second.name}`, distance: bond.distance, pair: pair.type};
    }));
  }
  // Ring atoms of the overlap polygon, after 3DNA: the nine-membered ring of a purine, the six-membered ring of a pyrimidine.
  const PURINE = ['A', 'G', 'I'];
  const outline = item => (PURINE.includes(item.base) ? FUSED : RING).filter(name => item.byName.has(name)).map(name => item.byName.get(name).xyz);
  // Atoms of the ring polygon and the exocyclic base atoms (the amino, keto and imino N/O of a standard base), whose convex hull is the polygon 3DNA calls extended.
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
    const all = [];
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
      const shared = area(overlap(hull(flat(extended(first))), hull(flat(extended(second)))));
      if (!(shared >= minArea) || Math.abs(dot(sub(a.centre, b.centre), z)) < separation) continue; // no overlap, or coplanar: a pair of another geometry or a coplanar association, not a stack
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
    return {rows, byPair, total: rows.length, sameChain: rows.filter(row => row.sameChain).length, truncated: all.length - rows.length};
  }
  function pairKey(a, b) { return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`; }

  // Pairs of different residues, any two chains or one, in file order.
  function compute(atoms, options) {
    const hbCutoff = options?.hbCutoff ?? HB_CUTOFF, separation = options?.separation ?? SEPARATION, angle = options?.angle ?? ANGLE, distance = options?.distance ?? DISTANCE;
    const bases = nucleobases(atoms), all = [];
    for (let i = 0; i < bases.length; i++) for (let j = i + 1; j < bases.length; j++) {
      const [first, second] = bases[j].order < bases[i].order ? [bases[j], bases[i]] : [bases[i], bases[j]]; // the nucleotide that comes first in the file is named first
      let bonds = canonicalBonds(first, second);
      if (!bonds) continue;
      bonds = bonds.filter(bond => bond.distance <= hbCutoff);
      if (!bonds.length) continue;
      const a = plane(RING.map(name => first.byName.get(name).xyz)), b = plane(RING.map(name => second.byName.get(name).xyz));
      const offset = sub(a.centre, b.centre), tilt = angleBetween(a.normal, b.normal), rise = Math.max(Math.abs(dot(offset, a.normal)), Math.abs(dot(offset, b.normal)));
      if (tilt > angle || rise > separation || norm(offset) > distance) continue;



      all.push({first: label(first), second: label(second), type: first.base + second.base === 'UG' || first.base + second.base === 'GU' ? 'wobble' : 'wc', bonds, separation: rise, angle: tilt});
    }
    const rows = all.slice(0, MAX_ROWS), groups = new Map(); // pairs come out in file order: each nucleotide with every later one

    for (const row of rows) {
      const key = pairKey(row.first.chain, row.second.chain), [first, second] = key.split('\u0000');
      if (!groups.has(key)) groups.set(key, {first, second, wc: 0, wobble: 0, total: 0, list: []});
      const group = groups.get(key);
      group[row.type] += 1; group.total += 1; group.list.push(row);
    }
    const byPair = [...groups.values()].map(group => ({...group, list: group.list.slice(0, MAX_LISTED), more: group.total - Math.min(group.total, MAX_LISTED)}));
    return {rows, byPair, wc: rows.filter(row => row.type === 'wc').length, wobble: rows.length - rows.filter(row => row.type === 'wc').length, total: rows.length, truncated: all.length - rows.length};
  }
  return {HB_CUTOFF, SEPARATION, ANGLE, DISTANCE, STACK_DISTANCE, MIN_AREA, MAX_ROWS, compute, computeStacks, hydrogenBonds};
});
