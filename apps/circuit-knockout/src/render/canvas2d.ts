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

const TRACE_DIRS: Array<[number, number]> = [
  [-1, -0.55], [-1, -0.18], [-1, 0.18], [-1, 0.55],
  [1, -0.55], [1, -0.18], [1, 0.18], [1, 0.55],
  [-0.4, -1], [0.4, -1], [-0.4, 1], [0.4, 1],
];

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
  let scale = 1;
  let offX = 0;
  let offY = 0;
  let drawCalls = 0;
  let boardCache: HTMLCanvasElement | null = null;

  const embers: Ember[] = Array.from({ length: 28 }, (_, i) => ({
    cornerIdx: i % 4,
    angle: fxRand() * Math.PI * 2,
    dist: 0.15 + fxRand() * 0.78,
    speed: 0.35 + fxRand() * 0.55,
    size: 1.8 + fxRand() * 2.6,
    phase: fxRand() * Math.PI * 2,
  }));

  function buildBoardCache(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = WORLD_W;
    cv.height = WORLD_H;
    const c = cv.getContext('2d')!;

    // Outer dark stone abyss
    c.fillStyle = '#050a0f';
    c.fillRect(0, 0, WORLD_W, WORLD_H);

    // Outer stone bevelled blocks
    c.fillStyle = '#121d27';
    c.fillRect(10, 10, WORLD_W - 20, WORLD_H - 20);
    c.strokeStyle = '#1e303f';
    c.lineWidth = 2;
    for (let x = 24; x < WORLD_W - 24; x += 68) {
      c.strokeRect(x, 12, 64, 24);
      c.strokeRect(x, WORLD_H - 36, 64, 24);
    }
    for (let y = 24; y < WORLD_H - 24; y += 68) {
      c.strokeRect(12, y, 24, 64);
      c.strokeRect(WORLD_W - 36, y, 24, 64);
    }

    // Arena floor with deep radial vignette
    const grad = c.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 40, WORLD_W / 2, WORLD_H / 2, 620);
    grad.addColorStop(0, '#132636');
    grad.addColorStop(0.6, '#0b1620');
    grad.addColorStop(1, '#060c12');
    c.fillStyle = grad;
    c.fillRect(ARENA_PAD, ARENA_PAD, WORLD_W - ARENA_PAD * 2, WORLD_H - ARENA_PAD * 2);

    // Fine tactical grid
    c.strokeStyle = 'rgba(74, 210, 255, 0.055)';
    c.lineWidth = 1;
    for (let x = ARENA_PAD; x <= WORLD_W - ARENA_PAD; x += 40) {
      c.beginPath();
      c.moveTo(x, ARENA_PAD);
      c.lineTo(x, WORLD_H - ARENA_PAD);
      c.stroke();
    }
    for (let y = ARENA_PAD; y <= WORLD_H - ARENA_PAD; y += 40) {
      c.beginPath();
      c.moveTo(ARENA_PAD, y);
      c.lineTo(WORLD_W - ARENA_PAD, y);
      c.stroke();
    }

    // Glowing CPU circuit traces radiating from center
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    c.save();
    c.strokeStyle = 'rgba(65, 225, 255, 0.25)';
    c.lineWidth = 2.4;
    for (const [dx, dy] of TRACE_DIRS) {
      c.beginPath();
      c.moveTo(cx + dx * 52, cy + dy * 52);
      const midX = cx + dx * 160;
      const midY = cy + dy * 130;
      const endX = midX + dx * 155;
      const endY = midY + (Math.abs(dy) < 0.3 ? 0 : dy * 78);
      c.lineTo(midX, midY);
      c.lineTo(endX, endY);
      c.stroke();

      c.fillStyle = 'rgba(95, 240, 255, 0.6)';
      c.beginPath();
      c.arc(endX, endY, 3.2, 0, Math.PI * 2);
      c.fill();
    }

    // Central octagonal CPU chip with inner circuit rings
    c.fillStyle = '#0b1823';
    c.strokeStyle = 'rgba(87, 232, 255, 0.55)';
    c.lineWidth = 2.6;
    c.beginPath();
    const octR = 56;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = cx + Math.cos(a) * octR;
      const py = cy + Math.sin(a) * octR;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.stroke();

    c.strokeStyle = 'rgba(87, 232, 255, 0.22)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(cx, cy, 34, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    // Arena border walls with neon trim
    c.strokeStyle = '#1b3444';
    c.lineWidth = 10;
    c.strokeRect(ARENA_PAD, ARENA_PAD, WORLD_W - ARENA_PAD * 2, WORLD_H - ARENA_PAD * 2);
    c.strokeStyle = 'rgba(87, 232, 255, 0.42)';
    c.lineWidth = 1.6;
    c.strokeRect(ARENA_PAD + 4, ARENA_PAD + 4, WORLD_W - (ARENA_PAD + 4) * 2, WORLD_H - (ARENA_PAD + 4) * 2);

    return cv;
  }

  function resize(): void {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min((w - 24) / WORLD_W, (h - 90) / WORLD_H);
    offX = (w - WORLD_W * scale) / 2;
    offY = (h - WORLD_H * scale) / 2 - 14;
    if (!boardCache) boardCache = buildBoardCache();
  }

  function screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - offX) / scale,
      y: (sy - offY) / scale,
    };
  }

  function drawCircuitPulses(time: number): void {
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < TRACE_DIRS.length; i++) {
      const [dx, dy] = TRACE_DIRS[i];
      const p = (time * 0.55 + i * 0.17) % 1;
      const sx = cx + dx * 52;
      const sy = cy + dy * 52;
      const mx = cx + dx * 160;
      const my = cy + dy * 130;
      const ex = mx + dx * 155;
      const ey = my + (Math.abs(dy) < 0.3 ? 0 : dy * 78);

      const px = p < 0.5 ? sx + (mx - sx) * (p * 2) : mx + (ex - mx) * ((p - 0.5) * 2);
      const py = p < 0.5 ? sy + (my - sy) * (p * 2) : my + (ey - my) * ((p - 0.5) * 2);
      ctx.fillStyle = 'rgba(110, 245, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawCalls++;
  }

  function drawLavaCorners(time: number): void {
    const corners = getCorners();
    const pulse = 0.88 + Math.sin(time * 3.5) * 0.12;
    corners.forEach((cr, idx) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, LAVA_R, 0, Math.PI * 2);
      ctx.clip();

      const g = ctx.createRadialGradient(cr.x, cr.y, 12, cr.x, cr.y, LAVA_R);
      g.addColorStop(0, '#fff7b2');
      g.addColorStop(0.38, `rgba(255, 148, 30, ${0.96 * pulse})`);
      g.addColorStop(0.76, 'rgba(226, 56, 10, 0.94)');
      g.addColorStop(1, 'rgba(72, 12, 4, 0.96)');
      ctx.fillStyle = g;
      ctx.fillRect(cr.x - LAVA_R, cr.y - LAVA_R, LAVA_R * 2, LAVA_R * 2);

      // Rising magma embers
      for (const em of embers) {
        if (em.cornerIdx !== idx) continue;
        const life = (time * em.speed + em.phase) % 1;
        const r = em.dist * LAVA_R * (0.4 + life * 0.55);
        const ex = cr.x + Math.cos(em.angle + life * 0.4) * r;
        const ey = cr.y + Math.sin(em.angle + life * 0.4) * r;
        ctx.fillStyle = `rgba(255, 235, 140, ${(1 - life) * 0.85})`;
        ctx.beginPath();
        ctx.arc(ex, ey, em.size * (1 - life * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      // Magma rim glow + dark stone frame
      ctx.strokeStyle = 'rgba(255, 210, 105, 0.85)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, LAVA_R - 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawCalls++;
    });
  }

  function drawUnit(u: DiscUnit, selected: boolean, time: number): void {
    if (u.dead) return;
    const isPlayer = u.team === 'player';
    const baseCol = isPlayer ? '#4af2ff' : '#ff4769';
    const darkCol = isPlayer ? '#0a2b38' : '#350b16';

    // Motion trail when dashing fast
    const spd = Math.hypot(u.vx, u.vy);
    if (spd > 110) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const nx = u.vx / spd;
      const ny = u.vy / spd;
      const grad = ctx.createLinearGradient(u.x, u.y, u.x - nx * 70, u.y - ny * 70);
      grad.addColorStop(0, isPlayer ? 'rgba(74, 242, 255, 0.55)' : 'rgba(255, 71, 105, 0.65)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = u.r * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(u.x - nx * 70, u.y - ny * 70);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(u.x, u.y);

    if (selected) {
      const pr = u.r + 10 + Math.sin(time * 6) * 2.5;
      ctx.strokeStyle = 'rgba(130, 248, 255, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowColor = baseCol;
    ctx.shadowBlur = u.hitFlash > 0 ? 28 : 16;
    ctx.fillStyle = u.hitFlash > 0 ? '#ffffff' : darkCol;
    ctx.beginPath();
    ctx.arc(0, 0, u.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 3.2;
    ctx.strokeStyle = baseCol;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner faction crest
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
      const px = Math.cos(a) * (u.r * 0.52);
      const py = Math.sin(a) * (u.r * 0.52);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = baseCol;
    ctx.fill();

    // HP ring arc
    const hpRatio = Math.max(0, u.hp / u.maxHp);
    ctx.strokeStyle = isPlayer ? '#7ff7ff' : '#ff8ca1';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, u.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
    ctx.stroke();

    // Shield ring
    if (u.shield > 0) {
      ctx.strokeStyle = 'rgba(180, 252, 255, 0.95)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, u.r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#e6f4fa';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(u.hp), 0, u.r + 18);

    ctx.restore();
    drawCalls++;
  }

  function drawAimPreview(m: MatchState, aim: { x: number; y: number }): void {
    if (m.phase !== 'player') return;
    const unit = m.units.find((u) => u.id === m.selectedUnitId && !u.dead);
    if (!unit) return;
    const card = getSelectedCard(m);
    if (card && card.needsTarget === 'self') {
      ctx.save();
      ctx.strokeStyle = 'rgba(87, 232, 255, 0.5)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(unit.x, unit.y, card.kind === 'pulse' ? 175 : 46, 0, Math.PI * 2);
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

    let tHit = 480;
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

    const hx = unit.x + nx * tHit;
    const hy = unit.y + ny * tHit;

    ctx.save();
    ctx.strokeStyle = 'rgba(235, 252, 255, 0.85)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -m.time * 42;
    ctx.beginPath();
    ctx.moveTo(unit.x, unit.y);
    ctx.lineTo(hx, hy);
    if ((!card || card.kind === 'dash') && (bounceNx !== 0 || bounceNy !== 0)) {
      ctx.lineTo(hx + bounceNx * 190, hy + bounceNy * 190);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawCalls++;
  }

  function draw(m: MatchState, aim: { x: number; y: number } | null): void {
    drawCalls = 1;
    if (!boardCache) boardCache = buildBoardCache();

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#04090e';
    ctx.fillRect(0, 0, w, h);

    const sx = m.shake > 0 ? (fxRand() - 0.5) * m.shake : 0;
    const sy = m.shake > 0 ? (fxRand() - 0.5) * m.shake : 0;
    ctx.translate(offX + sx, offY + sy);
    ctx.scale(scale, scale);

    ctx.drawImage(boardCache, 0, 0);
    drawCircuitPulses(m.time);
    drawLavaCorners(m.time);

    // Scorch marks
    for (const f of m.fx) {
      if (f.kind !== 'scorch') continue;
      const alpha = Math.max(0, 1 - f.t / f.life) * 0.55;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (aim) drawAimPreview(m, aim);

    for (const u of m.units) {
      drawUnit(u, u.id === m.selectedUnitId && m.phase === 'player', m.time);
    }

    // Projectiles with glowing tail
    for (const pr of m.projectiles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const spd = Math.hypot(pr.vx, pr.vy) || 1;
      const nx = pr.vx / spd;
      const ny = pr.vy / spd;
      const tailGrad = ctx.createLinearGradient(pr.x, pr.y, pr.x - nx * 58, pr.y - ny * 58);
      tailGrad.addColorStop(0, '#c8fbff');
      tailGrad.addColorStop(1, 'rgba(87, 232, 255, 0)');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = pr.r * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - nx * 58, pr.y - ny * 58);
      ctx.stroke();

      ctx.shadowColor = '#57e8ff';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCalls++;
    }

    // Active VFX
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of m.fx) {
      if (f.kind === 'scorch') continue;
      const p = f.t / f.life;
      const alpha = Math.max(0, 1 - p);
      ctx.globalAlpha = alpha;
      if (f.kind === 'ring' || f.kind === 'lava' || f.kind === 'spark') {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.kind === 'lava' ? 7 * (1 - p) : 4 * (1 - p);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.28 + p * 0.72), 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'chain' && f.x2 !== undefined && f.y2 !== undefined) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        const mx = (f.x + f.x2) / 2 + (fxRand() - 0.5) * 28;
        const my = (f.y + f.y2) / 2 + (fxRand() - 0.5) * 28;
        ctx.lineTo(mx, my);
        ctx.lineTo(f.x2, f.y2);
        ctx.stroke();
      } else if (f.kind === 'beam' && f.x2 !== undefined && f.y2 !== undefined) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.r * (1 - p);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x2, f.y2);
        ctx.stroke();
      }
      drawCalls++;
    }
    ctx.restore();

    // Floating damage numbers with pop-in scale
    for (const t of m.texts) {
      const p = t.t / t.life;
      const alpha = Math.max(0, 1 - p * p);
      const pop = t.t < 0.12 ? 0.7 + (t.t / 0.12) * 0.45 : 1;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = t.big ? '900 26px system-ui, sans-serif' : '800 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4.5;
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
