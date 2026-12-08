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

  function buildBoardCache(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = WORLD_W;
    cv.height = WORLD_H;
    const c = cv.getContext('2d')!;

    // Outer dark stone frame
    c.fillStyle = '#060c12';
    c.fillRect(0, 0, WORLD_W, WORLD_H);

    // Arena floor
    const grad = c.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 40, WORLD_W / 2, WORLD_H / 2, 620);
    grad.addColorStop(0, '#122230');
    grad.addColorStop(0.65, '#0b151e');
    grad.addColorStop(1, '#070e14');
    c.fillStyle = grad;
    c.fillRect(ARENA_PAD, ARENA_PAD, WORLD_W - ARENA_PAD * 2, WORLD_H - ARENA_PAD * 2);

    // Subtle hex/grid lines
    c.strokeStyle = 'rgba(74, 210, 255, 0.06)';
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
    c.strokeStyle = 'rgba(65, 225, 255, 0.28)';
    c.lineWidth = 2.2;
    const dirs = [
      [-1, -0.55], [-1, -0.18], [-1, 0.18], [-1, 0.55],
      [1, -0.55], [1, -0.18], [1, 0.18], [1, 0.55],
      [-0.4, -1], [0.4, -1], [-0.4, 1], [0.4, 1],
    ];
    for (const [dx, dy] of dirs) {
      c.beginPath();
      c.moveTo(cx + dx * 52, cy + dy * 52);
      const midX = cx + dx * 160;
      const midY = cy + dy * 130;
      c.lineTo(midX, midY);
      c.lineTo(midX + dx * 150, midY + (Math.abs(dy) < 0.3 ? 0 : dy * 75));
      c.stroke();

      c.fillStyle = 'rgba(95, 240, 255, 0.55)';
      c.beginPath();
      c.arc(midX + dx * 150, midY + (Math.abs(dy) < 0.3 ? 0 : dy * 75), 3, 0, Math.PI * 2);
      c.fill();
    }

    // Central octagonal CPU chip
    c.fillStyle = '#0c1924';
    c.strokeStyle = 'rgba(87, 232, 255, 0.48)';
    c.lineWidth = 2.5;
    c.beginPath();
    const octR = 54;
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
    c.restore();

    // Arena border walls
    c.strokeStyle = '#1f3b4d';
    c.lineWidth = 8;
    c.strokeRect(ARENA_PAD, ARENA_PAD, WORLD_W - ARENA_PAD * 2, WORLD_H - ARENA_PAD * 2);
    c.strokeStyle = 'rgba(87, 232, 255, 0.35)';
    c.lineWidth = 1.5;
    c.strokeRect(ARENA_PAD + 3, ARENA_PAD + 3, WORLD_W - (ARENA_PAD + 3) * 2, WORLD_H - (ARENA_PAD + 3) * 2);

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

  function drawLavaCorners(time: number): void {
    const corners = getCorners();
    const pulse = 0.88 + Math.sin(time * 3.5) * 0.12;
    for (const cr of corners) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, LAVA_R, 0, Math.PI * 2);
      ctx.clip();

      const g = ctx.createRadialGradient(cr.x, cr.y, 10, cr.x, cr.y, LAVA_R);
      g.addColorStop(0, '#fff29c');
      g.addColorStop(0.42, `rgba(255, 138, 28, ${0.95 * pulse})`);
      g.addColorStop(0.82, 'rgba(220, 52, 8, 0.92)');
      g.addColorStop(1, 'rgba(80, 14, 4, 0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(cr.x - LAVA_R, cr.y - LAVA_R, LAVA_R * 2, LAVA_R * 2);

      // Magma rim glow
      ctx.strokeStyle = 'rgba(255, 200, 90, 0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, LAVA_R - 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawCalls++;
    }
  }

  function drawUnit(u: DiscUnit, selected: boolean, time: number): void {
    if (u.dead) return;
    const isPlayer = u.team === 'player';
    const baseCol = isPlayer ? '#4af2ff' : '#ff4769';
    const darkCol = isPlayer ? '#0a2b38' : '#350b16';

    ctx.save();
    ctx.translate(u.x, u.y);

    // Selection pulse ring
    if (selected) {
      const pr = u.r + 9 + Math.sin(time * 6) * 2.5;
      ctx.strokeStyle = 'rgba(130, 248, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer neon glow
    ctx.shadowColor = baseCol;
    ctx.shadowBlur = u.hitFlash > 0 ? 26 : 14;
    ctx.fillStyle = u.hitFlash > 0 ? '#ffffff' : darkCol;
    ctx.beginPath();
    ctx.arc(0, 0, u.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 3.2;
    ctx.strokeStyle = baseCol;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner emblem
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.8;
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
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = baseCol;
    ctx.fill();

    // HP ring arc
    const hpRatio = Math.max(0, u.hp / u.maxHp);
    ctx.strokeStyle = isPlayer ? '#7ff7ff' : '#ff8ca1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, u.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
    ctx.stroke();

    // Shield ring
    if (u.shield > 0) {
      ctx.strokeStyle = 'rgba(180, 252, 255, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, u.r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // HP numeric label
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
      ctx.strokeStyle = 'rgba(87, 232, 255, 0.45)';
      ctx.lineWidth = 2;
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

    // Raycast to arena wall for bounce preview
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
    ctx.strokeStyle = 'rgba(230, 250, 255, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 7]);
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
    ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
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

    // Arena board + corner lava
    ctx.drawImage(boardCache, 0, 0);
    drawLavaCorners(m.time);

    // Scorch marks first
    for (const f of m.fx) {
      if (f.kind !== 'scorch') continue;
      const alpha = Math.max(0, 1 - f.t / f.life) * 0.55;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Aim trajectory
    if (aim) drawAimPreview(m, aim);

    // Units
    for (const u of m.units) {
      drawUnit(u, u.id === m.selectedUnitId && m.phase === 'player', m.time);
    }

    // Projectiles
    for (const pr of m.projectiles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = '#57e8ff';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#d4fbff';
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
        ctx.lineWidth = f.kind === 'lava' ? 6 * (1 - p) : 3.5 * (1 - p);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.3 + p * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'chain' && f.x2 !== undefined && f.y2 !== undefined) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3;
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

    // Floating damage numbers
    for (const t of m.texts) {
      const alpha = Math.max(0, 1 - t.t / t.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = t.big ? '900 26px system-ui, sans-serif' : '800 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 4;
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, t.x, t.y);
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
