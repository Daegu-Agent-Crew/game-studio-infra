/* eslint-disable no-var, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original port: logic fidelity first (spec 3), typing hardening at L1 @game/core (PR-B decision)
/* 라인바운드 core — util.ts (2D 원본 TS 포트, PR-B)
 * Pure math / RNG. 결정론: mulberry32 시드 PRNG. */
/* ============================================================================
 * 라인바운드 (Lanebound) — util.js
 * Pure math / RNG helpers. No DOM. Shared by game logic and the node test suite.
 * ==========================================================================*/
  /* TS 포트 — LB 네임스페이스를 ES 모듈로 전환 (원본: docs/references/lanebound-2d/util.js) */
  export const U = {};

  U.TAU = Math.PI * 2;

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.approach = function (v, target, step) {
    if (v < target) return Math.min(v + step, target);
    return Math.max(v - step, target);
  };
  U.dist2 = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  U.dist = function (ax, ay, bx, by) { return Math.sqrt(U.dist2(ax, ay, bx, by)); };
  U.angle = function (ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); };
  U.norm = function (x, y) { var l = Math.sqrt(x * x + y * y) || 1; return { x: x / l, y: y / l }; };
  U.angDiff = function (a, b) {
    var d = (b - a) % U.TAU;
    if (d > Math.PI) d -= U.TAU;
    if (d < -Math.PI) d += U.TAU;
    return d;
  };
  U.smooth = function (t) { return t * t * (3 - 2 * t); };
  U.easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  U.easeInCubic = function (t) { return t * t * t; };

  /* Deterministic PRNG (mulberry32) so runs can be replayed/tested. */
  U.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.rand = function (r, a, b) { return a + (b - a) * r(); };
  U.randInt = function (r, a, b) { return Math.floor(a + (b - a + 1) * r()); };
  U.chance = function (r, p) { return r() < p; };
  U.pick = function (r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; };
  U.shuffle = function (r, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  };

  /* Weighted pick: items carry {weight} or a weightFn. */
  U.weightedPick = function (r, items, weightOf) {
    var total = 0, i, w;
    for (i = 0; i < items.length; i++) {
      w = weightOf ? weightOf(items[i]) : (items[i].weight || 1);
      total += Math.max(0, w);
    }
    if (total <= 0) return null;
    var roll = r() * total;
    for (i = 0; i < items.length; i++) {
      w = Math.max(0, weightOf ? weightOf(items[i]) : (items[i].weight || 1));
      if (roll < w) return items[i];
      roll -= w;
    }
    return items[items.length - 1];
  };

  /* Catmull-Rom sampled polyline path with cumulative length lookup. */
  U.Path = function Path(pts, samplesPerSeg) {
    this.pts = pts;
    this.samples = [];
    var n = pts.length;
    var sp = samplesPerSeg || 24;
    for (var i = 0; i < n - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
      for (var s = 0; s < sp; s++) {
        var t = s / sp;
        var t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        this.samples.push({ x: x, y: y, d: 0 });
      }
    }
    this.samples.push({ x: pts[n - 1][0], y: pts[n - 1][1], d: 0 });
    var acc = 0;
    for (var k = 0; k < this.samples.length; k++) {
      if (k > 0) {
        var a = this.samples[k - 1], b = this.samples[k];
        acc += U.dist(a.x, a.y, b.x, b.y);
      }
      this.samples[k].d = acc;
    }
    this.length = acc || 1;
  };

  U.Path.prototype.at = function (t) {
    t = U.clamp(t, 0, 1);
    var target = t * this.length;
    var lo = 0, hi = this.samples.length - 1;
    while (lo < hi - 1) {
      var mid = (lo + hi) >> 1;
      if (this.samples[mid].d < target) lo = mid; else hi = mid;
    }
    var a = this.samples[lo], b = this.samples[hi];
    var seg = (b.d - a.d) || 1;
    var f = U.clamp((target - a.d) / seg, 0, 1);
    return {
      x: U.lerp(a.x, b.x, f),
      y: U.lerp(a.y, b.y, f),
      ang: Math.atan2(b.y - a.y, b.x - a.x)
    };
  };

  U.Path.prototype.nearestT = function (x, y, step) {
    var best = 0, bd = Infinity, st = step || 0.004;
    for (var t = 0; t <= 1.0001; t += st) {
      var p = this.at(t);
      var d = U.dist2(p.x, p.y, x, y);
      if (d < bd) { bd = d; best = t; }
    }
    return { t: best, d: Math.sqrt(bd) };
  };

  /* Format helpers */
  U.fmt = function (n) {
    n = Math.round(n);
    if (n >= 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  };
  U.pct = function (v) { return Math.round(v * 100) + '%'; };

  U.pointSegDist2 = function (px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay;
    var wx = px - ax, wy = py - ay;
    var c1 = vx * wx + vy * wy;
    if (c1 <= 0) return U.dist2(px, py, ax, ay);
    var c2 = vx * vx + vy * vy;
    if (c2 <= c1) return U.dist2(px, py, bx, by);
    var t = c1 / c2;
    return U.dist2(px, py, ax + vx * t, ay + vy * t);
  };
