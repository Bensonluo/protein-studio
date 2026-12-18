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
  const HB_CUTOFF = 3.5, SEPARATION = 2.5, ANGLE = 65, DISTANCE = 15, MAX_ROWS = 400, MAX_LISTED = 8;
  const BASE_OF = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'U'};
  const LETTER = {A:'A', G:'G', I:'I', C:'C', U:'U', DA:'A', DG:'G', DI:'I', DC:'C', DT:'T'};
  // donor of the first base – acceptor of the second, the canonical hydrogen bonds
  const BONDS = {AU:[['N6','O4'], ['N1','N3']], GC:[['O6','N4'], ['N1','N3'], ['N2','O2']], GU:[['O6','N3'], ['N1','O2'], ['N2','O4']]};
  const RING = ['N1','C2','N3','C4','C5','C6']; // the six-membered ring every standard base has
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
  return {HB_CUTOFF, SEPARATION, ANGLE, DISTANCE, MAX_ROWS, compute, hydrogenBonds};
});
