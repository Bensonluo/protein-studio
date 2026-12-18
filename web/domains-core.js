/* Rigid units from a predicted aligned error (PAE) matrix — pure functions,
   no DOM.
   Residues whose relative positions the network is confident about form a
   group that moves as one body: a domain, or a subunit of a complex. The
   rule is the PAE parsing of phenix.process_predicted_model (Oeffner et al.,
   IUCrJ 2022, §4.2), which is pae_to_domains (tristanic/pae_to_domains):
     1. PAE(i, j) is the error of residue j when residue i is aligned; the
        matrix is not symmetric. Each off-diagonal pair is replaced by the
        lower of its two values (the better determination).
     2. Residues are nodes; a pair with mutual PAE below the cutoff (5 Å by
        default) gets an edge weighted 1 / PAE ** power (power 1).
     3. The graph is split by Clauset–Newman–Moore greedy modularity
        maximization, merging while the gain is not negative.
   Step 3 follows the NetworkX implementation the Phenix routine calls
   (greedy_modularity_communities, resolution 1, default stopping rule),
   including its tie-breaking, so the groups are the same ones.
   PAE follows whole chains, so this finds rigid units of any kind — a
   two-domain monomer gives two, a confident dimer gives one. It does not
   find evolutionary domains that are packed together.
   A pair counts only when both directions are present; a PAE of exactly 0
   is read as MIN_PAE so the weight stays finite.
   Largest structure accepted: MAX_TOKENS residues a side and MAX_EDGES pairs
   under the cutoff (about four seconds of computation). */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceDomains = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CUTOFF = 5, POWER = 1, MIN_PAE = 0.01, MAX_TOKENS = 6000, MAX_EDGES = 3000000, KEY = 1 << 20;

  // Mutual PAE: the lower of the two directed values; -1 where either is missing.
  function symmetric(pae) {
    const n = Array.isArray(pae) ? pae.length : 0;
    const values = new Float64Array(n * n).fill(-1);
    for (let i = 0; i < n; i++) {
      const row = pae[i];
      if (!Array.isArray(row) || row.length !== n) throw new Error('PAE 矩阵不是方阵');
      for (let j = i + 1; j < n; j++) {
        const a = row[j], b = pae[j][i];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        const low = Math.min(a, b);
        values[i * n + j] = low; values[j * n + i] = low;
      }
    }
    return {n, values};
  }

  // Indexed binary min-heap: one entry per key, found and moved by key.
  // The smaller priority wins; equal priorities go to the smaller key.
  class Queue {
    constructor() { this.items = []; this.where = new Map(); }
    get size() { return this.items.length; }
    root() { return this.items[0] || null; }
    push(k, p) { const e = {k, p, pos: this.items.length}; this.items.push(e); this.where.set(k, e); this.rise(e.pos); }
    remove(k) {
      const e = this.where.get(k);
      if (!e) return;
      const last = this.items.pop(); this.where.delete(k);
      if (e.pos < this.items.length) { this.items[e.pos] = last; last.pos = e.pos; this.fall(last.pos); }
    }
    update(k, p) {
      const e = this.where.get(k), old = e.p; e.p = p;
      if (p < old) this.rise(e.pos); else this.fall(e.pos);
    }
    less(a, b) { return a.p !== b.p ? a.p < b.p : a.k < b.k; }
    rise(pos) {
      const items = this.items, e = items[pos];
      while (pos > 0) {
        const up = (pos - 1) >> 1;
        if (!this.less(e, items[up])) break;
        items[pos] = items[up]; items[pos].pos = pos; pos = up;
      }
      items[pos] = e; e.pos = pos;
    }
    fall(pos) {
      const items = this.items, n = items.length, e = items[pos];
      for (;;) {
        let c = 2 * pos + 1;
        if (c >= n) break;
        if (c + 1 < n && this.less(items[c + 1], items[c])) c++;
        if (!this.less(items[c], e)) break;
        items[pos] = items[c]; items[pos].pos = pos; pos = c;
      }
      items[pos] = e; e.pos = pos;
    }
  }

  // Edges below the cutoff. `share` is half the weighted degree over the
  // total, the quantity NetworkX calls a and b. The sums are taken in the
  // same order as there (degrees of residues 0..n-1, halved): equal gains
  // are common and rounding decides which pair is merged first.
  function graphFrom(pae, cutoff, power) {
    const {n, values} = symmetric(pae);
    if (n > MAX_TOKENS) throw new Error(`结构过大（${n} 个残基，上限 ${MAX_TOKENS}）`);
    const rows = Array.from({length: n}, (_, index) => ({index, weight: new Map(), gain: new Map(), queue: new Queue(), share: 0, members: [index]}));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const v = values[i * n + j];
      if (v < 0 || v >= cutoff) continue;
      const w = 1 / Math.pow(Math.max(v, MIN_PAE), power);
      rows[i].weight.set(j, w); rows[j].weight.set(i, w);
      rows[i].share += w; rows[j].share += w;
    }
    if (rows.reduce((s, r) => s + r.weight.size, 0) > 2 * MAX_EDGES) throw new Error(`单元之间连接过多（超过 ${MAX_EDGES} 对）`);
    const total = rows.reduce((s, r) => s + r.share, 0) / 2, q0 = 1 / total;
    for (const r of rows) r.share = r.share * q0 * 0.5;
    return {rows, total, q0};
  }

  // The merge loop is a transcription of NetworkX's
  // _greedy_modularity_communities_generator: a queue of the best entry of
  // each group (`best`), each group its own queue of neighbours.
  function merge(rows, q0) {
    const best = new Queue();
    const key = (row, col) => row * KEY + col;
    const publish = r => { const top = r.queue.root(); if (top) best.push(key(r.index, top.k), top.p); };
    for (const r of rows) {
      for (const [w, weight] of r.weight) { const dq = q0 * weight - (r.share * rows[w].share + r.share * rows[w].share); r.gain.set(w, dq); r.queue.push(w, -dq); }
      r.weight = null; publish(r);
    }
    while (best.size > 1) {
      const picked = best.items[0];
      if (picked.p > 0) break; // NetworkX stops at the first negative gain
      const u = Math.floor(picked.k / KEY), v = picked.k % KEY, gone = rows[u], kept = rows[v];
      best.remove(picked.k);
      gone.queue.remove(v); publish(gone);
      if (kept.queue.root()?.k === u) { best.remove(key(v, u)); kept.queue.remove(u); publish(kept); } else kept.queue.remove(u);
      rejoin(rows, key, best, u, v);
      for (const w of gone.gain.keys()) forget(rows, key, best, w, u, v);
      gone.gain.clear();
      kept.share += gone.share; gone.share = 0;
      kept.members = kept.members.concat(gone.members); gone.members = [];
    }
  }

  // Gains of the merged group (v) with every neighbour of either part.
  function rejoin(rows, key, best, u, v) {
    const gone = rows[u], kept = rows[v], joined = new Set(gone.gain.keys());
    for (const w of kept.gain.keys()) joined.add(w);
    for (const w of joined) {
      if (w === u || w === v) continue;
      const inGone = gone.gain.has(w), inKept = kept.gain.has(w);
      const dq = inGone && inKept ? kept.gain.get(w) + gone.gain.get(w)
        : inKept ? kept.gain.get(w) - (gone.share * rows[w].share + rows[w].share * gone.share)
        : gone.gain.get(w) - (kept.share * rows[w].share + rows[w].share * kept.share);
      record(best, key, kept, w, dq, inKept); record(best, key, rows[w], v, dq, inKept);
    }
  }
  function record(best, key, row, col, dq, exists) {
    const k = key(row.index, col), old = row.queue.root(), had = old && {k: old.k, p: old.p};
    if (exists) row.queue.update(col, -dq); else row.queue.push(col, -dq);
    row.gain.set(col, dq);
    const now = row.queue.root();
    if (!had) best.push(k, now.p);
    else if (had.k !== now.k || had.p !== now.p) { best.remove(key(row.index, had.k)); best.push(key(row.index, now.k), now.p); }
  }
  // The merged group (u) leaves the row of each of its neighbours (w).
  function forget(rows, key, best, w, u, v) {
    const row = rows[w], old = row.queue.root();
    row.gain.delete(u);
    if (w === v) return; // its entry was already handled when the pair was picked
    if (old && old.k === u) { best.remove(key(w, u)); row.queue.remove(u); const now = row.queue.root(); if (now) best.push(key(w, now.k), now.p); }
    else row.queue.remove(u);
  }

  function communities(pae, options) {
    const {cutoff = CUTOFF, power = POWER} = options || {};
    const {rows, q0} = graphFrom(pae, cutoff, power);
    if (q0 > 0 && rows.length > 1) merge(rows, q0);
    return rows.filter(r => r.members.length) // largest first, then by first residue
      .map(r => r.members.sort((x, y) => x - y)).sort((x, y) => y.length - x.length || x[0] - y[0]);
  }
  return {CUTOFF, POWER, MAX_TOKENS, MAX_EDGES, symmetric, communities};
});
