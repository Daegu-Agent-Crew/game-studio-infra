/* ============================================================================
 * 라인바운드 (Lanebound) — render/canvas2d.ts
 * Canvas 2D renderer ported from 2D original.
 * ==========================================================================*/
/* eslint-disable @typescript-eslint/no-explicit-any, no-var, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original render.js port: logic fidelity first
import { U } from '../core/util';
import { CFG, champById } from '../core/config';
import { State } from '../core/state';

let rngState = 0x9e3779b9;
function nextRand(): number {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
}

let drawCalls = 0;
export const R: Record<string, any> = {
  getDrawCalls: (): number => drawCalls,
  bumpDrawCall: (): void => { drawCalls++; },
};


  R.W = 0; R.H = 0; R.dpr = 1;
  R.cam = { x: CFG.WORLD_W / 2, y: CFG.WORLD_H / 2, zoom: 1, shakeX: 0, shakeY: 0 };
  R.time = 0;
  R.terrain = null;
  R.ctx = null;
  R.canvas = null;
  R.quality = 1;

  function rnd(seed) { return U.rng(seed); }

  /* ======================================================================
   * Setup
   * ====================================================================*/
  R.init = function (canvas, opts) {
    R.canvas = canvas;
    R.ctx = canvas.getContext('2d', { alpha: false });
    R.opts = opts || {};
    R.resize();
    if (!R.terrain) R.buildTerrain();
    return R;
  };

  R.resize = function () {
    if (!R.canvas) return;
    var dpr = Math.min(2, (window.devicePixelRatio || 1));
    var w = R.canvas.clientWidth || window.innerWidth;
    var h = R.canvas.clientHeight || window.innerHeight;
    R.W = w; R.H = h; R.dpr = dpr;
    R.canvas.width = Math.round(w * dpr);
    R.canvas.height = Math.round(h * dpr);
    R.mobile = !!(R.opts && R.opts.mobile);
    var z = R.mobile
      ? U.clamp(Math.min(w / 440, h / 830), 0.8, 1.35)
      : U.clamp(Math.min(w / 1040, h / 650), 0.72, 1.5);
    R.cam.zoom = z;
    R.quality = w * h > 1200000 ? 0.85 : 1;
  };

  R.setMobile = function (m) { R.mobile = !!m; R.resize(); };

  /* ======================================================================
   * Terrain bake
   * ====================================================================*/
  R.buildTerrain = function () {
    var W = CFG.WORLD_W, H = CFG.WORLD_H;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d');
    var r = rnd(90210);
    var TAU = U.TAU;

    /* ---------------- base ground ---------------- */
    var grd = c.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#081620');
    grd.addColorStop(0.46, '#0a1d1e');
    grd.addColorStop(1, '#08141a');
    c.fillStyle = grd;
    c.fillRect(0, 0, W, H);

    /* ---------------- wide moss / soil patches ---------------- */
    var patchCols = [
      'rgba(34,74,48,0.55)', 'rgba(26,58,40,0.55)', 'rgba(44,88,58,0.30)',
      'rgba(20,46,36,0.55)', 'rgba(60,52,34,0.18)'
    ];
    for (var p = 0; p < 120; p++) {
      var px = r() * W, py = r() * H;
      var pr = 46 + r() * 170;
      var g = c.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, patchCols[Math.floor(r() * patchCols.length)]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
    }

    /* ---------------- framing forest canopy ---------------- */
    function canopy(cx, cy, rad, count, tone) {
      for (var i = 0; i < count; i++) {
        var a = r() * TAU, d = Math.pow(r(), 0.55) * rad;
        var x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.86;
        var rr = 30 + r() * 62;
        c.globalAlpha = 0.55 + r() * 0.3;
        c.fillStyle = tone;
        c.beginPath();
        c.ellipse(x, y, rr, rr * 0.78, r() * 3, 0, TAU);
        c.fill();
        c.globalAlpha = 0.10 + r() * 0.1;
        c.fillStyle = '#7fe6b0';
        c.beginPath();
        c.ellipse(x - rr * 0.25, y - rr * 0.3, rr * 0.5, rr * 0.34, r() * 3, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    canopy(W * 0.09, H * 0.12, W * 0.13, 36, '#0d2a20');
    canopy(W * 0.91, H * 0.12, W * 0.13, 36, '#0d2a20');
    canopy(W * 0.09, H * 0.89, W * 0.14, 38, '#0c271e');
    canopy(W * 0.91, H * 0.89, W * 0.14, 38, '#0c271e');
    canopy(W * 0.04, H * 0.44, W * 0.13, 30, '#0b2119');
    canopy(W * 0.96, H * 0.44, W * 0.13, 30, '#0b2119');
    canopy(W * 0.04, H * 0.70, W * 0.11, 24, '#0b2119');
    canopy(W * 0.96, H * 0.70, W * 0.11, 24, '#0b2119');
    canopy(W * 0.5, H * 0.03, W * 0.21, 34, '#0c231c');
    canopy(W * 0.5, H * 0.97, W * 0.21, 34, '#0c231c');

    /* ---------------- ground speckle + pebbles ---------------- */
    for (var i2 = 0; i2 < 4200; i2++) {
      var x2 = r() * W, y2 = r() * H;
      if (y2 > CFG.river.y0 && y2 < CFG.river.y1) continue;
      c.globalAlpha = 0.04 + r() * 0.09;
      c.fillStyle = r() > 0.55 ? '#86e8c4' : '#08170f';
      c.fillRect(x2, y2, 1 + r() * 3, 1 + r() * 3);
    }
    c.globalAlpha = 1;
    for (var i3 = 0; i3 < 200; i3++) {
      var x3 = r() * W, y3 = r() * H;
      if (y3 > CFG.river.y0 - 10 && y3 < CFG.river.y1 + 10) continue;
      var sr = 2 + r() * 7;
      c.fillStyle = 'rgba(120,140,150,' + (0.10 + r() * 0.16) + ')';
      c.beginPath();
      c.ellipse(x3, y3, sr, sr * 0.7, r() * 3, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(190,220,230,0.10)';
      c.beginPath();
      c.ellipse(x3 - sr * 0.2, y3 - sr * 0.25, sr * 0.55, sr * 0.35, r() * 3, 0, TAU);
      c.fill();
    }

    /* ---------------- river ---------------- */
    var ry0 = CFG.river.y0, ry1 = CFG.river.y1;
    var bed = c.createLinearGradient(0, ry0, 0, ry1);
    bed.addColorStop(0, 'rgba(6,26,36,0)');
    bed.addColorStop(0.10, 'rgba(10,40,56,0.95)');
    bed.addColorStop(0.30, '#0d3b54');
    bed.addColorStop(0.55, '#124a66');
    bed.addColorStop(0.78, '#0d3a52');
    bed.addColorStop(1, 'rgba(8,30,44,0)');
    c.fillStyle = bed;
    c.fillRect(0, ry0, W, ry1 - ry0);

    /* bank stones */
    for (var b = 0; b < 90; b++) {
      var bx = r() * W;
      var by = (b % 2 ? ry0 + 2 : ry1 - 2) + (r() - 0.5) * 12;
      var br = 4 + r() * 13;
      c.fillStyle = 'rgba(18,34,40,0.9)';
      c.beginPath(); c.ellipse(bx, by, br, br * 0.55, r() * 3, 0, TAU); c.fill();
      c.fillStyle = 'rgba(90,130,140,0.22)';
      c.beginPath(); c.ellipse(bx - br * 0.2, by - br * 0.2, br * 0.55, br * 0.28, r() * 3, 0, TAU); c.fill();
    }
    /* bank edge line */
    [ry0, ry1].forEach(function (by2, k) {
      c.strokeStyle = 'rgba(110,235,225,0.16)';
      c.lineWidth = 2;
      c.beginPath();
      for (var xx = -20; xx <= W + 20; xx += 14) {
        var yy = by2 + Math.sin(xx * 0.011 + k * 2) * 8;
        if (xx === -20) c.moveTo(xx, yy); else c.lineTo(xx, yy);
      }
      c.stroke();
    });
    /* submerged rock silhouettes */
    for (var rb = 0; rb < 26; rb++) {
      var rx = r() * W, ryy = ry0 + 24 + r() * (ry1 - ry0 - 48);
      c.globalAlpha = 0.35;
      c.fillStyle = '#08222e';
      c.beginPath();
      c.ellipse(rx, ryy, 10 + r() * 26, 5 + r() * 10, r() * 3, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
    /* still-water caustics */
    c.globalAlpha = 0.10;
    for (var ca = 0; ca < 40; ca++) {
      c.fillStyle = ca % 2 ? '#8ff2ff' : '#3aa6c8';
      var cax = r() * W, cay = ry0 + 20 + r() * (ry1 - ry0 - 40);
      c.beginPath();
      c.ellipse(cax, cay, 14 + r() * 40, 3 + r() * 5, 0, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;

    /* ---------------- lanes ---------------- */
    function laneStroke(c2, path, width, color, cap) {
      c2.beginPath();
      var sm = path.samples;
      c2.moveTo(sm[0].x, sm[0].y);
      for (var i = 1; i < sm.length; i++) c2.lineTo(sm[i].x, sm[i].y);
      c2.lineCap = cap || 'round';
      c2.lineJoin = 'round';
      c2.strokeStyle = color;
      c2.lineWidth = width;
      c2.stroke();
    }

    [0, 1].forEach(function (li) {
      var path = CFG.LANES[li];
      /* dirt shoulder */
      laneStroke(c, path, 134, 'rgba(30,26,18,0.5)');
      laneStroke(c, path, 116, 'rgba(46,38,26,0.62)');
      /* curb */
      laneStroke(c, path, 102, '#1a2029');
      laneStroke(c, path, 95, '#39424f');
      /* stone bed */
      laneStroke(c, path, 86, '#2f3846');
      /* cobblestones */
      for (var t = 0.008; t < 1; t += 0.0125) {
        var pt = path.at(t);
        var across = (r() - 0.5) * 66;
        var nx = Math.cos(pt.ang + Math.PI / 2), ny = Math.sin(pt.ang + Math.PI / 2);
        for (var row = -2; row <= 2; row++) {
          var off = across + row * 13;
          var sx = pt.x + nx * off + (r() - 0.5) * 6;
          var sy = pt.y + ny * off + (r() - 0.5) * 6;
          var sw = 7 + r() * 7, sh = 4 + r() * 4;
          var lum = 0.5 + r() * 0.5;
          c.globalAlpha = 0.55;
          c.fillStyle = 'rgba(' + Math.round(58 + lum * 26) + ',' + Math.round(66 + lum * 26) + ',' + Math.round(82 + lum * 28) + ',0.9)';
          c.beginPath();
          c.ellipse(sx, sy, sw, sh, pt.ang + (r() - 0.5) * 0.5, 0, TAU);
          c.fill();
          c.globalAlpha = 0.22;
          c.fillStyle = '#a9c4d6';
          c.beginPath();
          c.ellipse(sx - 1.5, sy - 1.5, sw * 0.55, sh * 0.45, pt.ang, 0, TAU);
          c.fill();
        }
      }
      c.globalAlpha = 1;
      /* worn groove */
      laneStroke(c, path, 7, 'rgba(8,14,20,0.45)');
      /* rune spine */
      laneStroke(c, path, 16, 'rgba(70,224,255,0.10)');
      laneStroke(c, path, 3.4, 'rgba(120,240,255,0.42)');
      laneStroke(c, path, 1.3, 'rgba(220,255,255,0.75)');
      /* rune nodes */
      for (var t2 = 0.04; t2 < 1; t2 += 0.075) {
        var q = path.at(t2);
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.ang);
        c.strokeStyle = 'rgba(150,248,255,0.55)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-7, -13); c.lineTo(5, 0); c.lineTo(-7, 13);
        c.stroke();
        c.globalAlpha = 0.5;
        c.fillStyle = '#bff8ff';
        c.beginPath(); c.arc(7, 0, 1.8, 0, TAU); c.fill();
        c.globalAlpha = 1;
        c.restore();
      }
    });

    /* ---------------- base platforms ---------------- */
    function baseRing(cx, cy, rx, ry, color) {
      var pg = c.createRadialGradient(cx, cy, 10, cx, cy, rx * 1.9);
      pg.addColorStop(0, color.replace('ALPHA', '0.34'));
      pg.addColorStop(0.55, color.replace('ALPHA', '0.10'));
      pg.addColorStop(1, color.replace('ALPHA', '0'));
      c.fillStyle = pg;
      c.beginPath(); c.arc(cx, cy, rx * 1.9, 0, TAU); c.fill();
      /* stone dais */
      c.fillStyle = '#141b23';
      c.beginPath(); c.ellipse(cx, cy + 10, rx, ry, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(140,170,190,0.18)';
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(cx, cy + 10, rx, ry, 0, 0, TAU); c.stroke();
      c.strokeStyle = color.replace('ALPHA', '0.45');
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(cx, cy + 10, rx * 0.72, ry * 0.72, 0, 0, TAU); c.stroke();
      for (var ring = 0; ring < 3; ring++) {
        c.strokeStyle = color.replace('ALPHA', String(0.30 - ring * 0.08));
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(cx, cy + 6, 104 + ring * 24, 74 + ring * 18, 0, 0, TAU);
        c.stroke();
      }
      for (var k = 0; k < 14; k++) {
        var a = k / 14 * TAU;
        c.fillStyle = color.replace('ALPHA', '0.7');
        c.beginPath();
        c.arc(cx + Math.cos(a) * rx * 0.72, cy + 10 + Math.sin(a) * ry * 0.72, 2.2, 0, TAU);
        c.fill();
      }
    }
    baseRing(CFG.portal.x, CFG.portal.y + 6, 112, 78, 'rgba(190,110,255,ALPHA)');
    baseRing(CFG.nexus.x, CFG.nexus.y - 4, 118, 84, 'rgba(87,232,255,ALPHA)');

    /* ---------------- turret pads ---------------- */
    CFG.turretPads.forEach(function (pd) {
      var p = CFG.LANES[pd.lane].at(pd.t);
      c.save();
      c.translate(p.x, p.y);
      var pg2 = c.createRadialGradient(0, 0, 4, 0, 0, 76);
      pg2.addColorStop(0, 'rgba(87,232,255,0.16)');
      pg2.addColorStop(1, 'rgba(87,232,255,0)');
      c.fillStyle = pg2;
      c.beginPath(); c.arc(0, 0, 76, 0, TAU); c.fill();
      /* stone disc */
      c.fillStyle = '#121a22';
      c.beginPath(); c.ellipse(0, 6, 48, 38, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(150,190,205,0.22)';
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(0, 6, 48, 38, 0, 0, TAU); c.stroke();
      c.fillStyle = '#0b1218';
      c.beginPath(); c.ellipse(0, 4, 38, 30, 0, 0, TAU); c.fill();
      /* rune ring */
      c.strokeStyle = 'rgba(90,230,255,0.55)';
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(0, 4, 30, 24, 0, 0, TAU); c.stroke();
      for (var k2 = 0; k2 < 4; k2++) {
        var a2 = k2 / 4 * TAU + Math.PI / 4;
        c.fillStyle = 'rgba(160,245,255,0.75)';
        c.beginPath();
        c.arc(Math.cos(a2) * 34, 4 + Math.sin(a2) * 27, 2.3, 0, TAU);
        c.fill();
      }
      c.restore();
    });

    /* ---------------- enemy tower bases ---------------- */
    CFG.enemyTowers.forEach(function (tw) {
      var p = CFG.LANES[tw.lane].at(tw.t);
      var pg3 = c.createRadialGradient(p.x, p.y, 6, p.x, p.y, 92);
      pg3.addColorStop(0, 'rgba(255,95,138,0.20)');
      pg3.addColorStop(1, 'rgba(255,95,138,0)');
      c.fillStyle = pg3;
      c.beginPath(); c.arc(p.x, p.y, 92, 0, TAU); c.fill();
      c.save();
      c.translate(p.x, p.y);
      c.fillStyle = '#170f16';
      c.beginPath(); c.ellipse(0, 8, 54, 40, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,95,138,0.34)';
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(0, 8, 54, 40, 0, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,150,180,0.18)';
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(0, 8, 40, 29, 0, 0, TAU); c.stroke();
      c.restore();
    });

    /* ---------------- jungle boss pit ---------------- */
    c.save();
    c.translate(CFG.bossPit.x, CFG.bossPit.y);
    var bp = c.createRadialGradient(0, 0, 8, 0, 0, CFG.bossPit.r + 52);
    bp.addColorStop(0, 'rgba(58,22,10,0.95)');
    bp.addColorStop(0.55, 'rgba(36,16,10,0.7)');
    bp.addColorStop(1, 'rgba(16,8,6,0)');
    c.fillStyle = bp;
    c.beginPath(); c.arc(0, 0, CFG.bossPit.r + 52, 0, TAU); c.fill();
    /* cracked ring */
    c.strokeStyle = 'rgba(255,140,70,0.30)';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, CFG.bossPit.r, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,190,120,0.12)';
    c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, CFG.bossPit.r - 16, 0, TAU); c.stroke();
    for (var cr = 0; cr < 16; cr++) {
      var a0 = r() * TAU, len = 26 + r() * 96;
      c.strokeStyle = 'rgba(255,120,50,' + (0.12 + r() * 0.22) + ')';
      c.lineWidth = 1 + r() * 2.2;
      c.beginPath();
      var px0 = Math.cos(a0) * 20, py0 = Math.sin(a0) * 20;
      c.moveTo(px0, py0);
      var seg = 3;
      for (var sg = 1; sg <= seg; sg++) {
        var f = sg / seg;
        c.lineTo(Math.cos(a0 + (r() - 0.5) * 0.3) * len * f, Math.sin(a0 + (r() - 0.5) * 0.3) * len * f);
      }
      c.stroke();
    }
    c.restore();

    /* ---------------- props: rocks, ferns, crystals, braziers ---------------- */
    function freeSpot(x, y, margin) {
      for (var li2 = 0; li2 < 2; li2++) {
        if (CFG.LANES[li2].nearestT(x, y, 0.02).d < (margin || 92)) return false;
      }
      if (State.inRiver(x, y)) return false;
      if (U.dist(x, y, CFG.portal.x, CFG.portal.y) < 190) return false;
      if (U.dist(x, y, CFG.nexus.x, CFG.nexus.y) < 200) return false;
      if (U.dist(x, y, CFG.bossPit.x, CFG.bossPit.y) < CFG.bossPit.r + 50) return false;
      for (var b2 = 0; b2 < CFG.bushes.length; b2++) {
        if (U.dist(x, y, CFG.bushes[b2].x, CFG.bushes[b2].y) < 90) return false;
      }
      return true;
    }

    for (var pr2 = 0; pr2 < 70; pr2++) {
      var x4 = r() * W, y4 = r() * H;
      if (!freeSpot(x4, y4, 96)) continue;
      if (r() < 0.45) {
        /* rock */
        var s4 = 7 + r() * 16;
        c.fillStyle = 'rgba(20,28,32,0.9)';
        c.beginPath();
        c.moveTo(x4 - s4, y4 + s4 * 0.4);
        c.lineTo(x4 - s4 * 0.6, y4 - s4 * 0.7);
        c.lineTo(x4 + s4 * 0.3, y4 - s4);
        c.lineTo(x4 + s4, y4 + s4 * 0.2);
        c.lineTo(x4 + s4 * 0.2, y4 + s4 * 0.6);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(120,150,160,0.16)';
        c.beginPath();
        c.moveTo(x4 - s4 * 0.55, y4 - s4 * 0.6);
        c.lineTo(x4 + s4 * 0.25, y4 - s4 * 0.9);
        c.lineTo(x4 + s4 * 0.4, y4 - s4 * 0.2);
        c.closePath(); c.fill();
      } else if (r() < 0.55) {
        /* fern / shrub */
        for (var fk = 0; fk < 7; fk++) {
          var fa = -Math.PI / 2 + (fk - 3) * 0.3;
          var fl = 12 + r() * 16;
          c.strokeStyle = 'rgba(38,86,60,0.9)';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(x4, y4 + 4);
          c.quadraticCurveTo(x4 + Math.cos(fa) * fl * 0.5, y4 + Math.sin(fa) * fl * 0.5 - 4,
            x4 + Math.cos(fa) * fl, y4 + Math.sin(fa) * fl);
          c.stroke();
        }
      } else {
        /* crystal cluster */
        var cc = r() > 0.5 ? '87,232,255' : '176,140,255';
        c.fillStyle = 'rgba(' + cc + ',0.16)';
        c.beginPath(); c.arc(x4, y4, 22, 0, TAU); c.fill();
        for (var ck = 0; ck < 3; ck++) {
          var ch = 10 + r() * 18;
          var cw = 3 + r() * 4;
          c.fillStyle = 'rgba(' + cc + ',0.55)';
          c.beginPath();
          c.moveTo(x4 + ck * 6 - 5, y4 + 4);
          c.lineTo(x4 + ck * 6 - 5 + cw, y4 + 4 - ch);
          c.lineTo(x4 + ck * 6 - 5 + cw * 2.2, y4 + 4);
          c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.35)';
          c.beginPath();
          c.moveTo(x4 + ck * 6 - 5 + cw * 0.9, y4 - ch + 3);
          c.lineTo(x4 + ck * 6 - 5 + cw * 1.3, y4 - ch * 0.4);
          c.lineTo(x4 + ck * 6 - 5 + cw * 0.7, y4 - ch * 0.4);
          c.closePath(); c.fill();
        }
      }
    }

    /* ruined arches & glowing mushrooms deep in the jungle */
    [[250, 470], [1150, 470], [270, 830], [1130, 830], [700, 250], [700, 1060]].forEach(function (rp, ri) {
      var rx0 = rp[0], ry0 = rp[1];
      if (!freeSpot(rx0, ry0, 70)) return;
      c.save();
      c.translate(rx0, ry0);
      c.globalAlpha = 0.9;
      c.fillStyle = '#1b242c';
      c.beginPath();
      c.moveTo(-26, 8); c.lineTo(-22, -30); c.lineTo(-14, -30); c.lineTo(-16, 8);
      c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(26, 8); c.lineTo(22, -34); c.lineTo(14, -34); c.lineTo(16, 8);
      c.closePath(); c.fill();
      c.fillStyle = '#26313b';
      c.fillRect(-24, -38, 48, 8);
      c.strokeStyle = 'rgba(120,240,255,0.25)';
      c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-20, -25); c.lineTo(-20, 4); c.stroke();
      c.beginPath(); c.moveTo(20, -28); c.lineTo(20, 4); c.stroke();
      c.globalAlpha = 0.30 + Math.sin(ri) * 0.1;
      c.fillStyle = 'rgba(87,232,255,0.2)';
      c.beginPath(); c.ellipse(0, 2, 34, 12, 0, 0, U.TAU); c.fill();
      c.globalAlpha = 1;
      c.restore();
    });
    for (var mg = 0; mg < 26; mg++) {
      var mx0 = r() * W, my0 = r() * H;
      if (!freeSpot(mx0, my0, 80)) continue;
      c.globalAlpha = 0.55;
      c.fillStyle = mg % 3 === 0 ? '#7fd9ff' : '#a98cff';
      c.beginPath(); c.ellipse(mx0, my0, 4.5, 3, 0, 0, U.TAU); c.fill();
      c.globalAlpha = 0.18;
      c.beginPath(); c.arc(mx0, my0, 13, 0, U.TAU); c.fill();
      c.globalAlpha = 1;
    }

    /* braziers beside every enemy tower */
    CFG.enemyTowers.forEach(function (tw) {
      var p = CFG.LANES[tw.lane].at(tw.t);
      var nx = Math.cos(p.ang + Math.PI / 2), ny = Math.sin(p.ang + Math.PI / 2);
      [-1, 1].forEach(function (sgn) {
        var bx2 = p.x + nx * 62 * sgn, by2 = p.y + ny * 62 * sgn;
        var bg2 = c.createRadialGradient(bx2, by2, 0, bx2, by2, 54);
        bg2.addColorStop(0, 'rgba(255,150,70,0.30)');
        bg2.addColorStop(1, 'rgba(255,120,40,0)');
        c.fillStyle = bg2;
        c.beginPath(); c.arc(bx2, by2, 54, 0, TAU); c.fill();
        c.fillStyle = '#1a1512';
        c.beginPath(); c.ellipse(bx2, by2 + 3, 9, 6, 0, 0, TAU); c.fill();
        c.fillStyle = '#ffb454';
        c.beginPath();
        c.moveTo(bx2, by2 - 12); c.quadraticCurveTo(bx2 + 6, by2 - 3, bx2, by2 + 2);
        c.quadraticCurveTo(bx2 - 6, by2 - 3, bx2, by2 - 12);
        c.fill();
      });
    });

    /* ---------------- world border ---------------- */
    var edge = c.createLinearGradient(0, 0, 0, 60);
    edge.addColorStop(0, 'rgba(2,6,9,0.9)');
    edge.addColorStop(1, 'rgba(2,6,9,0)');
    c.fillStyle = edge;
    c.fillRect(0, 0, W, 60);
    c.save(); c.translate(0, H); c.scale(1, -1);
    c.fillStyle = edge; c.fillRect(0, 0, W, 60);
    c.restore();

    /* ---------------- vignette ---------------- */
    var vg = c.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.98);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);

    R.terrain = cv;
    return cv;
  };

  function hexPath(c, x, y, r, n, rot) {
    rot = rot || 0;
    c.beginPath();
    for (var i = 0; i < n; i++) {
      var a = rot + i / n * U.TAU;
      var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }
  R.hexPath = hexPath;

  /* ======================================================================
   * Camera
   * ====================================================================*/
  R.updateCamera = function (run, dt, opts) {
    opts = opts || {};
    var target;
    if (opts.freeTarget) target = opts.freeTarget;
    else if (run && run.champ && !run.champ.dead) target = { x: run.champ.x + run.champ.facing.x * 40, y: run.champ.y + run.champ.facing.y * 40 };
    else if (run && run.champ) target = { x: CFG.nexus.x, y: CFG.nexus.y - 120 };
    else target = { x: CFG.WORLD_W / 2, y: CFG.WORLD_H / 2 };

    var halfW = R.W / (2 * R.cam.zoom), halfH = R.H / (2 * R.cam.zoom);
    var tx = U.clamp(target.x, halfW, CFG.WORLD_W - halfW);
    var ty = U.clamp(target.y, halfH, CFG.WORLD_H - halfH);
    if (halfW * 2 > CFG.WORLD_W) tx = CFG.WORLD_W / 2;
    if (halfH * 2 > CFG.WORLD_H) ty = CFG.WORLD_H / 2;
    var k = 1 - Math.pow(0.0015, dt);
    R.cam.x = U.lerp(R.cam.x, tx, k);
    R.cam.y = U.lerp(R.cam.y, ty, k);

    if (run && run.shake > 0) {
      var s = Math.min(18, run.shake);
      R.cam.shakeX = (nextRand() - 0.5) * s;
      R.cam.shakeY = (nextRand() - 0.5) * s;
    } else {
      R.cam.shakeX *= 0.82; R.cam.shakeY *= 0.82;
    }
  };

  R.screenToWorld = function (sx, sy) {
    var z = R.cam.zoom;
    return {
      x: (sx - R.W / 2) / z + R.cam.x,
      y: (sy - R.H / 2) / z + R.cam.y
    };
  };

  R.worldToScreen = function (wx, wy) {
    var z = R.cam.zoom;
    return { x: (wx - R.cam.x) * z + R.W / 2, y: (wy - R.cam.y) * z + R.H / 2 };
  };

  /* ======================================================================
   * Small primitives
   * ====================================================================*/
  function shadow(c, x, y, rx, ry, a) {
    c.globalAlpha = a === undefined ? 0.4 : a;
    var g2 = c.createRadialGradient(x, y, 0, x, y, rx);
    g2.addColorStop(0, 'rgba(0,0,0,0.75)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g2;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, U.TAU);
    c.fill();
    c.globalAlpha = 1;
  }

  function glow(c, x, y, r, color, alpha) {
    var g2 = c.createRadialGradient(x, y, 0, x, y, r);
    g2.addColorStop(0, color);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = alpha === undefined ? 0.6 : alpha;
    c.fillStyle = g2;
    c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
    c.globalAlpha = 1;
  }

  function bar(c, x, y, w, h, frac, color, opts) {
    opts = opts || {};
    c.fillStyle = 'rgba(4,8,12,0.82)';
    c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    c.fillStyle = opts.back || 'rgba(255,255,255,0.10)';
    c.fillRect(x - w / 2, y, w, h);
    c.fillStyle = color;
    c.fillRect(x - w / 2, y, Math.max(0, Math.min(1, frac)) * w, h);
    if (opts.shine !== false) {
      c.globalAlpha = 0.35;
      c.fillStyle = '#fff';
      c.fillRect(x - w / 2, y, Math.max(0, Math.min(1, frac)) * w, Math.max(1, h * 0.35));
      c.globalAlpha = 1;
    }
  }

  function shadowText(c, str, x, y, size, color, align) {
    c.font = '700 ' + size + 'px Jua, "Black Han Sans", sans-serif';
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    c.lineWidth = Math.max(2, size * 0.22);
    c.strokeStyle = 'rgba(3,8,12,0.85)';
    c.strokeText(str, x, y);
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
  R.shadowText = shadowText;

  /* ======================================================================
   * Sprites
   * ====================================================================*/
  function drawChampion(c, e, t) {
    var def = champById(e.champId);
    var moving = e.moving ? 1 : 0;
    var bob = Math.sin(e.animT) * (moving ? 2.4 : 1.1);
    var flip = (e.facing.x || 0) < 0 ? -1 : 1;
    c.save();
    c.translate(e.x, e.y);
    shadow(c, 0, 4, 34, 14, 0.55);

    /* class ring under the hero */
    c.globalAlpha = 0.30 + Math.sin(t * 2.2 + e.id) * 0.07;
    c.strokeStyle = def.accent;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 3, 27, 10.5, 0, 0, U.TAU);
    c.stroke();
    c.globalAlpha = 0.10;
    c.fillStyle = def.accent;
    c.beginPath();
    c.ellipse(0, 3, 27, 10.5, 0, 0, U.TAU);
    c.fill();
    c.globalAlpha = 1;

    /* stealth shimmer ring */
    if (e.stealth) {
      c.globalAlpha = 0.5;
      c.strokeStyle = '#7fffd4';
      c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(0, 3, 26, 11, 0, 0, U.TAU); c.stroke();
      c.globalAlpha = 1;
    }

    c.translate(0, bob);
    c.scale(flip * 1.24, 1.24);

    if (e.champId === 'ranger') drawRangerBody(c, e, t);
    else drawBruiserBody(c, e, t);

    c.restore();

    /* health bar + level pip */
    var w = 60;
    bar(c, e.x, e.y - 80, w, 5.5, e.hp / e.maxHp, e.hp / e.maxHp > 0.35 ? '#5ef0a0' : '#ff6b6b');
    if (e.shield > 0) {
      c.fillStyle = 'rgba(180,230,255,0.9)';
      c.fillRect(e.x - w / 2, e.y - 85.5, Math.min(1, e.shield / e.maxHp) * w, 3);
    }
    c.fillStyle = '#0b1420';
    c.beginPath(); c.arc(e.x - w / 2 - 10, e.y - 77, 9, 0, U.TAU); c.fill();
    c.strokeStyle = '#54e8ff'; c.lineWidth = 1.8; c.stroke();
    shadowText(c, String(e.level), e.x - w / 2 - 10, e.y - 76.5, 11, '#d7f7ff');
  }

  function drawRangerBody(c, e, _t) {
    var TAU = U.TAU;
    var stride = e.moving ? Math.sin(e.animT) * 4.5 : 0;
    var recoil = e.atkAnim > 0 ? e.atkAnim / 0.24 : 0;
    var OUT = 'rgba(3,9,13,0.9)';
    function shape(fill, lw) {
      c.fillStyle = fill; c.fill();
      c.strokeStyle = OUT; c.lineWidth = lw || 1.5; c.stroke();
    }

    /* ---------- cloak (behind everything) ---------- */
    c.beginPath();
    c.moveTo(-10, -44);
    c.quadraticCurveTo(-18, -16, -15 - stride * 0.4, 14);
    c.lineTo(-6, 17);
    c.lineTo(-1, 10);
    c.lineTo(5, 17);
    c.lineTo(14, 11);
    c.quadraticCurveTo(17, -16, 10, -44);
    c.closePath();
    var cg = c.createLinearGradient(-16, -44, 14, 17);
    cg.addColorStop(0, '#256b86');
    cg.addColorStop(0.42, '#134457');
    cg.addColorStop(1, '#071c27');
    shape(cg, 1.8);
    c.beginPath();
    c.moveTo(-4, -40);
    c.quadraticCurveTo(-9, -8, -5, 12);
    c.lineTo(4, 12);
    c.quadraticCurveTo(8, -10, 5, -40);
    c.closePath();
    c.fillStyle = 'rgba(4,16,24,0.5)';
    c.fill();

    /* ---------- legs ---------- */
    c.strokeStyle = OUT; c.lineWidth = 7.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -14); c.lineTo(-6 - stride * 0.8, 12); c.stroke();
    c.beginPath(); c.moveTo(4, -14); c.lineTo(6 + stride * 0.8, 12); c.stroke();
    c.strokeStyle = '#2d5a6e'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-4, -14); c.lineTo(-6 - stride * 0.8, 12); c.stroke();
    c.beginPath(); c.moveTo(4, -14); c.lineTo(6 + stride * 0.8, 12); c.stroke();
    /* thigh guards */
    c.fillStyle = '#1b3a49';
    c.beginPath(); c.ellipse(-5, -6, 5, 7, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(5, -6, 5, 7, 0, 0, TAU); c.fill();
    /* boots */
    c.fillStyle = '#4a3521';
    c.beginPath(); c.ellipse(-7 - stride * 0.8, 14, 5.4, 3.6, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(7 + stride * 0.8, 14, 5.4, 3.6, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.3;
    c.beginPath(); c.ellipse(-7 - stride * 0.8, 14, 5.4, 3.6, 0, 0, TAU); c.stroke();
    c.beginPath(); c.ellipse(7 + stride * 0.8, 14, 5.4, 3.6, 0, 0, TAU); c.stroke();

    /* ---------- quiver ---------- */
    c.save();
    c.translate(-9, -40);
    c.rotate(-0.5);
    c.fillStyle = '#4a3320';
    c.beginPath(); c.rect(-4.5, -4, 9, 22); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.stroke();
    c.strokeStyle = '#9fe8ff'; c.lineWidth = 1.8;
    for (var q = 0; q < 3; q++) {
      c.beginPath(); c.moveTo(-3 + q * 3, -4); c.lineTo(-2 + q * 3, -15); c.stroke();
    }
    c.restore();

    /* ---------- torso ---------- */
    c.beginPath();
    c.moveTo(-9, -45);
    c.lineTo(9, -45);
    c.lineTo(7.5, -14);
    c.lineTo(-7.5, -14);
    c.closePath();
    var tg = c.createLinearGradient(-9, -45, 9, -14);
    tg.addColorStop(0, '#4f9db8');
    tg.addColorStop(0.4, '#2a6a80');
    tg.addColorStop(1, '#123240');
    shape(tg, 1.6);
    /* sternum line + belt */
    c.strokeStyle = 'rgba(160,245,255,0.4)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, -43); c.lineTo(0, -22); c.stroke();
    c.fillStyle = '#6b4a2a'; c.fillRect(-8, -19, 16, 4.5);
    c.fillStyle = '#ffcf6b';
    c.beginPath(); c.arc(0, -16.8, 2.2, 0, TAU); c.fill();
    /* chest crystal */
    c.fillStyle = '#8ff6ff';
    c.beginPath(); c.moveTo(0, -40); c.lineTo(3.2, -34); c.lineTo(0, -28); c.lineTo(-3.2, -34); c.closePath(); c.fill();
    glow(c, 0, -34, 13, 'rgba(120,240,255,0.85)', 0.5);

    /* ---------- shoulder ---------- */
    c.beginPath();
    c.moveTo(-9, -46);
    c.quadraticCurveTo(-17, -43, -12, -37);
    c.quadraticCurveTo(-7, -39, -7, -45);
    c.closePath();
    var pg = c.createLinearGradient(-17, -46, -6, -37);
    pg.addColorStop(0, '#6cc0da');
    pg.addColorStop(1, '#1d4557');
    shape(pg, 1.4);
    c.strokeStyle = 'rgba(190,250,255,0.7)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-15, -44); c.quadraticCurveTo(-12, -41, -9, -40); c.stroke();

    /* ---------- bow arm ---------- */
    c.strokeStyle = OUT; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(6, -38); c.lineTo(12, -32); c.stroke();
    c.strokeStyle = '#3a7d94'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(6, -38); c.lineTo(12, -32); c.stroke();

    /* ---------- head ---------- */
    c.beginPath();
    c.moveTo(-8, -47);
    c.quadraticCurveTo(-10, -60, 0, -63);
    c.quadraticCurveTo(10, -60, 8, -47);
    c.quadraticCurveTo(0, -43, -8, -47);
    c.closePath();
    var hg = c.createLinearGradient(-9, -63, 8, -45);
    hg.addColorStop(0, '#2a6c85');
    hg.addColorStop(1, '#0b2632');
    shape(hg, 1.6);
    /* face */
    c.beginPath();
    c.ellipse(1.5, -53, 4.8, 5.6, 0, 0, TAU);
    var fg = c.createLinearGradient(-3, -58, 6, -47);
    fg.addColorStop(0, '#f2d8b6');
    fg.addColorStop(1, '#a87f5c');
    shape(fg, 1);
    c.fillStyle = '#a8fbff';
    c.fillRect(-1.4, -54.4, 2.6, 1.9);
    c.fillRect(2.6, -54.4, 2.6, 1.9);
    glow(c, 1.5, -53.4, 9, 'rgba(140,246,255,0.9)', 0.45);
    /* hood rim */
    c.strokeStyle = 'rgba(150,244,255,0.6)'; c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(-8, -47); c.quadraticCurveTo(-10, -60, 0, -63); c.quadraticCurveTo(10, -60, 8, -47);
    c.stroke();

    /* ---------- recurve bow ---------- */
    var pull = recoil * 6;
    c.save();
    c.translate(13, -31);
    /* limbs */
    c.strokeStyle = '#7a5228';
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(2, -16);
    c.quadraticCurveTo(9, -8, 6, 0);
    c.quadraticCurveTo(9, 8, 2, 16);
    c.stroke();
    c.strokeStyle = 'rgba(255,205,140,0.65)';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(2, -16); c.quadraticCurveTo(8, -8, 5, 0); c.quadraticCurveTo(8, 8, 2, 16);
    c.stroke();
    /* string */
    c.strokeStyle = 'rgba(226,246,255,0.85)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(2, -16);
    c.quadraticCurveTo(-3 - pull, 0, 2, 16);
    c.stroke();
    /* nocked arrow */
    if (recoil > 0.12) {
      c.strokeStyle = '#e6fbff';
      c.lineWidth = 1.7;
      c.beginPath(); c.moveTo(-3 - pull, 0); c.lineTo(24, 0); c.stroke();
      c.fillStyle = '#bff6ff';
      c.beginPath(); c.moveTo(26, 0); c.lineTo(20, -2.6); c.lineTo(20, 2.6); c.closePath(); c.fill();
      glow(c, 20, 0, 11, 'rgba(160,248,255,0.9)', 0.7 * recoil);
    }
    c.restore();

    /* ---------- rim light ---------- */
    c.strokeStyle = 'rgba(160,248,255,0.4)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-9, -45);
    c.quadraticCurveTo(-17, -16, -14, 13);
    c.stroke();
  }

  function drawBruiserBody(c, e, _t) {
    var TAU = U.TAU;
    var stride = e.moving ? Math.sin(e.animT) * 4.5 : 0;
    var swing = e.atkAnim > 0 ? (1 - e.atkAnim / 0.24) : 0;
    var OUT = 'rgba(6,8,10,0.88)';
    function shape(fill, stroke, lw) {
      c.fillStyle = fill; c.fill();
      if (stroke !== false) { c.strokeStyle = stroke || OUT; c.lineWidth = lw || 1.6; c.stroke(); }
    }

    /* ---------- cape ---------- */
    c.beginPath();
    c.moveTo(-16, -40);
    c.quadraticCurveTo(-30, -8, -24 - stride * 0.4, 14);
    c.lineTo(-4, 10);
    c.lineTo(14, 14);
    c.quadraticCurveTo(26, -12, 15, -40);
    c.closePath();
    var cg = c.createLinearGradient(-28, -40, 18, 14);
    cg.addColorStop(0, '#5a1e1a');
    cg.addColorStop(0.6, '#3a1210');
    cg.addColorStop(1, '#1c0806');
    shape(cg, OUT, 1.8);
    c.strokeStyle = 'rgba(255,140,90,0.18)';
    c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-18, -30); c.quadraticCurveTo(-26, -4, -20, 10); c.stroke();

    /* ---------- legs ---------- */
    c.strokeStyle = OUT; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-6, -8); c.lineTo(-8 - stride * 0.6, 12); c.stroke();
    c.beginPath(); c.moveTo(6, -8); c.lineTo(8 + stride * 0.6, 12); c.stroke();
    c.strokeStyle = '#4a3a2c'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(-6, -8); c.lineTo(-8 - stride * 0.6, 12); c.stroke();
    c.beginPath(); c.moveTo(6, -8); c.lineTo(8 + stride * 0.6, 12); c.stroke();
    /* greaves */
    c.fillStyle = '#7a5a36';
    c.beginPath(); c.ellipse(-8 - stride * 0.6, 8, 6, 5, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(8 + stride * 0.6, 8, 6, 5, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.4;
    c.beginPath(); c.ellipse(-8 - stride * 0.6, 8, 6, 5, 0, 0, TAU); c.stroke();
    c.beginPath(); c.ellipse(8 + stride * 0.6, 8, 6, 5, 0, 0, TAU); c.stroke();
    /* boots */
    c.fillStyle = '#241a12';
    c.beginPath(); c.ellipse(-9 - stride * 0.6, 14, 6.5, 3.6, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(9 + stride * 0.6, 14, 6.5, 3.6, 0, 0, TAU); c.fill();

    /* ---------- torso ---------- */
    c.beginPath();
    c.moveTo(-15, -42);
    c.quadraticCurveTo(-18, -24, -11, -10);
    c.lineTo(11, -10);
    c.quadraticCurveTo(18, -24, 15, -42);
    c.closePath();
    var tg = c.createLinearGradient(-16, -42, 16, -10);
    tg.addColorStop(0, '#8a6038');
    tg.addColorStop(0.35, '#5f4026');
    tg.addColorStop(1, '#2c1d12');
    shape(tg, OUT, 1.8);

    /* chest plate highlight + rivets */
    c.beginPath();
    c.moveTo(-10, -40); c.lineTo(0, -42); c.lineTo(10, -40); c.lineTo(8, -16); c.lineTo(-8, -16);
    c.closePath();
    c.fillStyle = 'rgba(255,190,110,0.16)';
    c.fill();
    c.fillStyle = '#ffb454';
    [[-9, -37], [9, -37], [-9, -19], [9, -19]].forEach(function (q) {
      c.beginPath(); c.arc(q[0], q[1], 1.5, 0, TAU); c.fill();
    });
    /* belt */
    c.fillStyle = '#241610';
    c.fillRect(-11, -15, 22, 5);
    c.fillStyle = '#ffcf6b';
    c.beginPath(); c.moveTo(0, -15); c.lineTo(3.4, -12.6); c.lineTo(0, -10); c.lineTo(-3.4, -12.6); c.closePath(); c.fill();

    /* ---------- pauldrons ---------- */
    function pauldron(x, sgn) {
      c.beginPath();
      c.moveTo(x, -44);
      c.quadraticCurveTo(x + sgn * 13, -44, x + sgn * 14, -33);
      c.quadraticCurveTo(x + sgn * 6, -29, x, -33);
      c.closePath();
      var pg = c.createLinearGradient(x, -46, x + sgn * 14, -30);
      pg.addColorStop(0, '#b8834a');
      pg.addColorStop(1, '#4a3018');
      shape(pg, OUT, 1.6);
      /* spike */
      c.beginPath();
      c.moveTo(x + sgn * 4, -43);
      c.lineTo(x + sgn * 16, -52);
      c.lineTo(x + sgn * 12, -40);
      c.closePath();
      c.fillStyle = '#e0c79e'; c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
    }
    pauldron(-12, -1);
    pauldron(12, 1);

    /* ---------- head ---------- */
    c.beginPath();
    c.moveTo(-9, -44);
    c.quadraticCurveTo(-11, -60, 0, -62);
    c.quadraticCurveTo(11, -60, 9, -44);
    c.quadraticCurveTo(0, -40, -9, -44);
    c.closePath();
    var hg = c.createLinearGradient(-10, -62, 9, -44);
    hg.addColorStop(0, '#6d4c2c');
    hg.addColorStop(1, '#2a1c11');
    shape(hg, OUT, 1.8);
    /* visor slit */
    c.fillStyle = '#ffb454';
    c.fillRect(-6.5, -53.5, 13, 2.8);
    glow(c, 0, -52, 16, 'rgba(255,180,84,0.9)', 0.45);
    /* horns */
    c.fillStyle = '#e6d3ae';
    c.beginPath();
    c.moveTo(-8, -57);
    c.quadraticCurveTo(-19, -66, -26, -60);
    c.quadraticCurveTo(-16, -60, -8, -51);
    c.closePath(); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1; c.stroke();
    c.beginPath();
    c.moveTo(8, -57);
    c.quadraticCurveTo(19, -66, 26, -60);
    c.quadraticCurveTo(16, -60, 8, -51);
    c.closePath(); c.fill();
    c.stroke();

    /* ---------- greatsword ---------- */
    c.save();
    c.translate(16, -24);
    c.rotate(-0.75 + swing * 1.75);
    /* grip */
    c.fillStyle = '#2b1d12';
    c.fillRect(-3, -8, 6, 14);
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.strokeRect(-3, -8, 6, 14);
    /* guard */
    c.fillStyle = '#c9a24a';
    c.fillRect(-8, -10, 16, 4);
    /* blade */
    c.beginPath();
    c.moveTo(-5.5, -10);
    c.lineTo(-4.5, -56);
    c.lineTo(0, -64);
    c.lineTo(4.5, -56);
    c.lineTo(5.5, -10);
    c.closePath();
    var bg2 = c.createLinearGradient(-5.5, -64, 5.5, -10);
    bg2.addColorStop(0, '#eef6ff');
    bg2.addColorStop(0.5, '#a9bccd');
    bg2.addColorStop(1, '#5c6d7d');
    shape(bg2, OUT, 1.4);
    /* glowing fuller */
    c.strokeStyle = 'rgba(255,180,90,' + (0.55 + swing * 0.4) + ')';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(-1.4, -14); c.lineTo(-1.4, -56); c.stroke();
    c.strokeStyle = '#ffcf6b';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(1.4, -14); c.lineTo(1.4, -56); c.stroke();
    c.restore();

    /* rim light */
    c.strokeStyle = 'rgba(255,190,120,0.35)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-13, -42);
    c.quadraticCurveTo(-18, -24, -12, -11);
    c.stroke();
  }

  function drawMinion(c, e, _t) {
    var ally = e.team === 'ally';
    var bob = Math.sin(e.animT + e.id * 0.7) * 1.8;
    c.save();
    c.translate(e.x, e.y + bob);
    shadow(c, 0, 2, e.r + 5, (e.r + 5) * 0.42, 0.38);
    var flip = (e.facing.x || 0) < 0 ? -1 : 1;
    c.scale(flip * 1.12, 1.12);

    if (e.kind === 'cannon') {
      /* cannon minion: squat armoured hull with barrel */
      c.fillStyle = ally ? '#20475c' : '#5c2030';
      c.beginPath(); c.ellipse(0, -6, 19, 14, 0, 0, U.TAU); c.fill();
      c.fillStyle = ally ? '#4fd8e8' : '#ff7b9c';
      c.beginPath(); c.arc(-3, -9, 3, 0, U.TAU); c.fill();
      c.fillStyle = '#2b3440';
      c.fillRect(4, -12, 20, 7);
      c.fillStyle = ally ? '#8ff0ff' : '#ffd0dc';
      c.fillRect(22, -12, 4, 7);
      c.fillStyle = '#111a22';
      c.beginPath(); c.arc(-8, 4, 5, 0, U.TAU); c.fill();
      c.beginPath(); c.arc(6, 4, 5, 0, U.TAU); c.fill();
    } else if (e.ranged) {
      c.fillStyle = ally ? '#2a5a6e' : '#6e2a3c';
      c.beginPath(); c.ellipse(0, -10, 11, 12, 0, 0, U.TAU); c.fill();
      c.fillStyle = ally ? '#57e8ff' : '#ff5f8a';
      c.beginPath(); c.arc(0, -20, 7, 0, U.TAU); c.fill();
      c.fillStyle = '#0a1218';
      c.fillRect(-3.5, -21, 2, 2);
      c.fillRect(1.5, -21, 2, 2);
      /* staff */
      c.strokeStyle = ally ? '#9fe8ff' : '#ffb0c6';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(9, 2); c.lineTo(11, -22); c.stroke();
      c.fillStyle = ally ? '#c6f7ff' : '#ffd0dc';
      c.beginPath(); c.arc(11, -24, 3, 0, U.TAU); c.fill();
      glow(c, 11, -24, 10, ally ? 'rgba(90,230,255,0.7)' : 'rgba(255,110,140,0.6)', 0.5);
    } else {
      c.fillStyle = ally ? '#2a5a6e' : '#6e2a3c';
      c.beginPath(); c.ellipse(0, -8, 10, 11, 0, 0, U.TAU); c.fill();
      c.fillStyle = ally ? '#57e8ff' : '#ff5f8a';
      c.beginPath();
      c.moveTo(-6, -18); c.lineTo(0, -24); c.lineTo(6, -18); c.lineTo(0, -14);
      c.closePath(); c.fill();
      c.fillStyle = '#0a1218';
      c.fillRect(-3, -16, 2, 2);
      c.fillRect(1, -16, 2, 2);
      /* weapon */
      var swing = e.atkAnim > 0 ? Math.sin((1 - e.atkAnim / 0.24) * Math.PI) : 0;
      c.save();
      c.translate(9, -10);
      c.rotate(-0.4 + swing * 1.2);
      c.strokeStyle = ally ? '#9fe8ff' : '#ffb0c6';
      c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -13); c.stroke();
      c.restore();
    }
    c.restore();

    /* hp bar */
    if (e.hp < e.maxHp) {
      bar(c, e.x, e.y - e.r - 13, e.r * 2.2, 3, e.hp / e.maxHp, ally ? '#57e8ff' : '#ff6b8a');
    }
    /* slow frost marker */
    if (e.slowT > 0) {
      c.globalAlpha = 0.55;
      c.strokeStyle = '#9fe8ff';
      c.lineWidth = 1.4;
      c.beginPath(); c.ellipse(e.x, e.y + 3, e.r + 3, (e.r + 3) * 0.45, 0, 0, U.TAU); c.stroke();
      c.globalAlpha = 1;
    }
    if (e.stun > 0) {
      shadowText(c, '★', e.x, e.y - e.r - 22, 12, '#ffe08a');
    }
  }

  function drawCaptain(c, e, _t) {
    var bob = Math.sin(e.animT * 0.9) * 2;
    c.save();
    c.translate(e.x, e.y + bob);
    shadow(c, 0, 4, 32, 14, 0.5);
    c.scale((e.facing.x || 0) < 0 ? -1 : 1, 1);
    /* cloak */
    c.fillStyle = '#3b1220';
    c.beginPath();
    c.moveTo(-14, -34); c.quadraticCurveTo(-26, -4, -14, 12); c.lineTo(12, 12);
    c.quadraticCurveTo(24, -4, 12, -34); c.closePath(); c.fill();
    /* body */
    c.fillStyle = '#57192b';
    c.beginPath(); c.ellipse(0, -16, 15, 19, 0, 0, U.TAU); c.fill();
    /* armour trim */
    c.strokeStyle = '#ff5f8a'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-11, -20); c.lineTo(11, -20); c.stroke();
    /* head */
    c.fillStyle = '#2a0d15';
    c.beginPath(); c.arc(0, -40, 10, 0, U.TAU); c.fill();
    c.fillStyle = '#ff5f8a';
    c.fillRect(-5, -42, 3, 2); c.fillRect(2, -42, 3, 2);
    glow(c, 0, -40, 18, 'rgba(255,70,110,0.8)', 0.35);
    /* huge axe */
    var swing = e.atkAnim > 0 ? (1 - e.atkAnim / 0.24) : 0;
    c.save();
    c.translate(16, -18);
    c.rotate(-0.7 + swing * 1.8);
    c.fillStyle = '#2a2028';
    c.fillRect(-2.5, -6, 5, 34);
    c.fillStyle = '#c9d3e0';
    c.beginPath(); c.moveTo(0, -6); c.quadraticCurveTo(20, -16, 22, 2); c.quadraticCurveTo(10, 6, 0, 8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,95,138,0.7)'; c.lineWidth = 1.4; c.stroke();
    c.restore();
    c.restore();
    bar(c, e.x, e.y - 62, 62, 5, e.hp / e.maxHp, '#ff5f8a');
    shadowText(c, '부대장', e.x, e.y - 72, 10, '#ff9fb8');
  }

  function drawBoss(c, e, t) {
    var TAU = U.TAU;
    var flip = (e.facing && e.facing.x < 0) ? -1 : 1;
    var flap = Math.sin(t * 2.1) * 0.13;
    var breathe = Math.sin(t * 1.6) * 2;
    c.save();
    c.translate(e.x, e.y);
    var aura = 0.16 + Math.sin(t * 2.2) * 0.05;
    var ag = c.createRadialGradient(0, 6, 10, 0, 6, 108);
    ag.addColorStop(0, 'rgba(255,90,30,' + (aura + 0.14) + ')');
    ag.addColorStop(1, 'rgba(255,60,10,0)');
    c.fillStyle = ag;
    c.beginPath(); c.ellipse(0, 6, 108, 52, 0, 0, U.TAU); c.fill();
    shadow(c, 0, 22, 76, 28, 0.6);
    c.scale(flip, 1);

    /* tail */
    c.strokeStyle = '#2a120c';
    c.lineWidth = 11;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-26, -4);
    c.quadraticCurveTo(-66, -18 + Math.sin(t * 1.8) * 8, -98, 12 + Math.sin(t * 1.4) * 6);
    c.stroke();
    c.strokeStyle = 'rgba(255,120,60,0.22)';
    c.lineWidth = 3;
    c.stroke();

    /* wings (far then near) */
    function wing(sx, sy, scale, alpha) {
      c.save();
      c.translate(sx, sy);
      c.scale(scale, scale);
      c.rotate(-0.18 + flap);
      c.fillStyle = 'rgba(86,28,20,' + Math.min(0.95, alpha + 0.12) + ')';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-34, -54, -96, -46);
      c.quadraticCurveTo(-74, -26, -80, -10);
      c.quadraticCurveTo(-56, -20, -48, -2);
      c.quadraticCurveTo(-30, -12, 0, 2);
      c.closePath();
      c.fill();
      /* bone fingers */
      c.strokeStyle = 'rgba(255,170,110,' + (alpha * 0.7) + ')';
      c.lineWidth = 2;
      [-96, -80, -48].forEach(function (tx, i) {
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(tx * 0.6, -34 - i * 2, tx, -46 + i * 14);
        c.stroke();
      });
      c.restore();
    }
    wing(-4, -26, 1.05, 0.5);
    wing(2, -30, 1.28, 0.92);

    /* hind legs */
    c.fillStyle = '#2a1710';
    [-16, 10].forEach(function (lx) {
      c.beginPath();
      c.moveTo(lx, 4);
      c.quadraticCurveTo(lx - 8, 20, lx - 2, 26);
      c.lineTo(lx + 10, 26);
      c.quadraticCurveTo(lx + 8, 14, lx + 10, 4);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(230,215,190,0.6)';
      c.lineWidth = 1.6;
      [-4, 2, 7].forEach(function (k) {
        c.beginPath();
        c.moveTo(lx + k, 26); c.lineTo(lx + k + 1, 31);
        c.stroke();
      });
    });

    /* body */
    var bg = c.createRadialGradient(-8, -26, 6, 0, -6, 58);
    bg.addColorStop(0, '#6a3220');
    bg.addColorStop(0.55, '#431d12');
    bg.addColorStop(1, '#24100a');
    c.fillStyle = bg;
    c.beginPath();
    c.ellipse(0, -6 + breathe * 0.25, 42, 32, -0.08, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1.5;
    c.stroke();

    /* glowing chest cracks */
    c.strokeStyle = 'rgba(255,140,60,0.55)';
    c.lineWidth = 2;
    for (var i = 0; i < 3; i++) {
      var y0 = -20 + i * 10;
      c.beginPath();
      c.moveTo(-18, y0);
      c.lineTo(-6, y0 + 5);
      c.lineTo(2, y0 - 2);
      c.lineTo(14, y0 + 4);
      c.stroke();
    }
    glow(c, 4, -8, 40, 'rgba(255,110,40,0.75)', 0.30 + Math.sin(t * 2) * 0.06);

    /* dorsal spikes */
    c.fillStyle = '#e0c79e';
    for (var sp = 0; sp < 4; sp++) {
      var sx = -22 + sp * 11;
      c.beginPath();
      c.moveTo(sx, -32);
      c.lineTo(sx + 4, -46 - sp * 2);
      c.lineTo(sx + 8, -32);
      c.closePath();
      c.fill();
    }

    /* neck */
    c.fillStyle = '#3c1a10';
    c.beginPath();
    c.moveTo(8, -30);
    c.quadraticCurveTo(26, -52, 40, -54);
    c.lineTo(44, -40);
    c.quadraticCurveTo(26, -38, 18, -24);
    c.closePath();
    c.fill();

    /* head */
    c.save();
    c.translate(40, -52);
    c.rotate(0.12 + Math.sin(t * 1.4) * 0.04);
    c.fillStyle = '#57281a';
    c.beginPath();
    c.moveTo(-12, 4);
    c.quadraticCurveTo(-10, -12, 8, -12);
    c.quadraticCurveTo(24, -10, 26, 0);
    c.lineTo(18, 6);
    c.quadraticCurveTo(6, 10, -12, 4);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1.2; c.stroke();
    /* jaw */
    c.fillStyle = '#371509';
    c.beginPath();
    c.moveTo(2, 4);
    c.lineTo(24, 2);
    c.lineTo(20, 10);
    c.lineTo(4, 10);
    c.closePath();
    c.fill();
    /* teeth */
    c.fillStyle = '#f2e4c8';
    for (var th = 0; th < 4; th++) {
      c.beginPath();
      c.moveTo(6 + th * 4.6, 2);
      c.lineTo(8 + th * 4.6, 7);
      c.lineTo(10 + th * 4.6, 2);
      c.closePath();
      c.fill();
    }
    /* eye */
    c.fillStyle = '#ffb454';
    c.beginPath(); c.arc(6, -4, 3, 0, TAU); c.fill();
    glow(c, 6, -4, 17, 'rgba(255,160,60,0.95)', 0.6);
    /* horns */
    c.fillStyle = '#e0c79e';
    c.beginPath(); c.moveTo(-8, -10); c.quadraticCurveTo(-20, -26, -8, -30); c.quadraticCurveTo(-4, -20, -2, -12); c.fill();
    c.beginPath(); c.moveTo(2, -12); c.quadraticCurveTo(-2, -26, 8, -28); c.quadraticCurveTo(8, -18, 10, -12); c.fill();
    c.restore();

    /* breath charge */
    if (e.breathCd !== undefined && e.breathCd < 1.2) {
      glow(c, 62, -50, 24, 'rgba(255,140,40,0.95)', 0.5 + Math.sin(t * 24) * 0.2);
    }

    /* embers */
    for (var em = 0; em < 5; em++) {
      var ea = t * 0.9 + em * 1.3;
      c.globalAlpha = 0.25 + Math.sin(t * 2 + em) * 0.2;
      c.fillStyle = '#ff9d4d';
      c.beginPath();
      c.arc(Math.cos(ea) * 44, -30 + Math.sin(ea * 1.3) * 30, 1.8, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();

    bar(c, e.x, e.y - 96, 108, 7, e.hp / e.maxHp, '#ff8a3d');
    shadowText(c, e.label || '심연의 드래곤', e.x, e.y - 109, 12, '#ffb454');
  }

  function drawTower(c, e, t) {
    var enemy = e.team === 'enemy';
    var TAU = U.TAU;
    var col = enemy ? '255,95,138' : '87,232,255';
    var main = enemy ? '#ff5f8a' : '#57e8ff';
    c.save();
    c.translate(e.x, e.y);
    shadow(c, 0, 10, 50, 20, 0.55);

    /* plinth */
    c.fillStyle = '#131a22';
    c.beginPath(); c.ellipse(0, 10, 42, 26, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(' + col + ',0.35)';
    c.lineWidth = 2.4;
    c.beginPath(); c.ellipse(0, 10, 42, 26, 0, 0, TAU); c.stroke();
    c.fillStyle = '#1b2530';
    c.beginPath(); c.ellipse(0, 4, 32, 19, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(' + col + ',0.55)';
    c.lineWidth = 1.6;
    c.beginPath(); c.ellipse(0, 4, 32, 19, 0, 0, TAU); c.stroke();

    /* pillar */
    var pg = c.createLinearGradient(-18, 0, 18, 0);
    pg.addColorStop(0, enemy ? '#2b1620' : '#0f2632');
    pg.addColorStop(0.42, enemy ? '#4a2534' : '#21414f');
    pg.addColorStop(1, enemy ? '#180d12' : '#0a1820');
    c.fillStyle = pg;
    c.beginPath();
    c.moveTo(-17, 4); c.lineTo(-12, -74); c.lineTo(12, -74); c.lineTo(17, 4);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 1.2; c.stroke();

    /* support arms */
    c.strokeStyle = 'rgba(' + col + ',0.35)';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(-12, -50); c.quadraticCurveTo(-26, -58, -22, -70); c.stroke();
    c.beginPath(); c.moveTo(12, -50); c.quadraticCurveTo(26, -58, 22, -70); c.stroke();

    /* rune strip */
    c.strokeStyle = 'rgba(' + col + ',0.6)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -70); c.stroke();
    for (var i = 0; i < 3; i++) {
      c.fillStyle = 'rgba(' + col + ',0.8)';
      c.beginPath(); c.arc(0, -14 - i * 20, 2.2, 0, TAU); c.fill();
    }

    /* floating crystal */
    var pulse = 0.82 + Math.sin(t * 2.6 + e.id) * 0.12;
    var cy = -96 + Math.sin(t * 1.8 + e.id) * 3;
    c.fillStyle = main;
    c.globalAlpha = pulse;
    c.beginPath();
    c.moveTo(0, cy - 22); c.lineTo(14, cy - 6); c.lineTo(9, cy + 14);
    c.lineTo(0, cy + 22); c.lineTo(-9, cy + 14); c.lineTo(-14, cy - 6);
    c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 1.4; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.beginPath();
    c.moveTo(0, cy - 18); c.lineTo(6, cy - 4); c.lineTo(0, cy + 10); c.lineTo(-5, cy - 4);
    c.closePath(); c.fill();
    glow(c, 0, cy, 54, 'rgba(' + col + ',0.85)', 0.5);

    /* orbiting shards */
    for (var k = 0; k < 3; k++) {
      var a = t * 1.4 + k * 2.1;
      var ox = Math.cos(a) * 30, oy = cy + Math.sin(a) * 12;
      c.fillStyle = 'rgba(' + col + ',0.85)';
      c.beginPath(); c.arc(ox, oy, 2.6, 0, TAU); c.fill();
    }

    /* attack flash */
    if (e.atkAnim > 0) {
      var f = e.atkAnim / 0.24;
      glow(c, 0, cy, 16 + (1 - f) * 46, 'rgba(' + col + ',1)', 0.55 * f);
    }
    c.restore();
    bar(c, e.x, e.y - 122, 62, 6, e.hp / e.maxHp, main);
  }

  function drawTurret(c, e, _t) {
    c.save();
    c.translate(e.x, e.y);
    shadow(c, 0, 4, 30, 12, 0.45);
    c.fillStyle = '#0c1a22';
    hexPath(c, 0, 0, 30, 6, Math.PI / 6);
    c.fill();
    c.strokeStyle = 'rgba(120,240,255,0.55)'; c.lineWidth = 2; c.stroke();
    var col = e.tt === 'laser' ? '90,240,255' : e.tt === 'frost' ? '150,220,255' : '255,190,90';
    var main = e.tt === 'laser' ? '#5ef0ff' : e.tt === 'frost' ? '#a7e0ff' : '#ffbe5a';
    /* pillar */
    c.fillStyle = '#152a35';
    c.beginPath();
    c.moveTo(-10, 2); c.lineTo(-7, -32); c.lineTo(7, -32); c.lineTo(10, 2);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(' + col + ',0.5)'; c.lineWidth = 1.4; c.stroke();
    if (e.tt === 'barracks') {
      c.fillStyle = '#1d3a2a';
      c.beginPath(); c.moveTo(-16, -28); c.lineTo(0, -46); c.lineTo(16, -28); c.lineTo(16, -12); c.lineTo(-16, -12); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,190,90,0.55)'; c.stroke();
      c.fillStyle = '#ffbe5a';
      c.fillRect(-1.4, -44, 2.8, 18);
      c.beginPath(); c.moveTo(1.4, -44); c.quadraticCurveTo(14, -40, 12, -32); c.quadraticCurveTo(6, -36, 1.4, -36); c.fill();
    } else {
      /* lens head */
      var ang = e.facing ? Math.atan2(e.facing.y, e.facing.x) : -Math.PI / 2;
      c.save();
      c.translate(0, -38);
      c.rotate(ang);
      c.fillStyle = '#1d3a48';
      c.beginPath(); c.ellipse(0, 0, 12, 8, 0, 0, U.TAU); c.fill();
      c.fillStyle = main;
      c.beginPath(); c.arc(9, 0, 4.2, 0, U.TAU); c.fill();
      c.restore();
      glow(c, 0, -38, 20 + (e.atkAnim > 0 ? 12 : 0), 'rgba(' + col + ',0.9)', 0.5);
    }
    /* level pips */
    for (var i = 0; i < e.lvl; i++) {
      c.fillStyle = '#ffd166';
      c.beginPath(); c.arc(-8 + i * 8, 12, 2.2, 0, U.TAU); c.fill();
    }
    c.restore();
    bar(c, e.x, e.y - 60, 42, 4, e.hp / e.maxHp, '#57e8ff');
  }

  function drawNexus(c, e, t) {
    var ally = e.team === 'ally';
    var col = ally ? '87,232,255' : '190,110,255';
    var main = ally ? '#57e8ff' : '#c07bff';
    c.save();
    c.translate(e.x, e.y);
    /* rings */
    for (var i = 0; i < 3; i++) {
      var rr = 78 + i * 16;
      c.save();
      c.rotate(t * (i % 2 ? -0.22 : 0.16) + i);
      c.strokeStyle = 'rgba(' + col + ',' + (0.4 - i * 0.09) + ')';
      c.lineWidth = 2;
      c.setLineDash([22, 16]);
      c.beginPath(); c.ellipse(0, 0, rr, rr * 0.62, 0, 0, U.TAU); c.stroke();
      c.restore();
    }
    c.setLineDash([]);
    /* pedestal */
    c.fillStyle = '#0d1a22';
    hexPath(c, 0, 20, 56, 6, Math.PI / 6);
    c.fill();
    c.strokeStyle = 'rgba(' + col + ',0.5)'; c.lineWidth = 2.4; c.stroke();
    /* crystal */
    var pulse = 0.9 + Math.sin(t * 2.2) * 0.08;
    var g2 = c.createLinearGradient(0, -90, 0, 20);
    g2.addColorStop(0, ally ? '#d6fbff' : '#f0d8ff');
    g2.addColorStop(0.45, main);
    g2.addColorStop(1, ally ? '#0c4a5c' : '#4a1a72');
    c.fillStyle = g2;
    c.globalAlpha = pulse;
    c.beginPath();
    c.moveTo(0, -102); c.lineTo(34, -34); c.lineTo(18, 16); c.lineTo(0, 26); c.lineTo(-18, 16); c.lineTo(-34, -34);
    c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.moveTo(0, -96); c.lineTo(12, -40); c.lineTo(0, -16); c.lineTo(-8, -44); c.closePath(); c.fill();
    glow(c, 0, -40, 120, 'rgba(' + col + ',0.7)', 0.35);
    c.restore();

    /* seal shield on the enemy portal */
    if (!ally && e.sealed) {
      c.save();
      c.globalAlpha = 0.35 + Math.sin(t * 2.4) * 0.1;
      c.strokeStyle = '#c9a7ff';
      c.lineWidth = 2.4;
      c.setLineDash([12, 10]);
      c.beginPath();
      c.arc(0, -30, 96, 0, U.TAU);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 0.10;
      c.fillStyle = '#c07bff';
      c.beginPath();
      c.arc(0, -30, 96, 0, U.TAU);
      c.fill();
      c.globalAlpha = 0.8;
      shadowText(c, '봉인', 0, -140, 12, '#d9c2ff');
      c.restore();
    }

    bar(c, e.x, e.y - 124, 128, 8, e.hp / e.maxHp, main);
    shadowText(c, ally ? '아군 넥서스' : '적 포탈', e.x, e.y - 138, 13, ally ? '#c9f8ff' : '#e6c6ff');
  }

  function drawZone(c, z, t) {
    var frac = U.clamp(z.life / z.maxLife, 0, 1);
    c.save();
    c.translate(z.x, z.y);
    if (z.type === 'trap') {
      c.globalAlpha = 0.35 + 0.25 * Math.sin(t * 5);
      var g2 = c.createRadialGradient(0, 0, 4, 0, 0, z.r);
      g2.addColorStop(0, 'rgba(120,230,255,0.55)');
      g2.addColorStop(0.7, 'rgba(120,180,255,0.18)');
      g2.addColorStop(1, 'rgba(120,180,255,0)');
      c.fillStyle = g2;
      c.beginPath(); c.arc(0, 0, z.r, 0, U.TAU); c.fill();
      c.globalAlpha = 0.8;
      c.strokeStyle = '#9fe8ff';
      c.lineWidth = 1.6;
      c.setLineDash([8, 8]);
      c.beginPath(); c.arc(0, 0, z.r, 0, U.TAU); c.stroke();
      c.setLineDash([]);
      /* frost shards */
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * U.TAU + t * 0.4;
        var rr = z.r * 0.62;
        c.save();
        c.translate(Math.cos(a) * rr, Math.sin(a) * rr);
        c.rotate(a);
        c.fillStyle = '#c8f4ff';
        c.beginPath(); c.moveTo(0, -6); c.lineTo(2.4, 0); c.lineTo(0, 6); c.lineTo(-2.4, 0); c.closePath(); c.fill();
        c.restore();
      }
    } else if (z.type === 'rain') {
      c.globalAlpha = 0.3 * frac;
      var rg = c.createRadialGradient(0, 0, 10, 0, 0, z.r);
      rg.addColorStop(0, 'rgba(180,150,255,0.5)');
      rg.addColorStop(1, 'rgba(120,220,255,0)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(0, 0, z.r, 0, U.TAU); c.fill();
      c.globalAlpha = 0.55 * frac;
      c.strokeStyle = '#c9a7ff';
      c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, z.r * (0.6 + 0.4 * (1 - frac)), 0, U.TAU); c.stroke();
    } else if (z.type === 'spin') {
      c.globalAlpha = 0.45;
      c.strokeStyle = '#ffb454';
      c.lineWidth = 4;
      for (var s = 0; s < 3; s++) {
        var a0 = t * 9 + s * 2.1;
        c.beginPath();
        c.arc(0, 0, z.r * 0.8, a0, a0 + 1.1);
        c.stroke();
      }
      c.globalAlpha = 0.16;
      c.fillStyle = '#ffb454';
      c.beginPath(); c.arc(0, 0, z.r * 0.8, 0, U.TAU); c.fill();
    } else if (z.type === 'breath') {
      c.globalAlpha = 0.4 * frac;
      var bg2 = c.createRadialGradient(0, 0, 4, 0, 0, z.r);
      bg2.addColorStop(0, 'rgba(255,220,120,0.9)');
      bg2.addColorStop(0.5, 'rgba(255,130,40,0.5)');
      bg2.addColorStop(1, 'rgba(180,40,10,0)');
      c.fillStyle = bg2;
      c.beginPath(); c.arc(0, 0, z.r, 0, U.TAU); c.fill();
    }
    c.restore();
  }

  /* ======================================================================
   * Effects
   * ====================================================================*/
  function drawFx(c, o, _t) {
    var k = o.t / o.life;
    var a = 1 - k;
    c.save();
    if (o.type === 'hit') {
      c.globalAlpha = a;
      c.strokeStyle = o.color || '#fff';
      c.lineWidth = 2.2;
      for (var i = 0; i < 5; i++) {
        var ang = (i - 2) * 0.5 + (o.x + o.y) % 3;
        var len = 6 + k * 20;
        c.beginPath();
        c.moveTo(o.x + Math.cos(ang) * 4, o.y + Math.sin(ang) * 4);
        c.lineTo(o.x + Math.cos(ang) * len, o.y + Math.sin(ang) * len);
        c.stroke();
      }
    } else if (o.type === 'slash' || o.type === 'cleave') {
      c.globalAlpha = a * 0.95;
      c.strokeStyle = o.color || '#ffe6b0';
      c.lineWidth = o.type === 'cleave' ? 7 * a + 1 : 4 * a + 1;
      c.beginPath();
      var r = o.r || 40;
      c.arc(o.x, o.y - 8, r, o.ang - 0.9 + k * 0.5, o.ang + 0.9 + k * 0.5);
      c.stroke();
    } else if (o.type === 'thrust') {
      c.globalAlpha = a;
      c.strokeStyle = '#ffd9a0';
      c.lineWidth = 8 * a;
      c.beginPath();
      c.moveTo(o.x - Math.cos(o.ang) * 70, o.y - Math.sin(o.ang) * 70);
      c.lineTo(o.x + Math.cos(o.ang) * 40, o.y + Math.sin(o.ang) * 40);
      c.stroke();
    } else if (o.type === 'muzzle') {
      c.globalAlpha = a;
      glow(c, o.x, o.y, 26 * (1 - k * 0.5), 'rgba(150,240,255,0.9)', 0.7);
    } else if (o.type === 'dash') {
      c.globalAlpha = a * 0.7;
      var g3 = c.createLinearGradient(o.x - Math.cos(o.ang) * o.len / 2, o.y - Math.sin(o.ang) * o.len / 2,
        o.x + Math.cos(o.ang) * o.len / 2, o.y + Math.sin(o.ang) * o.len / 2);
      g3.addColorStop(0, 'rgba(120,240,255,0)');
      g3.addColorStop(0.5, o.color || 'rgba(120,240,255,0.85)');
      g3.addColorStop(1, 'rgba(120,240,255,0)');
      c.strokeStyle = g3;
      c.lineWidth = 16 * a;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(o.x - Math.cos(o.ang) * o.len / 2, o.y - Math.sin(o.ang) * o.len / 2);
      c.lineTo(o.x + Math.cos(o.ang) * o.len / 2, o.y + Math.sin(o.ang) * o.len / 2);
      c.stroke();
    } else if (o.type === 'leap') {
      c.globalAlpha = a * 0.8;
      c.strokeStyle = '#ffc46b';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(o.sx, o.sy - 10);
      c.quadraticCurveTo((o.sx + o.ex) / 2, Math.min(o.sy, o.ey) - 90, o.ex, o.ey - 10);
      c.stroke();
    } else if (o.type === 'slam' || o.type === 'quake') {
      c.globalAlpha = a;
      c.strokeStyle = o.type === 'quake' ? '#ffb454' : '#ffd9a0';
      c.lineWidth = 6 * a + 1;
      c.beginPath(); c.ellipse(o.x, o.y, (o.r || 80) * (0.4 + k * 0.9), (o.r || 80) * (0.28 + k * 0.6), 0, 0, U.TAU); c.stroke();
      c.globalAlpha = a * 0.35;
      c.fillStyle = o.type === 'quake' ? 'rgba(255,140,60,0.5)' : 'rgba(255,220,160,0.4)';
      c.beginPath(); c.arc(o.x, o.y, (o.r || 80) * (0.4 + k * 0.9), 0, U.TAU); c.fill();
    } else if (o.type === 'explode') {
      c.globalAlpha = a * 0.9;
      var rr2 = (o.r || 80) * (0.3 + k * 1.1);
      var eg = c.createRadialGradient(o.x, o.y, rr2 * 0.2, o.x, o.y, rr2);
      eg.addColorStop(0, 'rgba(255,255,255,' + (a * 0.8) + ')');
      eg.addColorStop(0.4, o.color || 'rgba(255,180,90,0.7)');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = eg;
      c.beginPath(); c.arc(o.x, o.y, rr2, 0, U.TAU); c.fill();
      c.globalAlpha = a;
      c.strokeStyle = o.color || '#ffb454';
      c.lineWidth = 3 * a + 1;
      c.beginPath(); c.arc(o.x, o.y, rr2 * 1.05, 0, U.TAU); c.stroke();
    } else if (o.type === 'death') {
      c.globalAlpha = a * 0.7;
      c.fillStyle = 'rgba(180,200,220,0.6)';
      for (var d = 0; d < 6; d++) {
        var da = d / 6 * U.TAU + k;
        c.beginPath();
        c.arc(o.x + Math.cos(da) * k * 26, o.y + Math.sin(da) * k * 20, 4 * a + 1, 0, U.TAU);
        c.fill();
      }
    } else if (o.type === 'coin') {
      c.globalAlpha = a;
      for (var cc = 0; cc < 5; cc++) {
        var ca = cc * 1.3;
        var cd = k * 34;
        c.fillStyle = '#ffd166';
        c.beginPath();
        c.ellipse(o.x + Math.cos(ca) * cd * 0.6, o.y - k * 40 - cc * 4, 3.2 * a + 1, 4.6 * a + 1, 0, 0, U.TAU);
        c.fill();
      }
    } else if (o.type === 'levelup') {
      c.globalAlpha = a;
      c.strokeStyle = '#ffe08a';
      c.lineWidth = 3 * a;
      for (var l = 0; l < 3; l++) {
        var lr = 20 + l * 16 + k * 30;
        c.beginPath();
        c.ellipse(o.x, o.y + 6, lr, lr * 0.32, 0, 0, U.TAU);
        c.stroke();
      }
      c.globalAlpha = a * 0.6;
      var lg = c.createLinearGradient(0, o.y - 100, 0, o.y);
      lg.addColorStop(0, 'rgba(255,224,138,0)');
      lg.addColorStop(1, 'rgba(255,224,138,0.5)');
      c.fillStyle = lg;
      c.fillRect(o.x - 26, o.y - 100, 52, 100);
    } else if (o.type === 'lightning') {
      c.globalAlpha = a;
      c.strokeStyle = '#c9a7ff';
      c.lineWidth = 2.4;
      c.beginPath();
      var lx = o.x, ly = o.y - 70;
      c.moveTo(lx, ly);
      for (var s2 = 0; s2 < 5; s2++) {
        lx += (nextRand() - 0.5) * 22;
        ly += 14;
        c.lineTo(lx, ly);
      }
      c.stroke();
    } else if (o.type === 'sheen') {
      c.globalAlpha = a;
      c.strokeStyle = '#ffe08a';
      c.lineWidth = 2;
      for (var s3 = 0; s3 < 4; s3++) {
        var sa = s3 * Math.PI / 2 + k;
        c.beginPath();
        c.moveTo(o.x, o.y);
        c.lineTo(o.x + Math.cos(sa) * (10 + k * 22), o.y + Math.sin(sa) * (10 + k * 22));
        c.stroke();
      }
    } else if (o.type === 'shieldhit' || o.type === 'shieldpop') {
      c.globalAlpha = a * 0.8;
      c.strokeStyle = 'rgba(180,235,255,0.9)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(o.x, o.y - 12, (o.type === 'shieldpop' ? 46 : 26) * (1 - k * 0.4), 0, U.TAU);
      c.stroke();
    } else if (o.type === 'heal') {
      c.globalAlpha = a;
      c.fillStyle = '#8dffa8';
      for (var h = 0; h < 3; h++) {
        c.beginPath();
        c.arc(o.x + (h - 1) * 8, o.y + 4 - k * 26 - h * 4, 2.4 * a + 1, 0, U.TAU);
        c.fill();
      }
    } else if (o.type === 'build') {
      c.globalAlpha = a * 0.9;
      c.strokeStyle = '#8ff0ff';
      c.lineWidth = 2.4;
      for (var b2 = 0; b2 < 3; b2++) {
        c.beginPath();
        c.ellipse(o.x, o.y + 6, (30 + b2 * 14) * (1 - k * 0.5), (30 + b2 * 14) * 0.4 * (1 - k * 0.5), 0, 0, U.TAU);
        c.stroke();
      }
    } else if (o.type === 'rainarrow') {
      c.globalAlpha = a;
      c.strokeStyle = '#c9a7ff';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(o.x, o.y - 34 * (1 - k));
      c.lineTo(o.x + 3, o.y - 34 * (1 - k) + 14);
      c.stroke();
    } else if (o.type === 'breath') {
      c.globalAlpha = a * 0.7;
      var bgr = c.createLinearGradient(o.x, o.y, o.x + Math.cos(o.ang) * o.len, o.y + Math.sin(o.ang) * o.len);
      bgr.addColorStop(0, 'rgba(255,200,90,0.9)');
      bgr.addColorStop(1, 'rgba(255,90,20,0)');
      c.strokeStyle = bgr;
      c.lineWidth = 26 * a + 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(o.x, o.y - 40);
      c.lineTo(o.x + Math.cos(o.ang) * o.len, o.y + Math.sin(o.ang) * o.len);
      c.stroke();
    } else if (o.type === 'trapdrop') {
      c.globalAlpha = a * 0.8;
      c.strokeStyle = '#9fe8ff';
      c.lineWidth = 2;
      c.beginPath(); c.arc(o.x, o.y, o.r * (0.4 + k * 0.8), 0, U.TAU); c.stroke();
    } else if (o.type === 'respawn') {
      c.globalAlpha = a;
      c.strokeStyle = '#57e8ff';
      c.lineWidth = 3;
      c.beginPath(); c.arc(o.x, o.y, 60 * k, 0, U.TAU); c.stroke();
    } else if (o.type === 'projectilehit') {
      c.globalAlpha = a;
      c.fillStyle = o.color || '#fff';
      c.beginPath(); c.arc(o.x, o.y, 2 + k * 8, 0, U.TAU); c.fill();
    }
    c.restore();
  }

  function drawProjectile(c, p, t) {
    c.save();
    var ang = Math.atan2(p.vy, p.vx);
    if (p.kind === 'arrow' || p.kind === 'qarrow' || p.kind === 'rain' || p.kind === 'spear') {
      c.translate(p.x, p.y);
      c.rotate(ang);
      var len = p.kind === 'qarrow' ? 34 : 20;
      var col = p.kind === 'qarrow' ? '#9fe8ff' : '#e9f7ff';
      c.globalAlpha = 0.9;
      var g4 = c.createLinearGradient(-len, 0, 6, 0);
      g4.addColorStop(0, 'rgba(120,240,255,0)');
      g4.addColorStop(1, col);
      c.strokeStyle = g4;
      c.lineWidth = p.kind === 'qarrow' ? 4 : 2.4;
      c.beginPath(); c.moveTo(-len, 0); c.lineTo(4, 0); c.stroke();
      c.fillStyle = col;
      c.beginPath(); c.moveTo(8, 0); c.lineTo(0, -3.4); c.lineTo(0, 3.4); c.closePath(); c.fill();
      if (p.kind === 'qarrow') glow(c, 0, 0, 16, 'rgba(120,240,255,0.7)', 0.5);
    } else if (p.kind === 'laser') {
      c.globalAlpha = 0.85;
      c.strokeStyle = '#6ff0ff';
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(p.owner.x, p.owner.y - 38);
      c.lineTo(p.target ? p.target.x : p.x, p.target ? p.target.y : p.y);
      c.stroke();
      c.globalAlpha = 0.35;
      c.lineWidth = 8;
      c.stroke();
    } else if (p.kind === 'frost') {
      c.translate(p.x, p.y);
      c.rotate(t * 4);
      c.fillStyle = '#a7e8ff';
      c.beginPath();
      for (var i = 0; i < 3; i++) {
        var a2 = i / 3 * U.TAU;
        c.lineTo(Math.cos(a2) * 8, Math.sin(a2) * 8);
        c.lineTo(Math.cos(a2 + 0.5) * 3, Math.sin(a2 + 0.5) * 3);
      }
      c.closePath(); c.fill();
      glow(c, 0, 0, 14, 'rgba(160,230,255,0.8)', 0.5);
    } else {
      c.translate(p.x, p.y);
      glow(c, 0, 0, 12, p.team === 'ally' ? 'rgba(120,240,255,0.9)' : 'rgba(255,110,140,0.9)', 0.6);
      c.fillStyle = p.team === 'ally' ? '#d8fbff' : '#ffd4de';
      c.beginPath(); c.arc(0, 0, 3.4, 0, U.TAU); c.fill();
    }
    c.restore();
  }

  /* ======================================================================
   * Ambient (bushes, river shimmer, lane pulse)
   * ====================================================================*/
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function drawBush(c, b, t, containsChamp) {
    var TAU = U.TAU;
    c.save();
    c.translate(b.x, b.y);
    var sway = Math.sin(t * 0.7 + b.x * 0.011) * 0.022;
    c.rotate(sway);

    /* soft ground shadow */
    var sh = c.createRadialGradient(0, b.ry * 0.3, 4, 0, b.ry * 0.3, b.rx * 1.1);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh;
    c.beginPath(); c.ellipse(0, b.ry * 0.34, b.rx * 1.1, b.ry * 0.8, 0, 0, TAU); c.fill();

    c.globalAlpha = containsChamp ? 0.62 : 1;

    /* dark mass so the silhouette reads */
    var shape = [];
    for (var i = 0; i < 18; i++) {
      var a0 = i / 18 * TAU;
      var rr = 0.72 + 0.28 * Math.abs(Math.sin(i * 2.7 + 0.6));
      shape.push({ x: Math.cos(a0) * b.rx * rr, y: Math.sin(a0) * b.ry * rr * 0.92 });
    }
    c.beginPath();
    c.moveTo(shape[0].x, shape[0].y);
    for (var k = 1; k < shape.length; k++) {
      var p0 = shape[k - 1], p1 = shape[k];
      c.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
    }
    c.closePath();
    var bg = c.createLinearGradient(0, -b.ry * 1.1, 0, b.ry);
    bg.addColorStop(0, '#1c4a34');
    bg.addColorStop(0.55, '#143a29');
    bg.addColorStop(1, '#0a2419');
    c.fillStyle = bg;
    c.fill();

    /* leaf clusters: a few large leaves instead of confetti */
    var tones = ['#2c7a52', '#266b47', '#1d5539', '#34895d'];
    for (var l = 0; l < 30; l++) {
      var a = hash(l) * TAU;
      var rad = 0.25 + Math.sqrt(hash(l + 17)) * 0.72;
      var x = Math.cos(a) * b.rx * rad;
      var y = Math.sin(a) * b.ry * rad * 0.92 - 6;
      var sz = 11 + hash(l + 41) * 12;
      var rot = a + hash(l + 7) * 0.8;
      var tone = tones[Math.floor(hash(l + 3) * tones.length)];
      /* leaf body with gradient */
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      var lg = c.createLinearGradient(-sz, 0, sz, 0);
      lg.addColorStop(0, tone);
      lg.addColorStop(0.55, tone);
      lg.addColorStop(1, '#0c2a1c');
      c.fillStyle = lg;
      c.beginPath();
      c.ellipse(0, 0, sz, sz * 0.58, 0, 0, TAU);
      c.fill();
      /* top-left sheen */
      c.fillStyle = 'rgba(130,235,175,0.16)';
      c.beginPath();
      c.ellipse(-sz * 0.15, -sz * 0.2, sz * 0.62, sz * 0.26, 0, 0, TAU);
      c.fill();
      c.restore();
      c.globalAlpha = containsChamp ? 0.62 : 1;
    }

    /* sun-side highlights */
    for (var h2 = 0; h2 < 16; h2++) {
      var a2 = -2.3 + hash(h2 + 60) * 1.9;
      var rad2 = 0.35 + hash(h2 + 71) * 0.6;
      var x2 = Math.cos(a2) * b.rx * rad2;
      var y2 = Math.sin(a2) * b.ry * rad2 - 2;
      c.fillStyle = 'rgba(126,235,170,' + (0.10 + hash(h2) * 0.16) + ')';
      c.beginPath();
      c.ellipse(x2, y2, 7 + hash(h2 + 5) * 7, 4 + hash(h2 + 9) * 4, a2, 0, TAU);
      c.fill();
    }

    /* inner shade so units inside sit in shadow */
    var inner = c.createRadialGradient(0, 0, 6, 0, 0, b.rx * 0.9);
    inner.addColorStop(0, 'rgba(2,10,7,0.55)');
    inner.addColorStop(1, 'rgba(2,10,7,0)');
    c.fillStyle = inner;
    c.beginPath(); c.ellipse(0, -2, b.rx * 0.86, b.ry * 0.8, 0, 0, TAU); c.fill();

    /* fireflies */
    for (var m = 0; m < 4; m++) {
      var ma = t * 0.6 + m * 1.9 + b.x * 0.01;
      var mx = Math.cos(ma) * b.rx * 0.55;
      var my = Math.sin(ma * 1.3) * b.ry * 0.45 - 8;
      c.globalAlpha = 0.35 + Math.sin(t * 3 + m) * 0.25;
      c.fillStyle = '#b6ffd9';
      c.beginPath(); c.arc(mx, my, 1.6, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function drawRiver(c, t) {
    var y0 = CFG.river.y0, y1 = CFG.river.y1;
    c.save();
    c.beginPath();
    c.rect(0, y0, CFG.WORLD_W, y1 - y0);
    c.clip();
    for (var i = 0; i < 14; i++) {
      var y = y0 + 14 + (i / 14) * (y1 - y0 - 20);
      c.globalAlpha = 0.10 + (i % 3) * 0.04;
      c.strokeStyle = i % 2 ? '#7fe8ff' : '#3fb6d8';
      c.lineWidth = 1 + (i % 3);
      c.beginPath();
      for (var x = 0; x <= CFG.WORLD_W; x += 24) {
        var yy = y + Math.sin(x * 0.008 + t * (0.7 + i * 0.05) + i) * 6;
        if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy);
      }
      c.stroke();
    }
    /* sparkles */
    for (var s = 0; s < 26; s++) {
      var sx = ((s * 137.5 + t * 24 * (1 + s % 3)) % CFG.WORLD_W);
      var sy = y0 + 20 + ((s * 71) % (y1 - y0 - 40));
      c.globalAlpha = 0.25 + Math.sin(t * 3 + s) * 0.2;
      c.fillStyle = '#d8fbff';
      c.fillRect(sx, sy, 6, 1.4);
    }
    c.restore();
  }

  function drawLanePulse(c, t) {
    [0, 1].forEach(function (li) {
      var p = CFG.LANES[li];
      c.save();
      c.globalAlpha = 0.18;
      c.strokeStyle = '#7ff4ff';
      c.lineWidth = 2;
      var phase = (t * 0.22 + li * 0.5) % 1;
      for (var k = 0; k < 3; k++) {
        var tt = (phase + k * 0.33) % 1;
        for (var d = 0; d < 0.04; d += 0.02) {
          var p1 = p.at(tt), p2 = p.at(Math.min(1, tt + 0.02));
          c.beginPath();
          c.moveTo(p1.x, p1.y);
          c.lineTo(p2.x, p2.y);
          c.stroke();
        }
      }
      c.restore();
    });
  }

  /* ======================================================================
   * Frame
   * ====================================================================*/
  R.draw = function (run, dt, _ui) {
    drawCalls = 1;
    var c = R.ctx;
    if (!c) return;
    var t = (R.time += dt || 0);
    var z = R.cam.zoom;

    c.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    c.fillStyle = '#050b10';
    c.fillRect(0, 0, R.W, R.H);

    c.save();
    c.translate(R.W / 2 + R.cam.shakeX, R.H / 2 + R.cam.shakeY);
    c.scale(z, z);
    c.translate(-R.cam.x, -R.cam.y);

    /* ground */
    c.drawImage(R.terrain, 0, 0);

    /* water + lane energy */
    drawRiver(c, t);
    drawLanePulse(c, t);

    /* turret pads glow markers */
    if (run) {
      run.pads.forEach(function (pad) {
        if (!pad.type) {
          c.globalAlpha = 0.30 + Math.sin(t * 2.4 + pad.index) * 0.14;
          c.strokeStyle = '#7ff4ff';
          c.lineWidth = 2;
          c.setLineDash([7, 9]);
          c.beginPath();
          c.ellipse(pad.x, pad.y + 4, 34 + Math.sin(t * 2 + pad.index) * 3, 26 + Math.sin(t * 2 + pad.index) * 2, 0, 0, U.TAU);
          c.stroke();
          c.setLineDash([]);
          c.globalAlpha = 0.55;
          shadowText(c, '+', pad.x, pad.y - 4, 18, '#9ff4ff');
          c.globalAlpha = 1;
        }
      });
    }

    /* ground zones under units */
    if (run) {
      run.zones.forEach(function (zz) { drawZone(c, zz, t); });
      /* tower range rings (faint) */
      run.ents.forEach(function (e) {
        if (e.dead) return;
        if (e.kind === 'tower') {
          c.globalAlpha = 0.07;
          c.strokeStyle = '#ff5f8a';
          c.lineWidth = 1.5;
          c.beginPath(); c.arc(e.x, e.y, e.range, 0, U.TAU); c.stroke();
          c.globalAlpha = 1;
        } else if (e.kind === 'turret' && e.tt !== 'barracks') {
          c.globalAlpha = 0.08;
          c.strokeStyle = '#57e8ff';
          c.lineWidth = 1.5;
          c.beginPath(); c.arc(e.x, e.y, e.range * run.towerRangeMul, 0, U.TAU); c.stroke();
          c.globalAlpha = 1;
        }
      });
    }

    /* bases first */
    if (run) {
      run.ents.forEach(function (e) {
        if (e.kind === 'nexus' || e.kind === 'portal') drawNexus(c, e, t);
      });
    }

    /* bushes */
    CFG.bushes.forEach(function (b) {
      var contains = run && run.champ && !run.champ.dead &&
        Math.pow((run.champ.x - b.x) / b.rx, 2) + Math.pow((run.champ.y - b.y) / b.ry, 2) <= 1;
      drawBush(c, b, t, contains);
    });

    /* boss pit ambience */
    c.save();
    c.globalAlpha = 0.35 + Math.sin(t * 1.4) * 0.1;
    c.fillStyle = 'rgba(255,110,40,0.25)';
    c.beginPath(); c.ellipse(CFG.bossPit.x, CFG.bossPit.y, 100, 48, 0, 0, U.TAU); c.fill();
    c.restore();

    /* drifting motes */
    if (run) {
      for (var mo = 0; mo < 26; mo++) {
        var mx = ((mo * 617.3 + t * (7 + (mo % 5) * 2)) % CFG.WORLD_W);
        var my = ((mo * 311.7 + Math.sin(t * 0.4 + mo) * 40 + mo * 57) % CFG.WORLD_H);
        if (!R.inView(mx, my, 40)) continue;
        c.globalAlpha = 0.10 + Math.sin(t * 1.6 + mo) * 0.07;
        c.fillStyle = mo % 3 ? '#8ff0ff' : '#d9c6ff';
        c.beginPath(); c.arc(mx, my, 1.4 + (mo % 3) * 0.5, 0, U.TAU); c.fill();
      }
      c.globalAlpha = 1;
    }

    /* entities sorted by depth */
    if (run) {
      var list = run.ents.slice().filter(function (e) { return e.kind !== 'nexus' && e.kind !== 'portal'; });
      list.sort(function (a, b) { return (a.y + (a.r || 20)) - (b.y + (b.r || 20)); });
      list.forEach(function (e) {
        if (e.dead) return;
        if (!R.inView(e.x, e.y, 140)) return;
        if (e.kind === 'champ') drawChampion(c, e, t);
        else if (e.kind === 'minion' || e.kind === 'cannon') drawMinion(c, e, t);
        else if (e.kind === 'captain') drawCaptain(c, e, t);
        else if (e.kind === 'boss') drawBoss(c, e, t);
        else if (e.kind === 'tower') drawTower(c, e, t);
        else if (e.kind === 'turret') drawTurret(c, e, t);
      });
    }

    /* projectiles */
    if (run) run.projs.forEach(function (p) { drawProjectile(c, p, t); });

    /* fx + floating text */
    if (run) {
      run.fx.forEach(function (o) { drawFx(c, o, t); });
      run.texts.forEach(function (o) {
        var k = o.t / o.life;
        var a = k < 0.15 ? k / 0.15 : (1 - (k - 0.15) / 0.85);
        c.globalAlpha = U.clamp(a, 0, 1);
        var size = o.size || (o.big ? 20 : 14);
        var y = o.y + o.vy * U.easeOutCubic(k);
        var pop = o.big ? (1 + Math.max(0, 0.35 - k) * 0.9) : 1;
        c.save();
        c.translate(o.x, y);
        c.scale(pop, pop);
        shadowText(c, o.str, 0, 0, size, o.color);
        c.restore();
        c.globalAlpha = 1;
      });
    }

    /* screen-space vignette + flash */
    c.restore();
    var vg = c.createRadialGradient(R.W / 2, R.H / 2, Math.min(R.W, R.H) * 0.35, R.W / 2, R.H / 2, Math.max(R.W, R.H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.44)');
    c.fillStyle = vg;
    c.fillRect(0, 0, R.W, R.H);

    if (run && run.flash > 0) {
      c.globalAlpha = Math.min(0.5, run.flash);
      c.fillStyle = '#dff8ff';
      c.fillRect(0, 0, R.W, R.H);
      c.globalAlpha = 1;
    }

    /* stealth overlay hint */
    if (run && run.champ.stealth) {
      c.globalAlpha = 0.9;
      var sx2 = R.W / 2, sy2 = 40;
      shadowText(c, '매복 중 — 시야에서 벗어남', sx2, sy2, 14, '#8fffd0');
      c.globalAlpha = 1;
    }
  };

  /* Champion portrait for the select screen / HUD frame */
  R.portrait = function (target, champId, time) {
    var c = target.getContext('2d');
    var w = target.width, h = target.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    /* rune disc behind the champion */
    c.save();
    c.translate(w / 2, h * 0.55);
    c.strokeStyle = champId === 'ranger' ? 'rgba(87,232,255,0.22)' : 'rgba(255,180,84,0.22)';
    c.lineWidth = 2;
    for (var rr = 0; rr < 3; rr++) {
      c.beginPath();
      c.ellipse(0, 0, w * (0.20 + rr * 0.06), h * (0.12 + rr * 0.04), 0, 0, U.TAU);
      c.stroke();
    }
    c.restore();
    var g2 = c.createRadialGradient(w / 2, h * 0.74, 4, w / 2, h * 0.74, w * 0.62);
    g2.addColorStop(0, champId === 'ranger' ? 'rgba(72,226,255,0.35)' : 'rgba(255,157,61,0.32)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g2;
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h * 0.945);
    var sc = h / 106;
    c.scale(sc, sc);
    var e = {
      champId: champId, facing: { x: 1, y: 0 }, animT: (time || 0) * 1.7,
      moving: false, atkAnim: 0, level: 1, hp: 1, maxHp: 1, r: 20, stealth: false
    };
    if (champId === 'ranger') drawRangerBody(c, e, time || 0);
    else drawBruiserBody(c, e, time || 0);
    c.restore();
  };

  /* small tactical map: lanes, towers, minions, boss and the hero */
  R.drawMinimap = function (canvas, run) {
    if (!canvas || !run) return;
    var c = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var sx = w / CFG.WORLD_W, sy = h / CFG.WORLD_H;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    var bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(10,30,40,0.9)');
    bg.addColorStop(1, 'rgba(6,16,22,0.95)');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    /* river */
    c.fillStyle = 'rgba(40,120,150,0.35)';
    c.fillRect(0, CFG.river.y0 * sy, w, (CFG.river.y1 - CFG.river.y0) * sy);

    /* lanes */
    [0, 1].forEach(function (li) {
      var p = CFG.LANES[li];
      c.beginPath();
      c.moveTo(p.samples[0].x * sx, p.samples[0].y * sy);
      for (var i = 1; i < p.samples.length; i += 2) c.lineTo(p.samples[i].x * sx, p.samples[i].y * sy);
      c.strokeStyle = 'rgba(120,225,255,0.28)';
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.stroke();
      c.strokeStyle = 'rgba(160,245,255,0.55)';
      c.lineWidth = 1.2;
      c.stroke();
    });

    /* bushes */
    c.fillStyle = 'rgba(70,180,120,0.25)';
    CFG.bushes.forEach(function (b) {
      c.beginPath();
      c.ellipse(b.x * sx, b.y * sy, Math.max(2, b.rx * sx), Math.max(1.5, b.ry * sy), 0, 0, U.TAU);
      c.fill();
    });

    /* bases */
    c.fillStyle = '#57e8ff';
    c.beginPath(); c.arc(CFG.nexus.x * sx, CFG.nexus.y * sy, 5, 0, U.TAU); c.fill();
    c.fillStyle = run.portalSealed ? '#7a5a9a' : '#c07bff';
    c.beginPath(); c.arc(CFG.portal.x * sx, CFG.portal.y * sy, 5, 0, U.TAU); c.fill();

    /* pads */
    run.pads.forEach(function (pad) {
      c.fillStyle = pad.type ? '#57e8ff' : 'rgba(120,240,255,0.35)';
      c.strokeStyle = 'rgba(120,240,255,0.6)';
      c.lineWidth = 1;
      c.beginPath(); c.arc(pad.x * sx, pad.y * sy, 3.4, 0, U.TAU); c.fill(); c.stroke();
    });

    /* entities */
    for (var i = 0; i < run.ents.length; i++) {
      var e = run.ents[i];
      if (e.dead || e.hp <= 0) continue;
      if (e.kind === 'tower') {
        c.fillStyle = '#ff5f8a';
        c.fillRect(e.x * sx - 3, e.y * sy - 3, 6, 6);
      } else if (e.kind === 'minion' || e.kind === 'cannon') {
        c.fillStyle = e.team === 'ally' ? 'rgba(120,230,255,0.85)' : 'rgba(255,110,140,0.85)';
        c.fillRect(e.x * sx - 1.2, e.y * sy - 1.2, 2.4, 2.4);
      } else if (e.kind === 'captain') {
        c.strokeStyle = '#ff5f8a'; c.lineWidth = 2;
        c.beginPath(); c.arc(e.x * sx, e.y * sy, 4, 0, U.TAU); c.stroke();
      } else if (e.kind === 'boss') {
        c.fillStyle = '#ff9d3d';
        c.beginPath(); c.arc(e.x * sx, e.y * sy, 5, 0, U.TAU); c.fill();
        c.strokeStyle = 'rgba(255,157,61,0.5)'; c.lineWidth = 1;
        c.beginPath(); c.arc(e.x * sx, e.y * sy, 8, 0, U.TAU); c.stroke();
      }
    }

    /* hero */
    var ch = run.champ;
    if (ch && !ch.dead) {
      c.save();
      c.translate(ch.x * sx, ch.y * sy);
      c.rotate(Math.atan2(ch.facing.y, ch.facing.x) + Math.PI / 2);
      c.fillStyle = '#eafcff';
      c.beginPath();
      c.moveTo(0, -6); c.lineTo(4.6, 4); c.lineTo(0, 1.6); c.lineTo(-4.6, 4);
      c.closePath(); c.fill();
      c.strokeStyle = '#57e8ff'; c.lineWidth = 1.2; c.stroke();
      c.restore();
    }

    /* camera window */
    var vw = (R.W / R.cam.zoom) * sx, vh = (R.H / R.cam.zoom) * sy;
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 1;
    c.strokeRect(R.cam.x * sx - vw / 2, R.cam.y * sy - vh / 2, vw, vh);
  };

  R.inView = function (x, y, pad) {
    var halfW = R.W / (2 * R.cam.zoom) + (pad || 0);
    var halfH = R.H / (2 * R.cam.zoom) + (pad || 0);
    return Math.abs(x - R.cam.x) < halfW && Math.abs(y - R.cam.y) < halfH;
  };

  
export default R;
