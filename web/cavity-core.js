/* Enclosed cavities of a structure on a 1 angstrom grid. A grid point is
   solid when a solvent probe centred on it would overlap an atom (Bondi van
   der Waals radius plus the probe radius). Free points are flooded from the
   border of the grid; what stays dry is sealed off from the bulk solvent,
   i.e. an internal cavity. This is the enclosed-region volume of ChimeraX
   `measure volume` and of CASTp. Pure functions, no DOM; in the browser the
   module exposes window.FoldspaceCavity. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceCavity = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STEP = 1.0; // angstrom, the grid spacing
  const MARGIN = 6; // angstrom of empty grid around the atoms
  const MIN_POINTS = 3; // smaller components are noise of the grid
  const MAX_ATOMS = 20000, MAX_CELLS = 6000000;
  const CELL_REACH = 0.87; // half the cell diagonal: a cell centre may sit this far from the grid node nearest an atom
  const RADII = {C: 1.70, N: 1.55, O: 1.52, S: 1.80, P: 1.80, OTHER: 1.80}; // Bondi
  const PROBE_RADIUS = 1.4;
  const NEIGHBOURS = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) NEIGHBOURS.push([dx, dy, dz]);

  const radiusOf = atom => RADII[atom.element] ?? RADII.OTHER;
  const heavy = atoms => (atoms || []).filter(atom => !['H', 'D'].includes(atom.element) && Array.isArray(atom.xyz) && atom.xyz.every(Number.isFinite));
  const gridOf = (list, probe) => {
    const lo = [0, 1, 2].map(k => Math.floor(Math.min(...list.map(atom => atom.xyz[k]))) - MARGIN), hi = [0, 1, 2].map(k => Math.ceil(Math.max(...list.map(atom => atom.xyz[k]))) + MARGIN);
    const size = hi.map((value, k) => value - lo[k]), cells = size[0] * size[1] * size[2];
    if (cells > MAX_CELLS) throw new Error(`结构跨度太大（${size.join(' × ')} Å），空腔检测最多处理 ${MAX_CELLS} 个网格点。`);
    return {nx: size[0], ny: size[1], nz: size[2], lo, solid: new Uint8Array(cells), probe};
  };
  // Solid flag per grid cell: a probe centred on the cell overlaps an atom.
  function markProtein(atoms, grid) {
    const {nx, ny, nz, lo, solid, probe} = grid, size = [nx, ny, nz];
    atoms.forEach(atom => {
      const r = radiusOf(atom) + probe, span = Math.ceil(r / STEP);
      const home = atom.xyz.map((value, k) => Math.floor((value - lo[k]) / STEP));
      for (let dx = -span; dx <= span; dx++) for (let dy = -span; dy <= span; dy++) for (let dz = -span; dz <= span; dz++) {
        const cell = [home[0] + dx, home[1] + dy, home[2] + dz];
        if (cell.some((value, k) => value < 0 || value >= size[k])) continue;
        const delta = cell.map((value, k) => lo[k] + STEP * (value + 0.5) - atom.xyz[k]);
        if (delta[0] * delta[0] + delta[1] * delta[1] + delta[2] * delta[2] <= r * r) solid[(cell[0] * ny + cell[1]) * nz + cell[2]] = 1;
      }
    });
    return solid;
  }
  const centreOf = (grid, index) => [Math.floor(index / (grid.ny * grid.nz)), Math.floor(index / grid.nz) % grid.ny, index % grid.nz].map((value, k) => grid.lo[k] + STEP * (value + 0.5));
  // Free cells linked to the border of the grid, 26 neighbours.
  function connectedToBorder(grid) {
    const {nx, ny, nz, solid} = grid, wet = new Uint8Array(solid.length), stack = [];
    const visit = index => { if (!solid[index] && !wet[index]) { wet[index] = 1; stack.push(index); } };
    const atBorder = index => index % nz === 0 || index % nz === nz - 1 || Math.floor(index / nz) % ny === 0 || Math.floor(index / nz) % ny === ny - 1 || Math.floor(index / (nz * ny)) === 0 || Math.floor(index / (nz * ny)) === nx - 1;
    for (let index = 0; index < solid.length; index++) if (atBorder(index)) visit(index);
    while (stack.length) {
      const index = stack.pop(), x = Math.floor(index / (nz * ny)), y = Math.floor(index / nz) % ny, z = index % nz;
      NEIGHBOURS.forEach(([dx, dy, dz]) => {
        const cell = [x + dx, y + dy, z + dz];
        if (cell.every((value, k) => value >= 0 && value < [nx, ny, nz][k])) visit((cell[0] * ny + cell[1]) * nz + cell[2]);
      });
    }
    return wet;
  }
  // Dry free cells form the cavities: connected components, largest first.
  function cavitiesOf(grid, wet) {
    const {nx, ny, nz, solid} = grid, seen = new Uint8Array(solid.length), found = [];
    for (let x = 1; x < nx - 1; x++) for (let y = 1; y < ny - 1; y++) for (let z = 1; z < nz - 1; z++) {
      const start = (x * ny + y) * nz + z;
      if (solid[start] || wet[start] || seen[start]) continue;
      const cells = [], stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const index = stack.pop(), a = Math.floor(index / (nz * ny)), b = Math.floor(index / nz) % ny, c = index % nz;
        cells.push(index);
        NEIGHBOURS.forEach(([dx, dy, dz]) => {
          const cell = [a + dx, b + dy, c + dz], next = (cell[0] * ny + cell[1]) * nz + cell[2];
          if (solid[next] || wet[next] || seen[next]) return;
          seen[next] = 1;
          stack.push(next);
        });
      }
      if (cells.length >= MIN_POINTS) found.push(cells);
    }
    return found;
  }
  // Lining residues, hydrophobic share and the largest probe radius that fits
  // (the most open cell of the cavity, measured from the van der Waals surface).
  function describe(atoms, grid, cells, apolar) {
    const points = cells.map(index => centreOf(grid, index)), residues = new Map();
    const clearance = (atom, point) => Math.hypot(...point.map((value, d) => value - atom.xyz[d])) - radiusOf(atom);
    const gaps = points.map(point => Math.min(...atoms.map(atom => clearance(atom, point)))); // open distance of each cell
    const widest = Math.max(...gaps);
    atoms.forEach(atom => {
      const key = `${atom.chain}:${atom.resi}:${atom.resn}`;
      if (Number.isInteger(atom.resi) && !residues.has(key) && gaps.some((gap, k) => clearance(atom, points[k]) <= grid.probe + CELL_REACH && gap < grid.probe + 0.5)) residues.set(key, {chain: atom.chain, resi: atom.resi, resn: atom.resn});
    });
    const lining = [...residues.values()];
    const apolarCount = lining.filter(residue => apolar.has(residue.resn)).length;
    return {residues: lining, hydrophobicCount: apolarCount, hydrophobicShare: lining.length ? lining.filter(residue => apolar.has(residue.resn)).length / lining.length : 0, probeRadius: widest};
  }
  function compute(atoms, hydrophobic, probe = PROBE_RADIUS) {
    const list = heavy(atoms);
    if (!list.length) return {step: STEP, probe, cavities: [], total: 0, volume: 0};
    if (list.length > MAX_ATOMS) throw new Error(`结构过大（${list.length} 个重原子），空腔检测最多计算 ${MAX_ATOMS} 个。`);
    const grid = gridOf(list, probe);
    markProtein(list, grid);
    const apolar = new Set(hydrophobic || []);
    const cavities = cavitiesOf(grid, connectedToBorder(grid)).map(cells => {
      const {residues, hydrophobicCount, hydrophobicShare, probeRadius} = describe(list, grid, cells, apolar);
      return {
        volume: cells.length * STEP ** 3, probeRadius,
        centre: [0, 1, 2].map(k => cells.reduce((sum, index) => sum + centreOf(grid, index)[k], 0) / cells.length),
        residues, hydrophobicCount, hydrophobicShare
      };
    }).sort((a, b) => b.volume - a.volume);
    return {step: STEP, probe, cavities, total: cavities.length, volume: cavities.reduce((sum, cavity) => sum + cavity.volume, 0)};
  }
  return {STEP, MARGIN, MIN_POINTS, MAX_ATOMS, PROBE_RADIUS, RADII, markProtein, connectedToBorder, cavitiesOf, describe, compute};
});
