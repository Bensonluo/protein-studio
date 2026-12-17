/* Inertia ellipsoid — pure functions, no DOM.
   Moments of inertia about the centre of mass, as in classical mechanics
   and ChimeraX `measure inertia`: I(j,k) = sum_i m_i * (delta(j,k)*|x_i|^2
   - x_i,j * x_i,k). The principal axes are the eigenvectors of I, the
   moments about them its eigenvalues. The ellipsoid reported here is, as in
   ChimeraX, the uniform solid ellipsoid with the same principal axes and
   moments: a solid ellipsoid of semi-axes a >= b >= c has moments
   M(b^2+c^2)/5, M(a^2+c^2)/5, M(a^2+b^2)/5 about a, b, c, so with the
   eigenvalues sorted I1 <= I2 <= I3 and total mass M:
   a^2 = 5(I2+I3-I1)/(2M), b^2 = 5(I1+I3-I2)/(2M), c^2 = 5(I1+I2-I3)/(2M).
   A sphere of radius R gives a = b = c = R; a line gives b = c = 0; a
   plane gives c = 0. Eigenvalues come from Jacobi rotations on the
   symmetric 3x3 matrix.
   In the browser the module exposes window.FoldspaceInertia. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceInertia = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TOLERANCE = 1e-12, MAX_SWEEPS = 50;
  function eigenvalues(matrix) {
    const a = matrix.map(row => row.slice()); // Jacobi rotations, on a copy
    for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
      let off = 0, p = 0, q = 1;
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (Math.abs(a[i][j]) > off) { off = Math.abs(a[i][j]); p = i; q = j; }
      const scale = Math.abs(a[p][p]) + Math.abs(a[q][q]) + off;
      if (off <= TOLERANCE * scale) break;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c, app = a[p][p], aqq = a[q][q], apq = a[p][q];
      const others = [0, 1, 2].filter(i => i !== p && i !== q);
      for (const k of others) { const akp = a[k][p], akq = a[k][q]; a[k][p] = a[p][k] = c * akp - s * akq; a[k][q] = a[q][k] = s * akp + c * akq; }
      a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
      a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
      a[p][q] = a[q][p] = 0;
    }
    return [a[0][0], a[1][1], a[2][2]].sort((x, y) => x - y);
  }
  // atoms: [{name, xyz}] with element as the first letter of the name.
  function ellipsoid(atoms, massOf) {
    let mass = 0, x = 0, y = 0, z = 0;
    for (const atom of atoms) { const m = massOf(atom); mass += m; x += m * atom.xyz[0]; y += m * atom.xyz[1]; z += m * atom.xyz[2]; }
    if (!(mass > 0)) return {a: 0, b: 0, c: 0, elongation: null};
    x /= mass; y /= mass; z /= mass;
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
    for (const atom of atoms) {
      const m = massOf(atom), dx = atom.xyz[0] - x, dy = atom.xyz[1] - y, dz = atom.xyz[2] - z;
      xx += m * (dy * dy + dz * dz); yy += m * (dx * dx + dz * dz); zz += m * (dx * dx + dy * dy);
      xy -= m * dx * dy; xz -= m * dx * dz; yz -= m * dy * dz;
    }
    const [i1, i2, i3] = eigenvalues([[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]]), k = 5 / (2 * mass);
    const side = value => Math.sqrt(Math.max(0, k * value));
    const a = side(i2 + i3 - i1), b = side(i1 + i3 - i2), c = side(i1 + i2 - i3);
    return {a, b, c, elongation: b > 0 ? a / b : null};
  }
  return {eigenvalues, ellipsoid};
});
