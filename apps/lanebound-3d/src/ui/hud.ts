/** 젤다 톤 HUD — PR-G (스펙 §7)
 *  상단: 웨이브·CS·골드·품질 토글 · 하단: QWER 스킬바 + 쿨다운 원형 마스크 + B 귀환
 *  젤다 HUD 규칙: 화면 점유 2%(최대 5%), 가장자리 4% 안전 여백, 강조색 #83ad53 한 곳만, 등장 150-250ms 페이드 */
interface RunLike { wave: number; cs: number; gold: number; levelup?: boolean; champ: { level: number; hp: number; maxHp: number; cds: Record<string, number>; dead: boolean }; packs: number; }

export interface HUD {
  update(run: RunLike): void;
  toggleQuality(): 'high' | 'low';
  showPack(cb: (id: string) => void): void;
}

export function createHUD(): HUD {
  // 스타일 주입
  const style = document.createElement('style');
  style.textContent = `
    #lb-hud { position: fixed; inset: 0; pointer-events: none; font-family: sans-serif; z-index: 100; }
    #lb-top { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); display: flex; gap: 16px; align-items: center; color: #d9e4c9; font-size: 13px; background: rgba(74,72,67,0.22); border-radius: 8px; padding: 4px 12px; height: 34px; }
    #lb-top b { color: #ffd166; }
    #lb-bottom { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; align-items: flex-end; }
    .lb-skill { width: 44px; height: 44px; border-radius: 8px; background: rgba(20,24,42,0.85); border: 1px solid #2a3a5e; display: flex; align-items: center; justify-content: center; position: relative; color: #d9e4c9; font-size: 14px; font-weight: bold; transition: border-color 0.15s; }
    .lb-skill.ready { border-color: #83ad53; }
    .lb-skill.on-cd { border-color: #4a4843; }
    .lb-cd { position: absolute; inset: 0; background: rgba(0,0,0,0.6); border-radius: 8px; clip-path: inset(0 0 0 0); transition: clip-path 0.1s; }
    .lb-cd-text { position: absolute; bottom: 2px; right: 4px; font-size: 10px; color: #9fb4cc; }
    .lb-key { position: absolute; top: -16px; left: 4px; font-size: 10px; color: #9fb4cc; }
    #lb-b { background: rgba(20,24,42,0.85); border: 1px solid #2a3a5e; border-radius: 8px; width: 44px; height: 28px; color: #d9e4c9; font-size: 12px; display: flex; align-items: center; justify-content: center; }
    #lb-q-toggle { position: absolute; top: 8px; right: 12px; pointer-events: auto; cursor: pointer; color: #d9e4c9; font-size: 11px; background: rgba(74,72,67,0.22); border-radius: 6px; padding: 2px 8px; }
    #lb-level { position: absolute; bottom: 54px; left: calc(50% - 130px); color: #ffd166; font-size: 12px; font-weight: bold; }
    #lb-hpbar { position: absolute; bottom: 54px; left: 50%; transform: translateX(-50%); width: 200px; height: 4px; background: #4a4843; border-radius: 2px; }
    #lb-hpfill { height: 100%; background: #4ade80; border-radius: 2px; transition: width 0.3s; }
  `;
  document.head.appendChild(style);

  const hud = document.createElement('div');
  hud.id = 'lb-hud';
  hud.innerHTML = `
    <div id='lb-top'>
      <span>W <b id='lb-wave'>00</b></span>
      <span>CS <b id='lb-cs'>0</b></span>
      <span>Gold <b id='lb-gold'>0</b></span>
      <span> Packs <b id='lb-packs'>1</b></span>
    </div>
    <div id='lb-q-toggle'>q: high</div>
    <div id='lb-level'>Lv 1</div>
    <div id='lb-hpbar'><div id='lb-hpfill' style='width:100%'></div></div>
    <div id='lb-bottom'>
      <div class='lb-skill' id='lb-q'><span class='lb-key'>Q</span>➶<div class='lb-cd' id='lb-q-cd'></div><span class='lb-cd-text' id='lb-q-text'></span></div>
      <div class='lb-skill' id='lb-w'><span class='lb-key'>W</span>❉<div class='lb-cd' id='lb-w-cd'></div><span class='lb-cd-text' id='lb-w-text'></span></div>
      <div class='lb-skill' id='lb-e'><span class='lb-key'>E</span>»<div class='lb-cd' id='lb-e-cd'></div><span class='lb-cd-text' id='lb-e-text'></span></div>
      <div class='lb-skill' id='lb-r'><span class='lb-key'>R</span>☄<div class='lb-cd' id='lb-r-cd'></div><span class='lb-cd-text' id='lb-r-text'></span></div>
      <div id='lb-b'>B</div>
    </div>
  `;
  document.body.appendChild(hud);

  let quality: 'high' | 'low' = 'high';
  const qToggle = document.getElementById('lb-q-toggle')!;
  qToggle.addEventListener('click', () => {
    quality = quality === 'high' ? 'low' : 'high';
    qToggle.textContent = 'q: ' + quality;
  });

  const SKILL_KEYS = ['q', 'w', 'e', 'r'];
  const SKILL_CD_MAX: Record<string, number> = { q: 5.2, w: 9.5, e: 6.8, r: 52 };

  let lastUpdate = 0;
  function update(run: RunLike): void {
    const now = performance.now();
    if (now - lastUpdate < 100) return; // 10fps 갱신
    lastUpdate = now;
    const c = run.champ;
    (document.getElementById('lb-wave') as HTMLElement).textContent = String(run.wave).padStart(2, '0');
    (document.getElementById('lb-cs') as HTMLElement).textContent = String(run.cs);
    (document.getElementById('lb-gold') as HTMLElement).textContent = String(Math.floor(run.gold));
    (document.getElementById('lb-packs') as HTMLElement).textContent = String(run.packs);
    (document.getElementById('lb-level') as HTMLElement).textContent = 'Lv ' + c.level;
    const hpPct = c.dead ? 0 : (c.hp / c.maxHp) * 100;
    (document.getElementById('lb-hpfill') as HTMLElement).style.width = hpPct + '%';
    for (const key of SKILL_KEYS) {
      const el = document.getElementById('lb-' + key)!;
      const cdEl = document.getElementById('lb-' + key + '-cd')!;
      const txtEl = document.getElementById('lb-' + key + '-text')!;
      const cd = c.cds[key] || 0;
      const maxCd = SKILL_CD_MAX[key];
      if (cd > 0) {
        el.className = 'lb-skill on-cd';
        const pct = (cd / maxCd) * 100;
        (cdEl as HTMLElement).style.clipPath = 'inset(0 0 ' + (100 - pct) + '% 0)';
        txtEl.textContent = cd > 1 ? String(Math.ceil(cd)) : cd.toFixed(1);
      } else {
        el.className = 'lb-skill ready';
        (cdEl as HTMLElement).style.clipPath = 'inset(0 0 100% 0)';
        txtEl.textContent = '';
      }
    }
  }

  // ===== 부스터 카드팩 (3장 중 1장 선택 — lanebound-2d 메타 스펙) =====
  const CARDS = [
    { id: 'atk', name: '공격력 +10%', desc: '모든 공격 피해 증가', color: '#ff6b6b' },
    { id: 'hp', name: '최대 HP +15%', desc: '생존력 상승', color: '#4ade80' },
    { id: 'speed', name: '이동속도 +12%', desc: '기동성 상승', color: '#60a5fa' },
  ];
  const boosterEl = document.createElement('div');
  boosterEl.id = 'lb-booster';
  boosterEl.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(10,14,26,0.75);pointer-events:auto;';
  boosterEl.innerHTML = CARDS.map((c, i) => `
    <div class='lb-card' data-i='${i}' style='width:180px;height:240px;margin:0 12px;border-radius:12px;background:#1a2036;border:2px solid ${c.color};display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:transform .15s;'>
      <div style='font-size:32px;margin-bottom:12px;color:${c.color}'>◆</div>
      <div style='font-size:16px;font-weight:bold;color:#d9e4c9;margin-bottom:8px;text-align:center;padding:0 12px;'>${c.name}</div>
      <div style='font-size:12px;color:#9fb4cc;text-align:center;padding:0 16px;'>${c.desc}</div>
    </div>`).join('');
  hud.appendChild(boosterEl);
  const cards = boosterEl.querySelectorAll('.lb-card');
  let packCb: ((id: string) => void) | null = null;
  cards.forEach(el => {
    el.addEventListener('click', () => {
      const i = Number((el as HTMLElement).dataset.i);
      boosterEl.style.display = 'none';
      packCb?.(CARDS[i].id);
    });
  });
  function showPack(cb: (id: string) => void): void {
    packCb = cb;
    boosterEl.style.display = 'flex';
  }
  return { update, toggleQuality: () => quality, showPack };
}
