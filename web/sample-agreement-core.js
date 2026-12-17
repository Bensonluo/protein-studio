/* Sample-agreement math for ranked structure samples — pure functions, no DOM.
   Pairwise Cα least-squares RMSD (Horn's quaternion method) with per-chain RMS
   displacement, TM-score (search ported from the Zhang lab TMscore.cpp
   TMscore8_search; Zhang & Skolnick, Proteins 2004, 57:702-710), iterative
   ensemble superposition for per-residue RMSF, and medoid / outlier roles
   (the sample closest to every other sample / the one furthest from them).
   In the browser the module exposes window.FoldspaceSampleAgreement and
   reuses the app's global jacobiMaxEigen4 solver; under Node it exports a
   factory so a differential harness can inject its own solver. */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceSampleAgreement = lib.create({jacobiMaxEigen4: matrix => root.jacobiMaxEigen4(matrix)});
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_SAMPLES = 20;
  // Below this residue count every fragment start is a search seed; above it
  // a fixed seed budget keeps the cost bounded on long complexes.
  const EXHAUSTIVE_RESIDUES = 60;
  const ITERATION_LIMIT = 20;
  const ENSEMBLE_PASSES = 12;
  const CONVERGED = 1e-9;
  const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

  // d0 of the TM-score kernel (Å): length-dependent above 21 residues.
  const tmD0 = n => (n <= 21 ? 0.5 : Math.max(0.5, 1.24 * Math.cbrt(n - 15) - 1.8));
  // Fragment lengths L, L/2, L/4, ... down to the 4-residue floor.
  function tmFragmentLengths(n) {
    const floor = Math.min(4, n), lengths = [];
    for (let length = Math.trunc(n); length > floor; length = Math.trunc(length / 2)) lengths.push(length);
    lengths.push(floor);
    return lengths;
  }
  const tmSeedBudget = n => Math.max(19, Math.min(400, Math.floor(15000 / Math.max(1, n))));
  // Start offsets seeded for one fragment length: all of them while cheap,
  // otherwise evenly spaced offsets sharing the seed budget.
  function tmSeeds(n, length, available) {
    if (n <= EXHAUSTIVE_RESIDUES) return Array.from({length: available}, (_, k) => k);
    const share = Math.max(1, Math.floor(tmSeedBudget(n) / tmFragmentLengths(n).length));
    const count = Math.min(available, share);
    return Array.from({length: count}, (_, k) => (count === 1 ? 0 : Math.round((k * (available - 1)) / (count - 1))));
  }

  // Every residue needs three finite coordinates.
  function flatten(sample) {
    const points = sample && sample.coords;
    if (!points || !(points.length > 0)) throw new Error('结构 Cα 坐标无效');
    const flat = new Float64Array(3 * points.length);
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      if (!point || ![point[0], point[1], point[2]].every(Number.isFinite)) throw new Error('结构 Cα 坐标无效');
      flat[3 * i] = point[0]; flat[3 * i + 1] = point[1]; flat[3 * i + 2] = point[2];
    }
    return flat;
  }

  // Residues must correspond one-to-one across samples. Residue keys, when
  // every sample provides them, define the correspondence (so samples may
  // list the same residues in a different order); without keys position i of
  // one sample is residue i of every other.
  function correspondence(list) {
    const n = list[0].coords.length;
    if (list.some(sample => sample.coords.length !== n)) throw new Error('采样间残基无法一一对应');
    const order = list.map(() => null);
    if (!list.every(sample => Array.isArray(sample.keys))) return {keys: null, order};
    const reference = list[0].keys;
    if (new Set(reference).size !== n) throw new Error('采样间残基无法一一对应');
    list.forEach((sample, s) => {
      const seen = new Map(sample.keys.map((key, i) => [key, i]));
      if (sample.keys.length !== n || seen.size !== n || reference.some(key => !seen.has(key))) throw new Error('采样间残基无法一一对应');
      order[s] = reference.map(key => seen.get(key));
    });
    return {keys: reference.slice(), order};
  }
  const reorder = (flat, order) => {
    if (!order) return flat;
    const out = new Float64Array(flat.length);
    order.forEach((from, to) => {
      out[3 * to] = flat[3 * from]; out[3 * to + 1] = flat[3 * from + 1]; out[3 * to + 2] = flat[3 * from + 2];
    });
    return out;
  };

  function create({jacobiMaxEigen4}) {
    if (typeof jacobiMaxEigen4 !== 'function') throw new Error('采样一致性需要 jacobiMaxEigen4 特征值求解器');

    // Optimal rigid transform of the selected points of X onto the matching
    // points of Y (Horn 1987): cross-covariance of centered coordinates ->
    // symmetric 4x4 quaternion matrix -> largest eigenvector = rotation.
    function fit(X, Y, index, count, start) {
      let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0;
      for (let k = 0; k < count; k++) {
        const i = index ? index[k] : start + k;
        fx += X[3 * i]; fy += X[3 * i + 1]; fz += X[3 * i + 2];
        tx += Y[3 * i]; ty += Y[3 * i + 1]; tz += Y[3 * i + 2];
      }
      fx /= count; fy /= count; fz /= count; tx /= count; ty /= count; tz /= count;
      const s = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let k = 0; k < count; k++) {
        const i = index ? index[k] : start + k;
        const p = [X[3 * i] - fx, X[3 * i + 1] - fy, X[3 * i + 2] - fz];
        const q = [Y[3 * i] - tx, Y[3 * i + 1] - ty, Y[3 * i + 2] - tz];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s[r][c] += p[r] * q[c];
      }
      const {vector} = jacobiMaxEigen4([
        [s[0][0] + s[1][1] + s[2][2], s[1][2] - s[2][1], s[2][0] - s[0][2], s[0][1] - s[1][0]],
        [s[1][2] - s[2][1], s[0][0] - s[1][1] - s[2][2], s[0][1] + s[1][0], s[0][2] + s[2][0]],
        [s[2][0] - s[0][2], s[0][1] + s[1][0], -s[0][0] + s[1][1] - s[2][2], s[1][2] + s[2][1]],
        [s[0][1] - s[1][0], s[0][2] + s[2][0], s[1][2] + s[2][1], -s[0][0] - s[1][1] + s[2][2]]]);
      const norm = Math.hypot(vector[0], vector[1], vector[2], vector[3]) || 1;
      const w = vector[0] / norm, x = vector[1] / norm, y = vector[2] / norm, z = vector[3] / norm;
      const R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                 [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                 [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
      const t = [tx, ty, tz].map((value, r) => value - (R[r][0] * fx + R[r][1] * fy + R[r][2] * fz));
      return {R, t};
    }
    // Fill `moved` with R·X + t (scratch buffer owned by the caller).
    function applyInto(moved, X, {R, t}) {
      for (let i = 0; i < X.length; i += 3) {
        moved[i] = R[0][0] * X[i] + R[0][1] * X[i + 1] + R[0][2] * X[i + 2] + t[0];
        moved[i + 1] = R[1][0] * X[i] + R[1][1] * X[i + 1] + R[1][2] * X[i + 2] + t[1];
        moved[i + 2] = R[2][0] * X[i] + R[2][1] * X[i + 1] + R[2][2] * X[i + 2] + t[2];
      }
      return moved;
    }

    // TM-score of X onto Y over all n aligned residues (equal lengths, so the
    // score is symmetric): fragment-seeded superpositions refined on the
    // residues inside the search cutoff, keeping the largest score seen.
    function tmSearch(X, Y, seeds = tmSeeds) {
      const n = X.length / 3, d0 = tmD0(n), d02 = d0 * d0;
      const search = Math.min(8, Math.max(4.5, d0));
      const initialCut = (search - 1) ** 2, iterationCut = (search + 1) ** 2;
      const moved = new Float64Array(3 * n), distance2 = new Float64Array(n);
      const sets = [new Int32Array(n), new Int32Array(n)];
      let best = -1, used = 0;
      const score = (transform, cut, members) => {
        applyInto(moved, X, transform);
        let sum = 0, count = 0;
        for (let i = 0, j = 0; i < n; i++, j += 3) {
          const dx = moved[j] - Y[j], dy = moved[j + 1] - Y[j + 1], dz = moved[j + 2] - Y[j + 2];
          const d2 = dx * dx + dy * dy + dz * dz;
          distance2[i] = d2;
          if (d2 < cut) members[count++] = i;
          sum += 1 / (1 + d2 / d02);
        }
        // Keep at least three residues to fit on: widen the cutoff in 0.5 Å steps.
        for (let inc = 1; count < 3 && n > 3; inc++) {
          const limit = (Math.sqrt(cut) + inc * 0.5) ** 2;
          count = 0;
          for (let i = 0; i < n; i++) if (distance2[i] < limit) members[count++] = i;
        }
        return {sum: sum / n, count};
      };
      const sameMembers = (a, b, count) => {
        for (let k = 0; k < count; k++) if (a[k] !== b[k]) return false;
        return true;
      };
      for (const length of tmFragmentLengths(n)) {
        for (const start of seeds(n, length, n - length + 1)) {
          used++;
          let state = score(fit(X, Y, null, length, start), initialCut, sets[0]);
          best = Math.max(best, state.sum);
          let current = 0;
          for (let iteration = 0; iteration < ITERATION_LIMIT && state.count >= 3; iteration++) {
            const refined = score(fit(X, Y, sets[current], state.count, 0), iterationCut, sets[1 - current]);
            best = Math.max(best, refined.sum);
            const settled = refined.count === state.count && sameMembers(sets[1 - current], sets[current], refined.count);
            state = refined;
            current = 1 - current;
            if (settled) break;
          }
        }
      }
      return {tm: best, d0, seeds: used};
    }

    // Least-squares RMSD over all residues plus the RMS displacement of each
    // chain under that global fit, and the TM-score.
    function pairwise(X, Y, chainIndex, chainCount, seeds) {
      const n = X.length / 3, moved = new Float64Array(3 * n);
      applyInto(moved, X, fit(X, Y, null, n, 0));
      const sum = new Float64Array(chainCount), count = new Float64Array(chainCount);
      let total = 0;
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        const d2 = (moved[j] - Y[j]) ** 2 + (moved[j + 1] - Y[j + 1]) ** 2 + (moved[j + 2] - Y[j + 2]) ** 2;
        total += d2;
        sum[chainIndex[i]] += d2;
        count[chainIndex[i]]++;
      }
      const chainRmsd = Array.from(sum, (value, c) => Math.sqrt(value / count[c]));
      return {rmsd: Math.sqrt(total / n), chainRmsd, tm: tmSearch(X, Y, seeds).tm};
    }

    // Per-residue RMSF after superposing every sample on the ensemble mean
    // structure, refined until the mean stops moving (the average-structure
    // fit behind g_rmsf / MDAnalysis RMSF).
    function ensembleRmsf(frames, n) {
      const count = frames.length;
      const accumulator = new Float64Array(3 * n);
      const meanOf = aligned => {
        accumulator.fill(0);
        for (const frame of aligned) for (let j = 0; j < accumulator.length; j++) accumulator[j] += frame[j] / count;
        return accumulator.slice();
      };
      let aligned = frames.map(frame => applyInto(new Float64Array(3 * n), frame, fit(frame, frames[0], null, n, 0)));
      for (let pass = 0; pass < ENSEMBLE_PASSES; pass++) {
        const target = meanOf(aligned);
        let drift = 0;
        aligned = aligned.map(frame => {
          const next = applyInto(new Float64Array(3 * n), frame, fit(frame, target, null, n, 0));
          for (let j = 0; j < next.length; j++) drift += (next[j] - frame[j]) ** 2;
          return next;
        });
        if (Math.sqrt(drift / (count * n)) < CONVERGED) break;
      }
      const mean = meanOf(aligned);
      return Float64Array.from({length: n}, (_, i) => {
        const j = 3 * i;
        let sum = 0;
        for (const frame of aligned) sum += (frame[j] - mean[j]) ** 2 + (frame[j + 1] - mean[j + 1]) ** 2 + (frame[j + 2] - mean[j + 2]) ** 2;
        return Math.sqrt(sum / count);
      });
    }

    // Medoid = smallest mean RMSD to the other samples (ties -> lowest rank);
    // outlier = the only sample with the largest one. Two samples carry no role.
    function roles(rowRmsd) {
      if (rowRmsd.length < 3) return {medoid: null, outlier: null};
      const low = Math.min(...rowRmsd), high = Math.max(...rowRmsd);
      const far = Array.from(rowRmsd).filter(value => same(value, high)).length;
      return {medoid: rowRmsd.findIndex(value => same(value, low)), outlier: far === 1 ? rowRmsd.indexOf(high) : null};
    }

    // samples: [{name, rank, coords: [[x,y,z]...], chains: [id per residue], keys: ['chain|resnum' per residue]}]
    // options.seeds overrides the TM search seed plan (harness only).
    function compute(samples, options = {}) {
      const list = Array.from(samples || []);
      if (list.length < 2) throw new Error('采样一致性至少需要 2 个采样');
      if (list.length > MAX_SAMPLES) throw new Error(`采样一致性一次最多分析 ${MAX_SAMPLES} 个采样`);
      const coords = list.map(flatten);
      const n = coords[0].length / 3;
      const {keys, order} = correspondence(list);
      if (n < 3) throw new Error('结构 Cα 少于 3 个，无法叠合');
      const frames = coords.map((flat, s) => reorder(flat, order[s]));
      const chains = [], chainIndex = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        const id = String((Array.isArray(list[0].chains) && list[0].chains[i]) || 'A');
        if (!chains.includes(id)) chains.push(id);
        chainIndex[i] = chains.indexOf(id);
      }
      const seeds = options.seeds || tmSeeds, count = frames.length;
      const rowRmsd = new Float64Array(count), rowTm = new Float64Array(count), chainSum = new Float64Array(chains.length);
      const pairs = [];
      for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
        const pair = pairwise(frames[i], frames[j], chainIndex, chains.length, seeds);
        pairs.push({i, j, rmsd: pair.rmsd, tm: pair.tm, chainRmsd: Object.fromEntries(chains.map((id, c) => [id, pair.chainRmsd[c]]))});
        pair.chainRmsd.forEach((value, c) => { chainSum[c] += value; });
        rowRmsd[i] += pair.rmsd / (count - 1); rowRmsd[j] += pair.rmsd / (count - 1);
        rowTm[i] += pair.tm / (count - 1); rowTm[j] += pair.tm / (count - 1);
      }
      const {medoid, outlier} = roles(rowRmsd);
      const rmsf = ensembleRmsf(frames, n);
      const chainMeanRmsf = {};
      chains.forEach((id, c) => {
        const members = Array.from(rmsf).filter((_, i) => chainIndex[i] === c);
        chainMeanRmsf[id] = Math.sqrt(average(members.map(value => value * value)));
      });
      return {
        count, length: n, d0: tmD0(n), chains, keys, order,
        pairs,
        samples: list.map((sample, i) => ({
          name: sample.name, rank: sample.rank, meanRmsd: rowRmsd[i], meanTm: rowTm[i],
          role: i === medoid ? 'medoid' : i === outlier ? 'outlier' : ''})),
        meanRmsd: average(pairs.map(pair => pair.rmsd)), maxRmsd: Math.max(...pairs.map(pair => pair.rmsd)),
        meanTm: average(pairs.map(pair => pair.tm)), minTm: Math.min(...pairs.map(pair => pair.tm)),
        chainMeanRmsd: Object.fromEntries(chains.map((id, c) => [id, chainSum[c] / pairs.length])),
        chainMeanRmsf, medoid, outlier,
        residues: Array.from(rmsf, (value, i) => ({chain: chains[chainIndex[i]], rmsf: value, key: keys ? keys[i] : `${chains[chainIndex[i]]}|${i + 1}`})),
        rmsf
      };
    }
    return {MAX_SAMPLES, compute, pairwise, tmSearch, fit, applyInto, tmD0, tmFragmentLengths, tmSeedBudget, tmSeeds};
  }
  return {create, MAX_SAMPLES, tmD0, tmFragmentLengths, tmSeedBudget, tmSeeds};
});
