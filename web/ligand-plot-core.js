/* 2D ligand interaction diagram — pure functions, no DOM.
   The picture follows the conventions of LigPlot+ (Wallace, Laskowski &
   Thornton 1995) and PoseView (Stierand, Räsch & Rarey 2010): the ligand
   in the middle, the binding residues around it named by type, number
   and chain, hydrogen bonds as dashed lines with their length, and
   hydrophobic contacts as an arc with short spokes facing the partner.
   LigPlot+ and PoseView lay the ligand out from a library of residue
   templates; the ligands met here (density-modelled hit compounds,
   ions, glycans, novel inhibitors) have no template, so the ligand is
   drawn as seen from above its own best-fit plane (the two principal
   axes of its heavy atoms), and each residue is placed in the direction
   of its closest atom as projected onto that plane. Residue labels are
   pushed apart along the ellipse when they would overlap. The
   interactions are those of the ligands card (ligand-core.js); nothing
   is detected here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FoldspaceLigandPlot = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX_RESIDUES = 14; // labels around one ligand; the rest are counted
  const GAP = 0.40; // radians between neighbouring residue labels
  const LIGAND_RADIUS = 62, BOND_LENGTH = 26, PAD_X = 96, PAD_Y = 38; // pixels; the pads leave room for a label of up to about four Chinese characters
  const WIDTH = 460, HEIGHT = 310;
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const KIND = {covalent: 6, hbond: 5, metal: 5, salt: 4, pi: 4, cationpi: 4, halogen: 4, hydrophobic: 3, contact: 1}; // most specific kind of a residue, and its rank when the list is capped
  const NAME = {covalent: '共价', hbond: '氢键', metal: '配位', salt: '盐桥', pi: 'π 堆积', cationpi: '阳离子–π', halogen: '卤键', hydrophobic: '疏水', contact: '接触'};

  // The two principal axes of a set of points: power iteration on the
  // covariance, the second axis kept perpendicular to the first. Each
  // axis points to the positive side of its largest component, so the
  // picture does not mirror between runs.
  function plane(points) {
    const centre = [0, 1, 2].map(k => points.reduce((s, p) => s + p[k], 0) / points.length);
    const q = points.map(p => p.map((v, i) => v - centre[i]));
    const axis = start => {
      let v = start, best = null;
      for (let i = 0; i < 80; i++) {
        v = [0, 1, 2].map(k => q.reduce((s, p) => s + p[k] * dot(p, v), 0));
        const n = Math.hypot(...v);
        if (n < 1e-12) return null;
        v = v.map(x => x / n);
        best = v;
      }
      const k = best.indexOf(Math.max(...best.map(Math.abs)));
      return best[k] < 0 ? best.map(x => -x) : best;
    };
    const first = q.length > 1 ? axis([1, 0.3, 0.1]) : null;
    let second = null;
    if (first) {
      // Start from the coordinate axis with the most variance left after removing the first axis.
      const variance = v => q.reduce((s, p) => s + Math.pow(dot(p, v), 2), 0);
      const candidates = [0, 1, 2].map(k => [0, 1, 2].map(j => (j === k ? 1 : 0) - first[k] * first[j]));
      let v = candidates.reduce((a, b) => (variance(b) > variance(a) ? b : a));
      for (let i = 0; i < 80 && variance(v) > 1e-18; i++) {
        const w = [0, 1, 2].map(k => q.reduce((s, p) => s + p[k] * dot(p, v), 0)), along = dot(w, first);
        const next = w.map((x, k) => x - along * first[k]), n = Math.hypot(...next);
        if (n < 1e-12) break; // a straight chain: any direction across it will do
        v = next.map(x => x / n);
      }
      const k = [0, 1, 2].find(j => Math.abs(first[j]) < 0.9) ?? 0;
      second = v[k] < 0 ? v.map(x => -x) : v;
    }
    return {centre, first: first || [1, 0, 0], second: second || [0, 1, 0]};
  }

  // Every interaction of the row that names a binding residue.
  function interactions(row) {
    const keyOf = item => `${item.chain}|${item.resi}`, out = new Map();
    const nameIndex = name => row.own.findIndex(atom => atom.name === name);
    const add = (item, kind, extra) => {
      const key = keyOf(item);
      if (!out.has(key)) out.set(key, []);
      out.get(key).push({kind, ...extra});
    };
    row.contacts.forEach(item => add(item, 'contact', {atom: item.anchor, distance: item.nearest}));
    (row.covalent || []).forEach(item => add(item, 'covalent', {atom: nameIndex(item.ligAtom), distance: item.distance, name: item.name}));
    if (!row.polarCapped) {
      row.polar.forEach(item => add(item, 'hbond', {atom: nameIndex(item.ligAtom), distance: item.distance, role: item.role, name: item.name}));
      row.hydrophobic.forEach(item => add(item, 'hydrophobic', {atom: nameIndex(item.ligAtom)}));
      row.stacking.forEach(item => add(item, 'pi', {atom: nameIndex(item.ligandRing[0]), distance: item.distance, type: item.type}));
      row.cation.forEach(item => add(item, 'cationpi', {atom: nameIndex(item.ligandRing[0]), distance: item.distance}));
      row.salt.forEach(item => add(item, 'salt', {atom: nameIndex(item.atom), distance: item.distance}));
      row.halogen.forEach(item => add(item, 'halogen', {atom: nameIndex(item.atom), distance: item.distance, name: item.name}));
    }
    if (row.metal) row.metal.targets.filter(item => !item.water).forEach(item => add(item, 'metal', {atom: 0, distance: item.distance, name: item.name}));
    return out;
  }

  // Residues on an ellipse: first where they really are (projected),
  // then pushed apart along the ellipse until neighbouring labels clear.
  function place(list, rx, ry) {
    const gap = Math.min(GAP, 2 * Math.PI / list.length);
    let angles = list.map(item => item.angle);
    for (let pass = 0; pass < 400; pass++) {
      let moved = false;
      const order = angles.map((a, i) => i).sort((x, y) => angles[x] - angles[y]);
      order.forEach((i, k) => {
        const j = order[(k + 1) % order.length];
        let delta = (angles[j] - angles[i] + 2 * Math.PI) % (2 * Math.PI); // the last pair closes the circle
        if (delta < gap) { const push = (gap - delta) / 2; angles[i] -= push; angles[j] += push; moved = true; }
      });
      if (!moved) break;
    }
    return angles.map((angle, i) => ({...list[i], angle, x: rx * Math.cos(angle), y: -ry * Math.sin(angle)}));
  }

  function diagram(row, options = {}) {
    const max = Number.isInteger(options.maxResidues) && options.maxResidues > 0 ? Math.min(options.maxResidues, MAX_RESIDUES) : MAX_RESIDUES;
    const {centre, first, second} = plane(row.own.map(atom => atom.xyz));
    const flat = xyz => [dot([xyz[0] - centre[0], xyz[1] - centre[1], xyz[2] - centre[2]], first), dot([xyz[0] - centre[0], xyz[1] - centre[1], xyz[2] - centre[2]], second)];
    const raw = row.own.map(atom => flat(atom.xyz)), bonds = options.bonds || [];
    const length = bonds.length ? bonds.reduce((s, [i, j]) => s + Math.hypot(raw[i][0] - raw[j][0], raw[i][1] - raw[j][1]), 0) / bonds.length : 0;
    const extent = Math.max(1e-6, ...raw.flatMap(p => p.map(Math.abs)));
    const scale = raw.length > 1 ? Math.min(LIGAND_RADIUS / extent, length ? BOND_LENGTH / length : Infinity) : 1;
    const atoms = raw.map(([x, y], i) => ({x: x * scale, y: -y * scale, element: row.own[i].element || row.own[i].name?.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C'}));
    const half = [Math.max(...atoms.map(a => Math.abs(a.x)), 8), Math.max(...atoms.map(a => Math.abs(a.y)), 8)];
    const byKey = interactions(row), rankOf = item => Math.max(...byKey.get(item.key).map(i => KIND[i.kind]));
    const sorted = row.contacts.map((item, i) => ({item, i, key: `${item.chain}|${item.resi}`}))
      .filter(entry => byKey.has(entry.key))
      .sort((x, y) => rankOf(y) - rankOf(x) || x.item.nearest - y.item.nearest || x.i - y.i);
    const chosen = sorted.slice(0, max), omitted = sorted.length - chosen.length;
    const list = chosen.map((entry, k) => {
      const [x, y] = flat(entry.item.point), direct = row.own.length > 1 && Math.hypot(x, y) > 0.3; // an ion has no plane, and a residue straight above or below the plane has no side: both take an even place
      const items = byKey.get(entry.key), kind = items.find(i => i.kind !== 'contact' && i.kind !== 'hydrophobic')?.kind || (items.some(i => i.kind === 'hydrophobic') ? 'hydrophobic' : 'contact');
      const kinds = [...new Set(items.map(i => i.kind))].sort((x, y) => KIND[y] - KIND[x]); // strongest interaction first
      return {key: entry.key, label: `${entry.item.resn}${entry.item.chain}${entry.item.resi}`, kind, kinds, items, direct, angle: direct ? Math.atan2(y, x) : Math.PI / 2 - 2 * Math.PI * k / Math.max(chosen.length, 1)};
    });
    const radii = [half[0] + PAD_X, half[1] + PAD_Y]; // the ellipse the residues sit on
    const residues = place(list, radii[0], radii[1]).map((item, k) => ({...item, index: chosen[k].i}));
    return {
      width: WIDTH, height: HEIGHT, atoms, bonds, residues, radii, omitted,
      links: residues.flatMap(residue => residue.items.filter(item => item.kind !== 'contact').map(item => ({residue: residue.index, atom: item.atom < 0 ? row.contacts.find(c => `${c.chain}|${c.resi}` === residue.key)?.anchor ?? 0 : item.atom, kind: item.kind, distance: item.distance, text: NAME[item.kind]})))
    };
  }
  return {diagram, plane, MAX_RESIDUES, WIDTH, HEIGHT, KIND};
});
