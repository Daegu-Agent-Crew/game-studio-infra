import {
  ARENA_PAD,
  LAVA_R,
  WORLD_H,
  WORLD_W,
  getCorners,
  getSelectedCard,
  type DiscUnit,
  type MatchState,
} from '../core/state';

let fxSeed = 0x13572468;
function fxRand(): number {
  fxSeed = (Math.imul(fxSeed, 1664525) + 1013904223) >>> 0;
  return fxSeed / 4294967296;
}

interface Ember {
  cornerIdx: number;
  angle: number;
  dist: number;
  speed: number;
  size: number;
  phase: number;
}

interface Particle {
  x: number; y: number; vx: number; vy: number; r: number; color: string; t: number; life: number; smoke?: boolean;
}

interface VoidRock {
  x: number;
  y: number;
  r: number;
  pts: Array<[number, number]>;
}

export interface CanvasRenderer {
  resize(): void;
  screenToWorld(sx: number, sy: number): { x: number; y: number };
  draw(m: MatchState, aim: { x: number; y: number } | null): void;
  getDrawCalls(): number;
}

export function createCanvasRenderer(canvas: HTMLCanvasElement): CanvasRenderer {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  let w = 1280;
  let h = 720;
  let dpr = 1;
  let boardW = 920;
  let boardH = 520;
  let centerX = 640;
  let topY = 70;
  let drawCalls = 0;
  let bgCache: HTMLCanvasElement | null = null;
  let bgW = 0;
  let bgH = 0;
  let lastTime = 0;
  const particles: Particle[] = [];
  const seenFx = new WeakSet<object>();

  const embers: Ember[] = Array.from({ length: 36 }, (_, i) => ({
    cornerIdx: i % 4,
    angle: fxRand() * Math.PI * 2,
    dist: 0.1 + fxRand() * 0.8,
    speed: 0.35 + fxRand() * 0.55,
    size: 1.8 + fxRand() * 2.8,
    phase: fxRand() * Math.PI * 2,
  }));

  const voidRocks: VoidRock[] = Array.from({ length: 18 }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const rx = side < 0 ? 0.03 + fxRand() * 0.1 : 0.87 + fxRand() * 0.1;
    const ry = 0.08 + fxRand() * 0.84;
    const r = 10 + fxRand() * 22;
    const pts: Array<[number, number]> = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const rad = r * (0.65 + fxRand() * 0.45);
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    return { x: rx, y: ry, r, pts };
  });

  function perspScale(v: number): number {
    return 0.84 + 0.2 * v;
  }

  function proj(wx: number, wy: number, wz = 0): { x: number; y: number; s: number } {
    const u = (wx - WORLD_W / 2) / (WORLD_W / 2);
    const v = wy / WORLD_H;
    const s = perspScale(v);
    const x = centerX + u * (boardW / 2) * s;
    const y = topY + v * boardH - wz * (boardW / WORLD_W) * s;
    return { x, y, s };
  }

  function screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const v = Math.max(0, Math.min(1, (sy - topY) / boardH));
    const s = perspScale(v);
    const u = (sx - centerX) / ((boardW / 2) * s);
    return {
      x: WORLD_W / 2 + u * (WORLD_W / 2),
      y: v * WORLD_H,
    };
  }

  function traceLine(c: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
    c.beginPath();
    pts.forEach(([wx, wy], idx) => {
      const p = proj(wx, wy);
      if (idx === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    });
    c.stroke();
    const last = proj(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    c.beginPath();
    c.arc(last.x, last.y, 3.2 * last.s, 0, Math.PI * 2);
    c.fill();
  }

  function buildBackgroundCache(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    const c = cv.getContext('2d')!;
    c.scale(dpr, dpr);

    // Deep space / abyss background
    const bgGrad = c.createRadialGradient(centerX, topY + boardH * 0.5, 40, centerX, topY + boardH * 0.5, Math.max(w, h) * 0.75);
    bgGrad.addColorStop(0, '#0c1924');
    bgGrad.addColorStop(0.55, '#060c12');
    bgGrad.addColorStop(1, '#020508');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, w, h);

    // Floating dark rock chunks in outer void
    for (const rk of voidRocks) {
      c.save();
      c.translate(rk.x * w, rk.y * h);
      c.fillStyle = '#0e1720';
      c.strokeStyle = '#1b2b38';
      c.lineWidth = 1.5;
      c.beginPath();
      rk.pts.forEach(([px, py], i) => {
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      });
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }

    // 3D Stone Platform Extrusion (bottom & side thickness)
    const tl = proj(0, 0);
    const tr = proj(WORLD_W, 0);
    const br = proj(WORLD_W, WORLD_H);
    const bl = proj(0, WORLD_H);
    const slabDepth = Math.max(22, boardH * 0.065);

    // Drop shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.72)';
    c.beginPath();
    c.moveTo(bl.x - 16, bl.y + slabDepth + 24);
    c.lineTo(br.x + 16, br.y + slabDepth + 24);
    c.lineTo(tr.x + 22, tr.y + 16);
    c.lineTo(tl.x - 22, tl.y + 16);
    c.closePath();
    c.fill();

    // Front extruded stone face
    const frontGrad = c.createLinearGradient(0, bl.y, 0, bl.y + slabDepth);
    frontGrad.addColorStop(0, '#1e2c38');
    frontGrad.addColorStop(1, '#0c131a');
    c.fillStyle = frontGrad;
    c.beginPath();
    c.moveTo(bl.x, bl.y);
    c.lineTo(br.x, br.y);
    c.lineTo(br.x, br.y + slabDepth);
    c.lineTo(bl.x, bl.y + slabDepth);
    c.closePath();
    c.fill();
    c.strokeStyle = '#2d4152';
    c.lineWidth = 1.5;
    c.stroke();

    // Outer stone platform top
    c.fillStyle = '#16232e';
    c.beginPath();
    c.moveTo(tl.x, tl.y);
    c.lineTo(tr.x, tr.y);
    c.lineTo(br.x, br.y);
    c.lineTo(bl.x, bl.y);
    c.closePath();
    c.fill();
    c.strokeStyle = '#2a4154';
    c.lineWidth = 2.5;
    c.stroke();

    // Inner playable arena floor (recessed dark slate)
    const atl = proj(ARENA_PAD, ARENA_PAD);
    const atr = proj(WORLD_W - ARENA_PAD, ARENA_PAD);
    const abr = proj(WORLD_W - ARENA_PAD, WORLD_H - ARENA_PAD);
    const abl = proj(ARENA_PAD, WORLD_H - ARENA_PAD);

    const floorGrad = c.createRadialGradient(centerX, topY + boardH * 0.48, 30, centerX, topY + boardH * 0.48, boardW * 0.56);
    floorGrad.addColorStop(0, '#162b3b');
    floorGrad.addColorStop(0.55, '#0d1924');
    floorGrad.addColorStop(1, '#070f17');
    c.fillStyle = floorGrad;
    c.beginPath();
    c.moveTo(atl.x, atl.y);
    c.lineTo(atr.x, atr.y);
    c.lineTo(abr.x, abr.y);
    c.lineTo(abl.x, abl.y);
    c.closePath();
    c.fill();

    // Subtle stone panel seams on floor
    c.strokeStyle = 'rgba(100, 210, 255, 0.06)';
    c.lineWidth = 1;
    for (let x = ARENA_PAD + 80; x < WORLD_W - ARENA_PAD; x += 80) {
      const p1 = proj(x, ARENA_PAD);
      const p2 = proj(x, WORLD_H - ARENA_PAD);
      c.beginPath();
      c.moveTo(p1.x, p1.y);
      c.lineTo(p2.x, p2.y);
      c.stroke();
    }

    // Glowing cyan PCB circuit traces radiating from central octagonal CPU
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    c.save();
    c.strokeStyle = 'rgba(72, 232, 255, 0.34)';
    c.fillStyle = 'rgba(110, 245, 255, 0.72)';
    c.lineWidth = 2;

    const busPaths: Array<Array<[number, number]>> = [
      [[cx - 58, cy - 22], [cx - 155, cy - 22], [cx - 210, cy - 77], [cx - 310, cy - 77]],
      [[cx - 58, cy - 6], [cx - 180, cy - 6], [cx - 235, cy - 42], [cx - 340, cy - 42]],
      [[cx - 58, cy + 10], [cx - 175, cy + 10], [cx - 235, cy + 48], [cx - 335, cy + 48]],
      [[cx - 58, cy + 26], [cx - 145, cy + 26], [cx - 205, cy + 88], [cx - 295, cy + 88]],
      [[cx + 58, cy - 22], [cx + 155, cy - 22], [cx + 210, cy - 77], [cx + 310, cy - 77]],
      [[cx + 58, cy - 6], [cx + 180, cy - 6], [cx + 235, cy - 42], [cx + 340, cy - 42]],
      [[cx + 58, cy + 10], [cx + 175, cy + 10], [cx + 235, cy + 48], [cx + 335, cy + 48]],
      [[cx + 58, cy + 26], [cx + 145, cy + 26], [cx + 205, cy + 88], [cx + 295, cy + 88]],
      [[cx - 26, cy - 58], [cx - 26, cy - 120], [cx - 88, cy - 182], [cx - 88, cy - 235]],
      [[cx + 26, cy - 58], [cx + 26, cy - 120], [cx + 88, cy - 182], [cx + 88, cy - 235]],
      [[cx - 26, cy + 58], [cx - 26, cy + 120], [cx - 88, cy + 182], [cx - 88, cy + 235]],
      [[cx + 26, cy + 58], [cx + 26, cy + 120], [cx + 88, cy + 182], [cx + 88, cy + 235]],
    ];
    for (const path of busPaths) traceLine(c, path);

    // Central octagonal CPU socket
    c.fillStyle = '#0c1c28';
    c.strokeStyle = 'rgba(87, 232, 255, 0.52)';
    c.lineWidth = 2.6;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const p = proj(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();

    // Inner glowing cyan arena rim
    c.strokeStyle = 'rgba(72, 224, 255, 0.42)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(atl.x, atl.y);
    c.lineTo(atr.x, atr.y);
    c.lineTo(abr.x, abr.y);
    c.lineTo(abl.x, abl.y);
    c.closePath();
    c.stroke();

    return cv;
  }

  function resize(): void {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const maxBW = Math.min(w * 0.86, 1140);
    const maxBH = Math.min(h * 0.72, 680);
    const aspect = WORLD_W / WORLD_H;
    if (maxBW / maxBH > aspect) {
      boardH = maxBH;
      boardW = maxBH * aspect;
    } else {
      boardW = maxBW;
      boardH = maxBW / aspect;
    }
    centerX = w / 2;
    topY = (h - boardH) * 0.43;

    bgW = w;
    bgH = h;
    bgCache = buildBackgroundCache();
  }

  function drawLavaCorners(time: number): void {
    const corners = getCorners();
    const pulse = 0.88 + Math.sin(time * 3.4) * 0.12;

    corners.forEach((cr, idx) => {
      const p = proj(cr.x, cr.y);
      const rx = (LAVA_R + 18) * (boardW / WORLD_W) * p.s;
      const ry = (LAVA_R + 18) * (boardH / WORLD_H) * p.s;

      // Warm orange light spill onto nearby dark floor
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const spill = ctx.createRadialGradient(p.x, p.y, rx * 0.3, p.x, p.y, rx * 1.85);
      spill.addColorStop(0, `rgba(255, 130, 30, ${0.28 * pulse})`);
      spill.addColorStop(1, 'rgba(255, 60, 0, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * 1.85, ry * 1.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Clip to recessed corner chamber
      ctx.save();
      const atl = proj(ARENA_PAD, ARENA_PAD);
      const abr = proj(WORLD_W - ARENA_PAD, WORLD_H - ARENA_PAD);
      ctx.beginPath();
      ctx.rect(atl.x - 10, atl.y - 2, abr.x - atl.x + 20, abr.y - atl.y + 4);
      ctx.clip();

      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      const g = ctx.createRadialGradient(p.x, p.y, rx * 0.08, p.x, p.y, rx);
      g.addColorStop(0, '#fff9c4');
      g.addColorStop(0.35, `rgba(255, 165, 35, ${0.98 * pulse})`);
      g.addColorStop(0.75, 'rgba(230, 62, 10, 0.96)');
      g.addColorStop(1, 'rgba(65, 12, 4, 0.98)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - rx, p.y - ry, rx * 2, ry * 2);

      // Rising magma embers
      for (const em of embers) {
        if (em.cornerIdx !== idx) continue;
        const life = (time * em.speed + em.phase) % 1;
        const dist = em.dist * (0.35 + life * 0.6);
        const ex = p.x + Math.cos(em.angle + life * 0.4) * rx * dist;
        const ey = p.y + Math.sin(em.angle + life * 0.4) * ry * dist;
        ctx.fillStyle = `rgba(255, 240, 150, ${(1 - life) * 0.9})`;
        ctx.beginPath();
        ctx.arc(ex, ey, em.size * (1 - life * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }

      // Rocky glowing magma rim
      ctx.strokeStyle = 'rgba(255, 200, 90, 0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx - 2, ry - 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawCalls++;
    });
  }

  function drawUnit(u: DiscUnit, selected: boolean, time: number): void {
    if (u.dead) return;
    const isPlayer = u.team === 'player';
    const baseCol = isPlayer ? '#52f4ff' : '#ff4769';
    const p = proj(u.x, u.y, 4);
    const pr = u.r * (boardW / WORLD_W) * p.s;

    // Motion trail when dashing fast
    const spd = Math.hypot(u.vx, u.vy);
    if (spd > 110) {
      const nx = u.vx / spd;
      const ny = u.vy / spd;
      const tail = proj(u.x - nx * 85, u.y - ny * 85, 4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(p.x, p.y, tail.x, tail.y);
      grad.addColorStop(0, isPlayer ? 'rgba(82, 244, 255, 0.65)' : 'rgba(255, 71, 105, 0.72)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = pr * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tail.x, tail.y);
      ctx.stroke();
      ctx.restore();
    }

    // Floor glow puddle
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const floorG = ctx.createRadialGradient(p.x, p.y + 4, pr * 0.2, p.x, p.y + 4, pr * 1.9);
    floorG.addColorStop(0, isPlayer ? 'rgba(72, 235, 255, 0.34)' : 'rgba(255, 65, 95, 0.34)');
    floorG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = floorG;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4, pr * 1.9, pr * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);

    // Selection pulse ring
    if (selected) {
      const sr = pr + 8 + Math.sin(time * 6) * 2.5;
      ctx.strokeStyle = 'rgba(155, 250, 255, 0.92)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, sr, sr * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Double-ring glowing cyber disc
    ctx.shadowColor = baseCol;
    ctx.shadowBlur = u.hitFlash > 0 ? 28 : 14;
    ctx.fillStyle = u.hitFlash > 0 ? '#ffffff' : isPlayer ? '#07222e' : '#2d0812';
    ctx.beginPath();
    ctx.ellipse(0, 0, pr, pr * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = baseCol;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner wing/chevron crest (matching video emblem)
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -pr * 0.48);
    ctx.lineTo(pr * 0.44, pr * 0.32);
    ctx.lineTo(0, pr * 0.12);
    ctx.lineTo(-pr * 0.44, pr * 0.32);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -pr * 0.08, 3 * p.s, 0, Math.PI * 2);
    ctx.fill();

    // Clean HP arc around disc (only shows partial if damaged)
    const hpRatio = Math.max(0, u.hp / u.maxHp);
    if (hpRatio < 0.99) {
      ctx.strokeStyle = isPlayer ? '#9cf8ff' : '#ff9eb0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr + 4.5, (pr + 4.5) * 0.88, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
      ctx.stroke();
    }

    // Shield arc
    if (u.shield > 0) {
      ctx.strokeStyle = 'rgba(190, 252, 255, 0.95)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 0, pr + 7.5, (pr + 7.5) * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
    drawCalls++;
  }

  function drawAimPreview(m: MatchState, aim: { x: number; y: number }): void {
    if (m.phase !== 'player') return;
    const unit = m.units.find((u) => u.id === m.selectedUnitId && !u.dead);
    if (!unit) return;
    const card = getSelectedCard(m);
    if (card && card.needsTarget === 'self') {
      const p = proj(unit.x, unit.y);
      const r = (card.kind === 'pulse' ? 175 : 46) * (boardW / WORLD_W) * p.s;
      ctx.save();
      ctx.strokeStyle = 'rgba(87, 232, 255, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (!card && m.freeDashLeft <= 0) return;

    const dx = aim.x - unit.x;
    const dy = aim.y - unit.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    const minX = ARENA_PAD + unit.r;
    const maxX = WORLD_W - ARENA_PAD - unit.r;
    const minY = ARENA_PAD + unit.r;
    const maxY = WORLD_H - ARENA_PAD - unit.r;

    let tHit = Math.min(len, 520);
    let bounceNx = 0;
    let bounceNy = 0;
    if (nx < -0.001) {
      const tx = (minX - unit.x) / nx;
      if (tx < tHit) { tHit = tx; bounceNx = -nx; bounceNy = ny; }
    } else if (nx > 0.001) {
      const tx = (maxX - unit.x) / nx;
      if (tx < tHit) { tHit = tx; bounceNx = -nx; bounceNy = ny; }
    }
    if (ny < -0.001) {
      const ty = (minY - unit.y) / ny;
      if (ty < tHit) { tHit = ty; bounceNx = nx; bounceNy = -ny; }
    } else if (ny > 0.001) {
      const ty = (maxY - unit.y) / ny;
      if (ty < tHit) { tHit = ty; bounceNx = nx; bounceNy = -ny; }
    }

    const p0 = proj(unit.x, unit.y, 6);
    const p1 = proj(unit.x + nx * tHit, unit.y + ny * tHit, 6);

    ctx.save();
    ctx.strokeStyle = 'rgba(240, 252, 255, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -m.time * 48;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);

    let tipFrom = p0;
    let tipTo = p1;
    if ((!card || card.kind === 'dash') && (bounceNx !== 0 || bounceNy !== 0)) {
      const p2 = proj(unit.x + nx * tHit + bounceNx * 190, unit.y + ny * tHit + bounceNy * 190, 6);
      ctx.lineTo(p2.x, p2.y);
      tipFrom = p1;
      tipTo = p2;
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Sharp arrowhead at tip
    const ang = Math.atan2(tipTo.y - tipFrom.y, tipTo.x - tipFrom.x);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(tipTo.x, tipTo.y);
    ctx.lineTo(tipTo.x - Math.cos(ang - 0.45) * 14, tipTo.y - Math.sin(ang - 0.45) * 14);
    ctx.lineTo(tipTo.x - Math.cos(ang + 0.45) * 14, tipTo.y - Math.sin(ang + 0.45) * 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawCalls++;
  }

  function spawnBurst(x: number, y: number, count: number, color: string, speed: number, life: number, smoke = false): void {
    for (let i = 0; i < count; i++) {
      const a = fxRand() * Math.PI * 2;
      const sp = speed * (0.35 + fxRand() * 0.85);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: smoke ? 8 + fxRand() * 12 : 2 + fxRand() * 3.5, color, t: 0, life: life * (0.6 + fxRand() * 0.6), smoke });
    }
  }

  function draw(m: MatchState, aim: { x: number; y: number } | null): void {
    const dt = Math.max(0, Math.min(0.05, m.time - lastTime));
    lastTime = m.time;
    for (const f of m.fx) {
      if (!seenFx.has(f)) {
        seenFx.add(f);
        if (f.kind === 'lava') {
          spawnBurst(f.x, f.y, 28, '#ffae38', 360, 0.75, false);
          spawnBurst(f.x, f.y, 10, 'rgba(255,120,40,0.55)', 140, 0.9, true);
        } else if (f.kind === 'ring') {
          spawnBurst(f.x, f.y, 16, f.color, 260, 0.45, false);
          spawnBurst(f.x, f.y, 5, 'rgba(180,220,255,0.35)', 90, 0.55, true);
        } else if (f.kind === 'spark') {
          spawnBurst(f.x, f.y, 10, f.color, 220, 0.32, false);
        }
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      if (pt.t >= pt.life) particles.splice(i, 1);
    }
    drawCalls = 1;
    if (!bgCache || bgW !== w || bgH !== h) resize();

    ctx.save();
    ctx.scale(dpr, dpr);

    const sx = m.shake > 0 ? (fxRand() - 0.5) * m.shake : 0;
    const sy = m.shake > 0 ? (fxRand() - 0.5) * m.shake : 0;
    ctx.translate(sx, sy);

    if (bgCache) ctx.drawImage(bgCache, 0, 0, w, h);
    drawLavaCorners(m.time);

    // Scorch splatters on floor
    for (const f of m.fx) {
      if (f.kind !== 'scorch') continue;
      const p = proj(f.x, f.y);
      const r = f.r * (boardW / WORLD_W) * p.s;
      const alpha = Math.max(0, 1 - f.t / f.life) * 0.62;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (aim) {
      drawAimPreview(m, aim);
      if (m.phase === 'player') {
        const lock = m.units.find((u) => u.team === 'ai' && !u.dead && Math.hypot(u.x - aim.x, u.y - aim.y) <= u.r + 22);
        if (lock) {
          const lp = proj(lock.x, lock.y, 6);
          const lr = (lock.r + 13) * (boardW / WORLD_W) * lp.s;
          ctx.save();
          ctx.translate(lp.x, lp.y);
          ctx.rotate(m.time * 2.2);
          ctx.strokeStyle = '#ffcf4d';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, lr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Depth-sorted units
    const sorted = m.units.slice().sort((a, b) => a.y - b.y);
    for (const u of sorted) {
      drawUnit(u, u.id === m.selectedUnitId && m.phase === 'player', m.time);
    }

    // Projectiles with bright cyan tail
    for (const pr of m.projectiles) {
      const p = proj(pr.x, pr.y, 8);
      const spd = Math.hypot(pr.vx, pr.vy) || 1;
      const tail = proj(pr.x - (pr.vx / spd) * 72, pr.y - (pr.vy / spd) * 72, 8);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tailGrad = ctx.createLinearGradient(p.x, p.y, tail.x, tail.y);
      tailGrad.addColorStop(0, '#e0fdff');
      tailGrad.addColorStop(1, 'rgba(87, 232, 255, 0)');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = pr.r * 1.5 * p.s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tail.x, tail.y);
      ctx.stroke();

      ctx.shadowColor = '#57e8ff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr.r * p.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCalls++;
    }

    // Impact shockwaves, sparks & lightning chains
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of m.fx) {
      if (f.kind === 'scorch') continue;
      const p = f.t / f.life;
      const alpha = Math.max(0, 1 - p);
      const pos = proj(f.x, f.y, 8);
      const r = f.r * (boardW / WORLD_W) * pos.s;
      ctx.globalAlpha = alpha;
      if (f.kind === 'ring' || f.kind === 'lava' || f.kind === 'spark') {
        if (f.kind === 'ring' || f.kind === 'lava') {
          const sg = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, r * (0.35 + p * 0.65));
          sg.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
          sg.addColorStop(0.5, f.color);
          sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * (0.35 + p * 0.65), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.kind === 'lava' ? 6 * (1 - p) : 3.5 * (1 - p);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r * (0.3 + p * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'chain' && f.x2 !== undefined && f.y2 !== undefined) {
        const pos2 = proj(f.x2, f.y2, 8);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        const mx = (pos.x + pos2.x) / 2 + (fxRand() - 0.5) * 26;
        const my = (pos.y + pos2.y) / 2 + (fxRand() - 0.5) * 26;
        ctx.lineTo(mx, my);
        ctx.lineTo(pos2.x, pos2.y);
        ctx.stroke();
      } else if (f.kind === 'beam' && f.x2 !== undefined && f.y2 !== undefined) {
        const pos2 = proj(f.x2, f.y2, 8);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.r * (1 - p) * pos.s;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos2.x, pos2.y);
        ctx.stroke();
      }
      drawCalls++;
    }
    ctx.restore();

    // Bold floating damage numbers
    for (const t of m.texts) {
      const p = t.t / t.life;
      const alpha = Math.max(0, 1 - p * p);
      const pop = t.t < 0.12 ? 0.75 + (t.t / 0.12) * 0.45 : 1;
      const pos = proj(t.x, t.y, 18);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = t.big ? '900 28px system-ui, sans-serif' : '900 21px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.lineWidth = 5;
      ctx.strokeText(t.str, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  resize();
  return {
    resize,
    screenToWorld,
    draw,
    getDrawCalls: () => drawCalls,
  };
}
