/* eslint-disable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original port: logic fidelity first (spec 3), typing hardening at L1 @game/core (PR-B decision)
/* ============================================================================
 * 라인바운드 (Lanebound) — config.js
 * Every tunable number, map layout, champion kit, card pool and rune table.
 * ==========================================================================*/
  import { U } from './util.ts';

/* 라인바운드 core — config.ts (2D 원본 TS 포트, PR-B) */
  

  export const CFG = {
    WORLD_W: 1400,
    WORLD_H: 1300,

    /* ---- Home bases ------------------------------------------------------ */
    portal: { x: 700, y: 112, r: 82, hp: 6000, label: '적 포탈' },
    nexus: { x: 700, y: 1190, r: 88, hp: 1400, label: '아군 넥서스' },

    /* ---- Lanes ----------------------------------------------------------- */
    lanePoints: [
      [[664, 158], [432, 208], [300, 372], [286, 596], [300, 820], [432, 1052], [664, 1142]],
      [[736, 158], [968, 208], [1100, 372], [1114, 596], [1100, 820], [968, 1052], [736, 1142]]
    ],
    laneNames: ['서쪽 라인', '동쪽 라인'],

    /* ---- Jungle / river / brush ----------------------------------------- */
    river: { y0: 556, y1: 722 },
    bushes: [
      { x: 446, y: 448, rx: 92, ry: 64 },
      { x: 954, y: 448, rx: 92, ry: 64 },
      { x: 446, y: 856, rx: 92, ry: 64 },
      { x: 954, y: 856, rx: 92, ry: 64 },
      { x: 700, y: 352, rx: 78, ry: 52 },
      { x: 700, y: 976, rx: 86, ry: 56 }
    ],
    bossPit: { x: 700, y: 790, r: 104 },
    boss: {
      name: '심연의 드래곤', hp: 1500, hpPerWave: 210, dmg: 86, range: 128,
      speed: 104, radius: 46, firstWave: 3, everyWaves: 3, gold: 260, xp: 160
    },

    /* ---- Turret slots ---------------------------------------------------- */
    enemyTowers: [
      { lane: 0, t: 0.16, tier: 1 }, { lane: 0, t: 0.33, tier: 2 }, { lane: 0, t: 0.50, tier: 3 },
      { lane: 1, t: 0.16, tier: 1 }, { lane: 1, t: 0.33, tier: 2 }, { lane: 1, t: 0.50, tier: 3 }
    ],
    turretPads: [
      { lane: 0, t: 0.635 }, { lane: 0, t: 0.855 },
      { lane: 1, t: 0.635 }, { lane: 1, t: 0.855 }
    ],

    /* ---- Waves ----------------------------------------------------------- */
    firstWaveAt: 4.5,
    waveInterval: 24,
    wave: {
      melee: 3, ranged: 2,
      hp: 190, hpWave: 34,
      dmg: 14, dmgWave: 2.4,
      speed: 72, rangeMelee: 44, rangeRanged: 210,
      gold: 20, xp: 34
    },
    allyWave: { every: 21, first: 8, melee: 3, ranged: 1, hp: 240, dmg: 16, speed: 76 },

    captain: { waveEvery: 3, fromWave: 3, hp: 760, hpWave: 150, dmg: 46, range: 240, speed: 118, gold: 140 },

    /* ---- Progression ----------------------------------------------------- */
    xpNeed: function (level) { return 66 + 42 * (level - 1) + Math.floor(Math.pow(level, 1.55) * 4); },
    maxLevel: 18,
    ultLevel: 6,
    runeMax: 5,

    /* ---- Card pack ------------------------------------------------------ */
    packSize: 3,
    rerollBase: 40,
    towerBuildCost: { laser: 130, frost: 145, barracks: 175 },
    towerUpgradeCost: 190,

    /* ---- Camera --------------------------------------------------------- */
    zoomDesktop: 1.0,
    zoomMobile: 0.66,

    /* ---- Colours used by logic-side UI -------------------------------- */
    teamAlly: '#57e8ff',
    teamEnemy: '#ff5f8a'
  };

  CFG.LANES = CFG.lanePoints.map(function (p) { return new U.Path(p, 26); });
  CFG.LANE_LEN = CFG.LANES.map(function (p) { return p.length; });

  /* ==========================================================================
   * Champions
   * ========================================================================*/
  export const CHAMPIONS = [
    {
      id: 'ranger',
      name: '아케인 레인저',
      role: '원거리 딜러 · 카이트',
      tagline: '시원하게 뚫는 관통 화살, 그리고 화살비.',
      body: '#1b2f4a', accent: '#48e2ff', accent2: '#9d7bff', skin: '#e8c9a8',
      hp: 620, hpLvl: 84, ad: 55, adLvl: 4.4, as: 0.95, range: 268, speed: 186, radius: 21,
      tips: ['평타 사거리가 길어 미니언 막타(CS)에 유리합니다.', 'Q는 관통하니 일직선으로 여러 기를 노리세요.', 'E로 위험을 흘리고 W 덫으로 추격을 끊으세요.'],
      skills: {
        q: { name: '관통 화살', cd: 5.2, key: 'Q', icon: '➶', desc: '일직선으로 관통하는 화살. 맞은 모든 적에게 피해.' },
        w: { name: '둔화 덫', cd: 9.5, key: 'W', icon: '❉', desc: '바닥에 냉기 덫을 설치해 둔화와 지속 피해.' },
        e: { name: '구르기', cd: 6.8, key: 'E', icon: '»', desc: '이동 방향으로 굴러 회피하며 지나간 적을 베어냅니다.' },
        r: { name: '화살비', cd: 52, key: 'R', icon: '☄', desc: 'Lv.6 해금. 넓은 지역에 화살을 쏟아부어 큰 피해.', unlock: 6 }
      }
    },
    {
      id: 'bruiser',
      name: '스틸 브루저',
      role: '근접 전사 · 돌진',
      tagline: '파고들어 찢고, 버티고, 다시 일어난다.',
      body: '#3a2a1d', accent: '#ffb454', accent2: '#ff5f4a', skin: '#e0b48c',
      hp: 760, hpLvl: 102, ad: 59, adLvl: 5.0, as: 0.82, range: 124, speed: 180, radius: 24,
      tips: ['평타가 광역으로 베어 미니언 무리를 정리합니다.', 'W 방어막으로 버티며 회전 피해를 넣으세요.', 'E로 들어가 스턴, R로 마무리하면 한타가 뒤집힙니다.'],
      skills: {
        q: { name: '강타 찌르기', cd: 5.6, key: 'Q', icon: '⚔', desc: '짧게 파고들며 강하게 찌르고 밀쳐냅니다.' },
        w: { name: '회전 방어막', cd: 9.0, key: 'W', icon: '❂', desc: '방어막을 얻고 회전하며 주변 적을 계속 베어냅니다.' },
        e: { name: '도약 강타', cd: 8.2, key: 'E', icon: '⇗', desc: '지점으로 도약해 착지하며 적을 기절시킵니다.' },
        r: { name: '대격돌', cd: 55, key: 'R', icon: '✹', desc: 'Lv.6 해금. 대지를 갈라 거대한 피해와 회복을 얻습니다.', unlock: 6 }
      }
    }
  ];
  export function champById(id) {
    for (var i = 0; i < CHAMPIONS.length; i++) if (CHAMPIONS[i].id === id) return CHAMPIONS[i];
    return CHAMPIONS[0];
  };

  /* ==========================================================================
   * Rune page (meta progression)
   * ========================================================================*/
  export const RUNES = [
    { id: 'offense', name: '공격 룬', icon: '⚔', color: '#ff7b6b', per: 0.045, desc: '챔피언 공격력', unit: '%' },
    { id: 'defense', name: '수호 룬', icon: '⛨', color: '#6fd3ff', per: 0.06, desc: '최대 체력', unit: '%' },
    { id: 'greed', name: '탐욕 룬', icon: '◈', color: '#ffd166', per: 0.07, desc: '획득 골드', unit: '%' }
  ];
  export function runeCost(lvl) { return 3 + lvl * 3; }

  /* ==========================================================================
   * Cards
   *   type:  skill | tower | item
   *   rarity: common | rare | epic | legendary
   * ========================================================================*/
  export const CARDS = [
    /* --- Skill mutations ------------------------------------------------- */
    { id: 'q_power', name: '날카로운 일격', type: 'skill', rarity: 'common', maxTier: 3, glyph: 'Q',
      short: 'Q 피해량 증가', desc: function (t) { return 'Q 스킬 피해 +' + (20 * t) + '%'; } },
    { id: 'q_extra', name: '갈라진 마력', type: 'skill', rarity: 'epic', maxTier: 3, glyph: 'Q',
      short: 'Q가 갈라진다', desc: function (t) { return '레이너: Q 발사체 +' + t + ' · 브루저: Q 범위 +' + (28 * t) + '%'; } },
    { id: 'w_power', name: '서리 각인', type: 'skill', rarity: 'common', maxTier: 3, glyph: 'W',
      short: 'W 강화', desc: function (t) { return 'W 효과 +' + (25 * t) + '% (피해·둔화·방어막)'; } },
    { id: 'e_mastery', name: '바람의 궤적', type: 'skill', rarity: 'rare', maxTier: 3, glyph: 'E',
      short: 'E 쿨타임 감소', desc: function (t) { return 'E 재사용 대기시간 -' + (18 * t) + '%'; } },
    { id: 'r_echo', name: '궁극의 메아리', type: 'skill', rarity: 'epic', maxTier: 3, glyph: 'R',
      short: 'R 쿨타임 감소', desc: function (t) { return 'R 재사용 대기시간 -' + (22 * t) + '%'; } },
    { id: 'aa_lightning', name: '번개 손길', type: 'skill', rarity: 'epic', maxTier: 2, glyph: '✶',
      short: '3타마다 번개', desc: function (t) { return '평타 3회마다 번개가 튀어 ' + (40 + 30 * t) + ' 마법 피해'; } },
    { id: 'e_reset', name: '처형자의 그림자', type: 'skill', rarity: 'legendary', maxTier: 2, glyph: '✖',
      short: '처치 시 E 초기화', desc: function (t) { return '적 처치 시 E 쿨타임 초기화' + (t > 1 ? ' · Q 쿨 50% 감소' : ''); } },
    { id: 'skill_vamp', name: '비전 흡수', type: 'skill', rarity: 'rare', maxTier: 3, glyph: '♥',
      short: '스킬 흡혈', desc: function (t) { return '스킬 피해의 ' + (8 * t) + '%를 회복'; } },

    /* --- Towers & minions ------------------------------------------------- */
    { id: 'unlock_laser', name: '레이저 포탑', type: 'tower', rarity: 'rare', maxTier: 3, glyph: '⌖',
      short: '포탑 해금 · 고속 단일', desc: function (t) { return '터렛 패드에 레이저 포탑 건설. 티어마다 공격력 +25%'; } },
    { id: 'unlock_frost', name: '빙결 포탑', type: 'tower', rarity: 'rare', maxTier: 3, glyph: '❄',
      short: '포탑 해금 · 둔화 광역', desc: function (t) { return '터렛 패드에 빙결 포탑 건설. 티어마다 둔화 강화'; } },
    { id: 'unlock_barracks', name: '대포 병영', type: 'tower', rarity: 'epic', maxTier: 3, glyph: '⚑',
      short: '포탑 해금 · 아군 생산', desc: function (t) { return '터렛 패드에 병영 건설. 주기적으로 대포 병사를 소환'; } },
    { id: 'tower_calibration', name: '조준 보정', type: 'tower', rarity: 'common', maxTier: 3, glyph: '⋔',
      short: '포탑 피해 증가', desc: function (t) { return '모든 포탑 공격력 +' + (16 * t) + '%'; } },
    { id: 'tower_range', name: '확장 렌즈', type: 'tower', rarity: 'common', maxTier: 3, glyph: '◎',
      short: '포탑 사거리 증가', desc: function (t) { return '모든 포탑 사거리 +' + (13 * t) + '%'; } },
    { id: 'minion_armor', name: '철벽 대형', type: 'tower', rarity: 'rare', maxTier: 3, glyph: '▣',
      short: '아군 미니언 강화', desc: function (t) { return '아군 미니언 체력 +' + (22 * t) + '% · 공격력 +' + (12 * t) + '%'; } },

    /* --- Legendary items -------------------------------------------------- */
    { id: 'vampiric', name: '흡혈의 낫', type: 'item', rarity: 'rare', maxTier: 3, glyph: '☽',
      short: '평타 흡혈', desc: function (t) { return '평타 피해의 ' + (7 * t) + '%를 회복'; } },
    { id: 'sheen', name: '광휘의 검', type: 'item', rarity: 'epic', maxTier: 3, glyph: '✦',
      short: '스킬 후 강화 평타', desc: function (t) { return '스킬 사용 후 다음 평타에 ' + (36 + 22 * t) + ' 추가 마법 피해'; } },
    { id: 'crit', name: '치명타의 눈', type: 'item', rarity: 'common', maxTier: 3, glyph: '◉',
      short: '치명타 확률', desc: function (t) { return '치명타 확률 +' + (9 * t) + '% · 치명타 피해 178%'; } },
    { id: 'thornmail', name: '가시 갑옷', type: 'item', rarity: 'rare', maxTier: 3, glyph: '✸',
      short: '피해 반사', desc: function (t) { return '받은 피해의 ' + (8 * t) + '%를 공격자에게 반사'; } },
    { id: 'giant_belt', name: '거인의 허리띠', type: 'item', rarity: 'common', maxTier: 3, glyph: '▤',
      short: '최대 체력', desc: function (t) { return '최대 체력 +' + (12 * t) + '%'; } },
    { id: 'boots', name: '신속의 장화', type: 'item', rarity: 'common', maxTier: 3, glyph: '➤',
      short: '이동 속도', desc: function (t) { return '이동 속도 +' + (6 * t) + '%'; } },
    { id: 'hexcore', name: '헥스코어', type: 'item', rarity: 'legendary', maxTier: 3, glyph: '⬢',
      short: '모든 피해 증가', desc: function (t) { return '모든 피해 +' + (9 * t) + '% · 스킬 가속 +' + (8 * t) + '%'; } },
    { id: 'gold_rush', name: '황금의 손', type: 'item', rarity: 'rare', maxTier: 3, glyph: '₩',
      short: '골드 수급', desc: function (t) { return '미니언 처치 골드 +' + (28 * t) + '% (CS 보너스 포함)'; } }
  ];
  export const CARD_BY_ID = {};
  for (var ci = 0; ci < CARDS.length; ci++) CARD_BY_ID[CARDS[ci].id] = CARDS[ci];

  export const RARITY = {
    common: { name: '일반', color: '#9fb4cc', weight: 56, glow: '#6f8db0' },
    rare: { name: '희귀', color: '#54c8ff', weight: 29, glow: '#3aa8ff' },
    epic: { name: '영웅', color: '#c07bff', weight: 12, glow: '#a855f7' },
    legendary: { name: '전설', color: '#ffc94d', weight: 3, glow: '#ff9d2e' }
  };
  export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];
