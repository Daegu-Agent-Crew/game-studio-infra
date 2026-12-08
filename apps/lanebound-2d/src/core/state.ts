/* eslint-disable no-var, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/no-this-alias, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original port: logic fidelity first (spec 3), typing hardening at L1 @game/core (PR-B decision)
/* ============================================================================
 * 라인바운드 (Lanebound) — state.js
 * The whole simulation: lanes, waves, combat, skills, cards, towers.
 * No DOM, no audio — so the node test suite can drive it headlessly.
 * ==========================================================================*/
  import { U } from './util.ts';
import { CFG, CHAMPIONS, champById, CARDS, CARD_BY_ID, RARITY, RARITY_ORDER } from './config.ts';
import { Meta } from './meta.ts';

/* 라인바운드 core — state.ts (2D 원본 TS 포트, PR-B)
 * 시뮬레이션 전체. 결정론 계약(스펙 §3.3):
 *  - 시뮬 난수 = run.rng (원본 스트림 보존)
 *  - 표현 난수 = run.fxRng (별도 스트림, seed ^ 0x9e3779b9)
 *  - 시드 필수 — 미지정 시 예외 */
export const State: Record<string, any> = {};
const S = State; /* 본문은 원본 S 별칭 사용 — 포트 충실성 */

  var ID = 1;
  function mk(o) {
    o.id = ID++;
    o.dead = false;
    o.hitFlash = 0;
    o.stun = 0;
    o.slowT = 0;
    o.slowAmt = 0;
    o.atkCd = 0;
    o.atkAnim = 0;
    o.animT = (o.id * 0.37) % 10; /* 표현용: id 해시 결정론 (스펙 §3.3-1) */
    o.facing = o.facing || { x: 0, y: 1 };
    o.shield = o.shield || 0;
    return o;
  }
  S.mk = mk;

  function emit(run, type, data) {
    var ev = { type: type };
    if (data) for (var k in data) ev[k] = data[k];
    run.events.push(ev);
    if (run.events.length > 80) run.events.shift();
  }
  S.emit = emit;

  function text(run, x, y, str, color, opt) {
    opt = opt || {};
    run.texts.push({
      x: x, y: y, /* 표현용 지터 제거 — 렌더에서 처리 (스펙 §3.3-2) */ str: str, color: color || '#fff',
      life: opt.life || 0.9, t: 0, big: !!opt.big, vy: opt.vy || -46, size: opt.size || 0
    });
    if (run.texts.length > 90) run.texts.shift();
  }
  S.text = text;

  function fx(run, type, x, y, data) {
    var o = { type: type, x: x, y: y, t: 0, life: (data && data.life) || 0.45 };
    if (data) for (var k in data) o[k] = data[k];
    run.fx.push(o);
    if (run.fx.length > 260) run.fx.shift();
  }
  S.fx = fx;

  /* ======================================================================
   * Run creation
   * ====================================================================*/
  S.createRun = function (opts) {
    opts = opts || {};
    var def = champById(opts.champId || 'ranger');
    var seed = opts.seed;
    if (seed === undefined || seed === null) throw new Error('createRun: seed 필수 (스펙 §3.3-3 — 결정론)');
    seed = seed >>> 0;
    var run = {
      seed: seed,
      rng: U.rng(seed),
      fxRng: U.rng((seed ^ 0x9e3779b9) >>> 0), /* 표현용 별도 스트림 (스펙 §3.3 권고) */
      meta: opts.meta || Meta.fresh(),
      champId: def.id,
      def: def,
      time: 0,
      phase: 'combat',
      result: null,
      wave: 0,
      waveTimer: CFG.firstWaveAt,
      allyTimer: CFG.allyWave.first,
      cards: {},
      packs: 1,
      pack: null,
      gold: 0,
      cs: 0,
      kills: 0,
      deaths: 0,
      events: [],
      fx: [],
      texts: [],
      projs: [],
      zones: [],
      ents: [],
      pads: [],
      buffs: { baron: 0, baronKills: 0 },
      hitstop: 0,
      shake: 0,
      flash: 0,
      stats: { dmg: 0, taken: 0, towersBuilt: 0, packsOpened: 0, bestCombo: 0 },
      packsOpened: 0,
      input: { move: { x: 0, y: 0 }, aim: null },
      recall: { active: false, t: 0, dur: 1.2 },
      goldMul: 1,
      towerDmgMul: 1,
      towerRangeMul: 1,
      minionHpMul: 1,
      minionDmgMul: 1,
      newCards: [],
      hintShown: {}
    };

    var c = mk({
      kind: 'champ', team: 'ally', champId: def.id, name: def.name,
      x: CFG.nexus.x, y: CFG.nexus.y - 132, r: def.radius,
      hp: 1, maxHp: 1, level: 1, xp: 0,
      ad: def.ad, range: def.range, as: def.as, speed: def.speed,
      cds: { q: 0, w: 0, e: 0, r: 0 },
      facing: { x: 0, y: -1 }, moving: false, atkAnim: 0,
      shielT: 0, lastAttackT: -99, spin: 0, combo: 0, sheenReady: false,
      respawn: 0, armor: 0.04, mr: 0.02, critChance: 0, critDmg: 1.78,
      lifesteal: 0, skillVamp: 0, onHitMagic: 0, reflect: 0,
      qDmgMul: 1, wDmgMul: 1, rDmgMul: 1, eDmgMul: 1,
      qExtra: 0, bulk: 1, goldMul: 1, damageMul: 1,
      bushTime: 0, stealth: false
    });
    run.champ = c;
    run.ents.push(c);

    run.nexusEnt = mk({
      kind: 'nexus', team: 'ally', x: CFG.nexus.x, y: CFG.nexus.y, r: CFG.nexus.r,
      hp: CFG.nexus.hp, maxHp: CFG.nexus.hp, armor: 0.25, mr: 0.25
    });
    run.portalEnt = mk({
      kind: 'portal', team: 'enemy', x: CFG.portal.x, y: CFG.portal.y, r: CFG.portal.r,
      hp: CFG.portal.hp, maxHp: CFG.portal.hp, armor: 0.22, mr: 0.22
    });
    run.ents.push(run.nexusEnt, run.portalEnt);
    run.portalEnt.sealed = true;

    /* Enemy towers */
    CFG.enemyTowers.forEach(function (tw) {
      var p = CFG.LANES[tw.lane].at(tw.t);
      var thp = tw.tier === 1 ? 850 : (tw.tier === 2 ? 1100 : 1400);
      run.ents.push(mk({
        kind: 'tower', team: 'enemy', lane: tw.lane, towerTier: tw.tier,
        x: p.x, y: p.y, r: 34,
        hp: thp, maxHp: thp,
        dmg: tw.tier === 1 ? 50 : (tw.tier === 2 ? 62 : 76),
        range: 258, as: 0.72, towerRamp: 0, rampTarget: 0,
        armor: 0.32, mr: 0.32
      }));
    });

    /* Turret pads (empty build slots) */
    CFG.turretPads.forEach(function (pd, i) {
      var p = CFG.LANES[pd.lane].at(pd.t);
      run.pads.push({ index: i, lane: pd.lane, t: pd.t, x: p.x, y: p.y, type: null, level: 0, ent: null });
    });

    S.recompute(run);
    c.hp = c.maxHp;

    emit(run, 'start', { champ: def.id });
    return run;
  };

  /* ======================================================================
   * Derived stats from level + runes + cards
   * ====================================================================*/
  S.tier = function (run, id) { return run.cards[id] || 0; };

  S.recompute = function (run) {
    var c = run.champ, def = run.def, m = run.meta, T = function (id) { return run.cards[id] || 0; };
    var runeOff = Meta.runeMult(m, 'offense');
    var runeDef = Meta.runeMult(m, 'defense');
    var runeGreed = Meta.runeMult(m, 'greed');

    var oldMax = c.maxHp || 1;
    var maxHp = (def.hp + def.hpLvl * (c.level - 1)) * (1 + 0.12 * T('giant_belt') + runeDef);
    c.maxHp = Math.round(maxHp);
    if (c.hp > 0 && c.maxHp > oldMax) c.hp += c.maxHp - oldMax;
    if (c.hp > c.maxHp) c.hp = c.maxHp;

    var adMul = 1 + 0.045 * runeOff + 0.09 * T('hexcore') + (run.buffs.baron > 0 ? 0.15 : 0);
    c.ad = Math.round((def.ad + def.adLvl * (c.level - 1)) * adMul);
    c.speed = def.speed * (1 + 0.06 * T('boots')) * (run.buffs.baron > 0 ? 1.1 : 1);
    c.as = def.as * (1 + 0.035 * T('hexcore'));
    c.range = def.range;

    c.critChance = 0.09 * T('crit');
    c.critDmg = 1.78;
    c.lifesteal = 0.07 * T('vampiric');
    c.skillVamp = 0.08 * T('skill_vamp');
    c.reflect = 0.08 * T('thornmail');
    c.onHitMagic = T('sheen') ? 36 + 22 * T('sheen') : 0;

    c.qDmgMul = (1 + 0.2 * T('q_power')) * (1 + 0.09 * T('hexcore'));
    c.wDmgMul = (1 + 0.25 * T('w_power')) * (1 + 0.09 * T('hexcore'));
    c.rDmgMul = (1 + 0.12 * T('r_echo')) * (1 + 0.09 * T('hexcore'));
    c.eDmgMul = (1 + 0.18 * T('w_power')) * (1 + 0.09 * T('hexcore'));
    c.qExtra = T('q_extra');
    c.damageMul = 1 + 0.09 * T('hexcore');
    c.aaMagic = T('aa_lightning') ? (48 + 26 * T('aa_lightning')) : 0;

    run.goldMul = (1 + runeGreed) * (1 + 0.28 * T('gold_rush'));
    run.towerDmgMul = 1 + 0.16 * T('tower_calibration');
    run.towerRangeMul = 1 + 0.13 * T('tower_range');
    run.minionHpMul = 1 + 0.22 * T('minion_armor');
    run.minionDmgMul = 1 + 0.12 * T('minion_armor');
    return c;
  };

  S.cdMul = function (run, slot) {
    var T = function (id) { return run.cards[id] || 0; };
    var hex = 1 - 0.08 * T('hexcore');
    if (slot === 'e') return Math.max(0.4, (1 - 0.18 * T('e_mastery')) * hex);
    if (slot === 'r') return Math.max(0.4, (1 - 0.22 * T('r_echo')) * hex);
    return hex;
  };

  S.skillCd = function (run, slot) {
    return run.def.skills[slot].cd * S.cdMul(run, slot);
  };

  /* ======================================================================
   * Card packs
   * ====================================================================*/
  function pickCard(run, exclude) {
    var pool = CARDS.filter(function (cd) { return !exclude[cd.id]; });
    if (!pool.length) pool = CARDS;
    return U.weightedPick(run.rng, pool, function (cd) {
      var w = RARITY[cd.rarity].weight;
      var have = run.cards[cd.id] || 0;
      if (have >= cd.maxTier) w *= 0.35;          /* finished cards are less interesting */
      else if (have === 0) w *= 1.25;             /* new toys a bit more often */
      if (run.wave < 2 && cd.rarity === 'legendary') w *= 0.4;
      return w;
    }).id;
  }

  S.drawPack = function (run) {
    var ids = [], used = {}, i;
    for (i = 0; i < CFG.packSize; i++) {
      var id = pickCard(run, used);
      used[id] = true;
      ids.push(id);
    }
    var rarityMax = 0;
    ids.forEach(function (id) {
      rarityMax = Math.max(rarityMax, RARITY_ORDER.indexOf(CARD_BY_ID[id].rarity));
    });
    run.pack = {
      cards: ids.map(function (id) {
        return { id: id, faceUp: false, grabbed: false, tier: (run.cards[id] || 0) + 1 };
      }),
      rerolls: 0,
      rarity: rarityMax
    };
    emit(run, 'packdraw', { rarity: rarityMax });
    return run.pack;
  };

  S.rerollCost = function (run) {
    var r = run.pack ? run.pack.rerolls : 0;
    return Math.round(CFG.rerollBase * (1 + r * 0.9) + run.wave * 3);
  };

  S.rerollPack = function (run) {
    if (!run.pack) return { ok: false, reason: 'nopack' };
    var cost = S.rerollCost(run);
    if (run.gold < cost) return { ok: false, reason: 'gold', cost: cost };
    run.gold -= cost;
    var n = run.pack.rerolls;
    S.drawPack(run);
    run.pack.rerolls = n + 1;
    emit(run, 'reroll', {});
    return { ok: true, cost: cost };
  };

  S.cardPreview = function (run, id) {
    var have = run.cards[id] || 0;
    var cd = CARD_BY_ID[id];
    return { have: have, maxTier: cd.maxTier, next: Math.min(cd.maxTier, have + 1), isNew: have === 0, maxed: have >= cd.maxTier };
  };

  S.grantCard = function (run, id) {
    var cd = CARD_BY_ID[id];
    if (!cd) return null;
    var have = run.cards[id] || 0;
    if (have >= cd.maxTier) {
      var refund = 26 + run.wave * 3;
      S.addGold(run, refund, run.champ.x, run.champ.y - 40, '환불');
      return { id: id, tier: cd.maxTier, maxed: true, refund: refund };
    }
    run.cards[id] = have + 1;
    S.recompute(run);
    var res = { id: id, tier: have + 1, isNew: have === 0, maxed: false };
    emit(run, 'cardgain', { id: id, tier: res.tier, isNew: res.isNew, rarity: cd.rarity });
    if (cd.rarity === 'legendary') { run.flash = 0.35; run.shake = Math.max(run.shake, 6); }
    return res;
  };

  S.takePack = function (run) {
    if (!run.pack) return [];
    var results = [];
    var self = this;
    run.pack.cards.forEach(function (c) {
      if (!c.grabbed) { c.grabbed = true; results.push(S.grantCard(run, c.id)); }
    });
    run.pack = null;
    run.packsOpened += 1;
    run.stats.packsOpened += 1;
    emit(run, 'packopen', {});
    return results;
  };

  /* ======================================================================
   * Gold / XP
   * ====================================================================*/
  S.addGold = function (run, amount, x, y, label) {
    var v = Math.round(amount * run.goldMul);
    run.gold += v;
    if (x !== undefined) text(run, x, y, (label ? label + ' ' : '') + '+' + v, '#ffd166', { big: label !== 'CS', size: label === 'CS' ? 12 : 0 });
    return v;
  };

  S.addXp = function (run, amount) {
    var c = run.champ;
    if (c.level >= CFG.maxLevel) { c.xp = 0; return; }
    c.xp += amount;
    var leveled = false;
    while (c.level < CFG.maxLevel && c.xp >= CFG.xpNeed(c.level)) {
      c.xp -= CFG.xpNeed(c.level);
      c.level += 1;
      leveled = true;
      var beforeUlt = c.level === CFG.ultLevel;
      S.recompute(run);
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.16);
      fx(run, 'levelup', c.x, c.y, { life: 0.9 });
      text(run, c.x, c.y - 58, 'LEVEL ' + c.level, '#ffe08a', { big: true, life: 1.3 });
      if (beforeUlt) {
        text(run, c.x, c.y - 86, '궁극기 해금 (R)', '#c07bff', { life: 1.8, size: 15 });
        emit(run, 'ultunlock', {});
      }
    }
    if (leveled) { emit(run, 'levelup', { level: c.level }); run.flash = Math.max(run.flash, 0.14); }
    if (c.level >= CFG.maxLevel) c.xp = 0;
  };

  /* ======================================================================
   * Damage
   * ====================================================================*/
  S.portalSealed = function (run) {
    for (var i = 0; i < run.ents.length; i++) {
      var e = run.ents[i];
      if (e.kind === 'tower' && e.team === 'enemy' && !e.dead && e.hp > 0) return true;
    }
    return false;
  };

  S.damage = function (run, src, tgt, amount, opt) {
    opt = opt || {};
    if (!tgt || tgt.dead || tgt.hp <= 0) return 0;
    if (tgt.kind === 'trap' || tgt.kind === 'zone') return 0;
    /* the enemy portal stays sealed while any enemy tower stands */
    if (tgt.kind === 'portal' && S.portalSealed(run)) {
      tgt.hitFlash = 0.1;
      if (run.time - (run._sealMsgT || -99) > 2.6) {
        run._sealMsgT = run.time;
        text(run, tgt.x, tgt.y + 80, '포탈 봉인 — 적 포탑 4기를 먼저 파괴', '#c9b6ff', { life: 1.8, size: 14 });
        fx(run, 'shieldpop', tgt.x, tgt.y - 20, { life: 0.5 });
        emit(run, 'sealed', {});
      }
      return 0;
    }
    var mult = 1;
    if (opt.type === 'phys') mult = 1 - (tgt.armor || 0);
    else if (opt.type === 'magic') mult = 1 - (tgt.mr || 0);
    var dmg = Math.max(1, amount * mult);

    if (tgt.shield > 0) {
      var absorbed = Math.min(tgt.shield, dmg);
      tgt.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) fx(run, 'shieldhit', tgt.x, tgt.y, { life: 0.3 });
    }
    if (dmg <= 0) { tgt.hitFlash = 0.12; return 0; }

    tgt.hp -= dmg;
    tgt.hitFlash = 0.14;
    if (tgt.kind === 'champ') {
      run.stats.taken += dmg;
      if (run.recall.active) { run.recall.active = false; text(run, tgt.x, tgt.y - 50, '귀환 중단', '#ff9f68'); }
    }
    if (src && src.kind === 'champ') run.stats.dmg += dmg;

    /* feedback */
    var col = opt.crit ? '#ffd166' : (opt.magic ? '#c9a7ff' : '#ffffff');
    text(run, tgt.x, tgt.y - (tgt.r || 20) - 6, Math.round(dmg) + (opt.crit ? '!' : ''), col, { life: 0.62, big: !!opt.crit, size: opt.crit ? 0 : 13 });
    if (opt.crit) { run.hitstop = Math.max(run.hitstop, 0.055); run.shake = Math.max(run.shake, 5); emit(run, 'crit', {}); }
    else if (opt.source === 'aa') emit(run, 'hit', {});
    fx(run, 'hit', tgt.x, tgt.y - 6, { life: 0.22, color: col });

    /* lifesteal for champion */
    if (src && src.kind === 'champ' && src.hp > 0) {
      var heal = 0;
      if (opt.source === 'aa' && src.lifesteal) heal = dmg * src.lifesteal;
      if (opt.source === 'skill' && src.skillVamp) heal = dmg * src.skillVamp;
      if (heal > 0) {
        src.hp = Math.min(src.maxHp, src.hp + heal);
        fx(run, 'heal', src.x, src.y, { life: 0.35 });
      }
    }

    /* thorns */
    if (tgt.kind === 'champ' && tgt.reflect > 0 && src && src.hp > 0 && opt.source !== 'zone') {
      var back = dmg * tgt.reflect;
      src.hp -= back;
      text(run, src.x, src.y - 30, Math.round(back), '#b6ff7a', { life: 0.5, size: 12 });
      if (src.hp <= 0) S.kill(run, src, tgt);
    }

    if (tgt.hp <= 0) S.kill(run, tgt, src);
    return dmg;
  };

  S.heal = function (run, e, amount) {
    if (!e || e.dead) return;
    e.hp = Math.min(e.maxHp, e.hp + amount);
    text(run, e.x, e.y - 40, '+' + Math.round(amount), '#8dffa8', { life: 0.6, size: 13 });
  };

  S.kill = function (run, e, killer) {
    if (!e || e.dead) return;
    e.dead = true;
    e.hp = 0;

    if (e.kind === 'champ') {
      e.deaths = (e.deaths || 0) + 1;
      run.deaths += 1;
      e.respawn = 8;
      e.dead = true;
      e.hp = 0;
      run.shake = 12; run.hitstop = 0.08;
      run.flash = 0.3;
      fx(run, 'explode', e.x, e.y, { life: 0.9, color: '#ff5f8a', r: 90 });
      text(run, e.x, e.y - 60, '쓰러졌습니다', '#ff5f8a', { life: 1.6, size: 17 });
      emit(run, 'champdeath', {});
      return;
    }

    if (e.kind === 'minion' || e.kind === 'captain' || e.kind === 'cannon') {
      var enemy = e.team === 'enemy';
      if (enemy) {
        var near = U.dist(e.x, e.y, run.champ.x, run.champ.y) < 470;
        var byChamp = killer && killer.kind === 'champ';
        if (near || byChamp) {
          var xp = (e.kind === 'captain' ? 90 : CFG.wave.xp) * (byChamp ? 1 : 0.62);
          S.addXp(run, xp);
        }
        if (byChamp) {
          var base = (e.kind === 'captain' ? CFG.captain.gold : CFG.wave.gold) + run.wave * 2.2 + 8;
          run.cs += 1;
          run.kills += 1;
          S.addGold(run, base, e.x, e.y - 24, 'CS');
          emit(run, 'cs', { total: run.cs });
          fx(run, 'coin', e.x, e.y - 16, { life: 0.7 });
        } else {
          if (killer && killer.kind === 'champ') run.kills += 1;
        }
      }
      fx(run, 'death', e.x, e.y, { life: 0.45 });
      return;
    }

    if (e.kind === 'tower') {
      if (e.team === 'enemy') {
        S.addGold(run, 120, e.x, e.y - 30, '포탑');
        S.addXp(run, 80);
        run.towersKilled = (run.towersKilled || 0) + 1;
        if (run.towersKilled % 2 === 0) run.packs += 1;
        run.shake = 10; run.hitstop = 0.06;
        fx(run, 'explode', e.x, e.y, { life: 1.0, color: '#ffb454', r: 120 });
        text(run, e.x, e.y - 70, run.towersKilled % 2 === 0 ? '적 포탑 파괴 · 카드팩 +1' : '적 포탑 파괴', '#ffd166', { life: 1.6 });
        emit(run, 'towerkill', {});
        if (!S.portalSealed(run) && !run.guardianSpawned) {
          run.guardianSpawned = true;
          S.spawnGuardian(run);
        }
      }
      return;
    }

    if (e.kind === 'turret') {
      e.dead = true;
      fx(run, 'explode', e.x, e.y, { life: 0.8, color: '#57e8ff', r: 80 });
      text(run, e.x, e.y - 50, '포탑 파괴됨', '#ff9f68', { life: 1.4 });
      emit(run, 'towerlost', {});
      var pad = run.pads[e.padIndex];
      if (pad) { pad.type = null; pad.level = 0; pad.ent = null; }
      return;
    }

    if (e.kind === 'boss') {
      run.buffs.baron = 50;
      run.buffs.baronKills += 1;
      run.packs += 1;
      S.addGold(run, CFG.boss.gold, e.x, e.y - 40, '드래곤');
      S.addXp(run, CFG.boss.xp);
      S.recompute(run);
      run.shake = 14; run.hitstop = 0.09; run.flash = 0.35;
      fx(run, 'explode', e.x, e.y, { life: 1.4, color: '#ff7b3d', r: 180 });
      text(run, e.x, e.y - 90, '심연의 드래곤 처치!', '#ffb454', { life: 2.2, size: 18, big: true });
      text(run, e.x, e.y - 62, '공격력 증가 · 카드팩 +1', '#ffe08a', { life: 2.2, size: 14 });
      emit(run, 'boss', {});
      return;
    }

    if (e.kind === 'portal') {
      run.phase = 'ended';
      run.result = 'win';
      run.shake = 18; run.flash = 0.6;
      fx(run, 'explode', e.x, e.y, { life: 2.2, color: '#c07bff', r: 260 });
      emit(run, 'win', {});
      return;
    }

    if (e.kind === 'nexus') {
      run.phase = 'ended';
      run.result = 'lose';
      run.shake = 18; run.flash = 0.5;
      fx(run, 'explode', e.x, e.y, { life: 2.2, color: '#57e8ff', r: 230 });
      emit(run, 'lose', {});
      return;
    }
  };

  /* ======================================================================
   * Spawning
   * ====================================================================*/
  function minionStats(run, kind, team) {
    var w = CFG.wave;
    var hp = (w.hp + w.hpWave * Math.max(0, run.wave - 1));
    var dmg = (w.dmg + w.dmgWave * Math.max(0, run.wave - 1));
    if (team === 'ally') {
      hp = CFG.allyWave.hp + run.wave * 16;
      dmg = CFG.allyWave.dmg + run.wave * 1.5;
    }
    if (kind === 'ranged') { hp *= 0.72; dmg *= 1.15; }
    if (kind === 'cannon') { hp *= 2.3; dmg *= 2.1; }
    if (team === 'ally') { hp *= run.minionHpMul; dmg *= run.minionDmgMul; }
    return { hp: Math.round(hp), dmg: Math.round(dmg) };
  }

  S.spawnMinion = function (run, opts) {
    var team = opts.team || 'enemy';
    var lane = opts.lane || 0;
    var kind = opts.kind || 'melee';
    var st = minionStats(run, kind, team);
    var path = CFG.LANES[lane];
    var t = opts.t !== undefined ? opts.t : (team === 'enemy' ? 0 : 1);
    var p = path.at(t);
    var e = mk({
      kind: kind === 'cannon' ? 'cannon' : 'minion',
      team: team, lane: lane, t: t, dir: team === 'enemy' ? 1 : -1,
      x: p.x + (run.rng() - 0.5) * 34, y: p.y + (run.rng() - 0.5) * 34, /* 시뮬: run.rng (스펙 §3.3-4) */
      r: kind === 'cannon' ? 21 : (kind === 'ranged' ? 15 : 16),
      hp: st.hp, maxHp: st.hp, dmg: st.dmg,
      range: kind === 'ranged' ? CFG.wave.rangeRanged : CFG.wave.rangeMelee,
      as: kind === 'ranged' ? 0.75 : 0.9,
      speed: CFG.wave.speed * (kind === 'cannon' ? 0.85 : 1),
      armor: 0.08, mr: 0.05, atEnd: false, ranged: kind !== 'melee' && kind !== 'cannon',
      gold: CFG.wave.gold, special: kind === 'cannon'
    });
    run.ents.push(e);
    return e;
  };

  S.spawnWave = function (run, n) {
    var wave = n || (run.wave + 1);
    run.wave = wave;
    var extra = Math.floor((wave - 1) / 2);
    var melee = CFG.wave.melee + Math.floor(extra * 0.6);
    var ranged = CFG.wave.ranged + Math.floor(extra * 0.4);
    for (var lane = 0; lane < 2; lane++) {
      for (var i = 0; i < melee; i++) S.spawnMinion(run, { team: 'enemy', lane: lane, kind: 'melee', t: 0.004 + i * 0.012 });
      for (var j = 0; j < ranged; j++) S.spawnMinion(run, { team: 'enemy', lane: lane, kind: 'ranged', t: 0.004 + j * 0.012 });
    }
    if (wave >= CFG.captain.fromWave && (wave - CFG.captain.fromWave) % CFG.captain.waveEvery === 0) {
      var laneC = wave % 2;
      var pp = CFG.LANES[laneC].at(0.01);
      run.ents.push(mk({
        kind: 'captain', team: 'enemy', lane: laneC, t: 0.01, dir: 1,
        x: pp.x, y: pp.y, r: 26,
        hp: CFG.captain.hp + CFG.captain.hpWave * wave, maxHp: CFG.captain.hp + CFG.captain.hpWave * wave,
        dmg: CFG.captain.dmg + wave * 5, range: 300, as: 0.9, speed: CFG.captain.speed,
        armor: 0.2, mr: 0.15, gold: CFG.captain.gold
      }));
      text(run, pp.x, pp.y + 60, '적 부대장 출현', '#ff5f8a', { life: 2, size: 15 });
    }
    if (wave >= CFG.boss.firstWave && wave % CFG.boss.everyWaves === 0) S.spawnBoss(run);
    if (wave % 3 === 0) run.packs += 1;
    run.waveTimer = Math.max(16, CFG.waveInterval - wave * 0.85);
    S.addGold(run, 18 + wave * 5, run.champ.x, run.champ.y - 60, '웨이브');
    emit(run, 'wave', { wave: wave });
    run.flash = Math.max(run.flash, 0.1);
    return wave;
  };

  S.spawnGuardian = function (run) {
    var px = CFG.portal.x, py = CFG.portal.y + 168;
    var e = mk({
      kind: 'boss', team: 'enemy', x: px, y: py, r: 52, label: '심연의 수호자',
      hp: 3600, maxHp: 3600, dmg: 92, range: 150, as: 0.6, speed: 108,
      armor: 0.26, mr: 0.24, homeX: px, homeY: py, aggro: false, breathCd: 5
    });
    run.ents.push(e);
    text(run, px, py - 120, '심연의 수호자가 포탈을 지킨다', '#ff9f68', { life: 2.6, size: 16 });
    run.shake = 10;
    emit(run, 'bossspawn', {});
    return e;
  };

  S.spawnBoss = function (run) {
    if (run.ents.some(function (e) { return e.kind === 'boss' && !e.dead; })) return null;
    var b = CFG.boss;
    var pit = CFG.bossPit;
    var e = mk({
      kind: 'boss', team: 'enemy', x: pit.x, y: pit.y, r: b.radius,
      hp: b.hp + b.hpPerWave * run.wave, maxHp: b.hp + b.hpPerWave * run.wave,
      dmg: b.dmg + run.wave * 4, range: b.range, as: 0.55, speed: b.speed,
      armor: 0.24, mr: 0.22, homeX: pit.x, homeY: pit.y, aggro: false, breathCd: 6
    });
    run.ents.push(e);
    text(run, pit.x, pit.y - 90, '심연의 드래곤이 깨어났다', '#ff9f68', { life: 2.4, size: 16 });
    run.shake = 8;
    emit(run, 'bossspawn', {});
    return e;
  };

  S.spawnAllyWave = function (run) {
    for (var lane = 0; lane < 2; lane++) {
      for (var i = 0; i < CFG.allyWave.melee; i++) S.spawnMinion(run, { team: 'ally', lane: lane, kind: 'melee', t: 0.995 - i * 0.012 });
      for (var j = 0; j < CFG.allyWave.ranged; j++) S.spawnMinion(run, { team: 'ally', lane: lane, kind: 'ranged', t: 0.995 - j * 0.012 });
    }
  };

  /* ======================================================================
   * Geometry / vision helpers
   * ====================================================================*/
  S.inBush = function (x, y) {
    for (var i = 0; i < CFG.bushes.length; i++) {
      var b = CFG.bushes[i];
      var dx = (x - b.x) / b.rx, dy = (y - b.y) / b.ry;
      if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
  };

  S.inRiver = function (x, y) { return y > CFG.river.y0 && y < CFG.river.y1; };

  S.isStealthed = function (run) {
    var c = run.champ;
    if (!c || c.dead) return false;
    if (c.spin > 0) return false;
    return S.inBush(c.x, c.y) && (run.time - c.lastAttackT) > 0.8;
  };

  function canSee(run, viewer, target) {
    if (!target) return false;
    if (target.kind === 'champ') {
      if (target.dead) return false;
      if (target.team === 'ally' && S.isStealthed(run)) {
        if (U.dist(viewer.x, viewer.y, target.x, target.y) > 95) return false;
      }
    }
    return true;
  }

  function enemiesOf(run, team) {
    return run.ents.filter(function (e) { return !e.dead && e.hp > 0 && e.team !== team; });
  }

  function nearest(run, e, range, filter) {
    var best = null, bd = range * range;
    for (var i = 0; i < run.ents.length; i++) {
      var o = run.ents[i];
      if (o.dead || o.hp <= 0 || o.team === e.team || o === e) continue;
      if (filter && !filter(o)) continue;
      if (!canSee(run, e, o)) continue;
      var d = U.dist2(e.x, e.y, o.x, o.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  S.nearest = nearest;

  function targetable(e) {
    return e.kind === 'minion' || e.kind === 'champ' || e.kind === 'tower' ||
      e.kind === 'turret' || e.kind === 'boss' || e.kind === 'captain' ||
      e.kind === 'cannon' || e.kind === 'nexus' || e.kind === 'portal';
  }

  /* ======================================================================
   * Attacks
   * ====================================================================*/
  function projectile(run, src, tgt, o) {
    o = o || {};
    var speed = o.speed || 820;
    var d = U.norm(tgt.x - src.x, tgt.y - src.y);
    run.projs.push({
      x: src.x + d.x * 16, y: src.y + d.y * 16 - 8,
      vx: d.x * speed, vy: d.y * speed, speed: speed,
      team: src.team, owner: src, target: tgt, homing: true,
      dmg: o.dmg || 10, dmgType: o.dmgType || 'phys', kind: o.kind || 'bolt',
      r: o.r || 7, life: o.life || 1.6, crit: !!o.crit,
      pierce: false, hit: null, color: o.color || '#9fe8ff',
      source: o.source || 'aa', skill: o.skill || null
    });
  }
  S.projectile = projectile;

  function meleeSwing(run, e, tgt, dmg, opt) {
    opt = opt || {};
    fx(run, 'slash', e.x, e.y, { ang: U.angle(e.x, e.y, tgt.x, tgt.y), life: 0.2, color: opt.color || '#ffe6b0', r: (e.r || 20) + 22 });
    S.damage(run, e, tgt, dmg, { type: opt.type || 'phys', source: opt.source || 'aa', crit: opt.crit });
  }

  function attack(run, e, tgt, opt) {
    opt = opt || {};
    e.atkAnim = 0.24;
    e.facing = U.norm(tgt.x - e.x, tgt.y - e.y);
    var ranged = e.range > 150;
    if (e.kind === 'champ') {
      var isRanger = e.champId === 'ranger';
      var crit = false;
      var stealth = S.isStealthed(run);
      if (isRanger) {
        crit = run.rng() < (e.critChance || 0);
        if (stealth) crit = true;
        var dmg = e.ad * (crit ? e.critDmg : 1) * e.damageMul;
        projectile(run, e, tgt, { dmg: dmg, kind: 'arrow', speed: 980, crit: crit, color: crit ? '#ffd166' : '#9fe8ff', source: 'aa' });
        if (stealth) { text(run, e.x, e.y - 54, '매복!', '#ffd166', { life: 0.9, size: 14 }); run.hitstop = Math.max(run.hitstop, 0.05); }
        /* 3-hit lightning */
        e.combo = (e.combo || 0) + 1;
        if (e.aaMagic && e.combo % 3 === 0) {
          S.damage(run, e, tgt, e.aaMagic, { type: 'magic', source: 'skill' });
          fx(run, 'lightning', tgt.x, tgt.y, { life: 0.3, color: '#b9a2ff' });
        }
        /* sheen */
        if (e.sheenReady && e.onHitMagic) {
          S.damage(run, e, tgt, e.onHitMagic, { type: 'magic', source: 'skill' });
          fx(run, 'sheen', tgt.x, tgt.y, { life: 0.3 });
          e.sheenReady = false;
        }
      } else {
        /* Bruiser cleave */
        crit = run.rng() < (e.critChance || 0);
        if (stealth) crit = true;
        var ang = U.angle(e.x, e.y, tgt.x, tgt.y);
        var hitCount = 0;
        for (var i = 0; i < run.ents.length && hitCount < 3; i++) {
          var o = run.ents[i];
          if (o.dead || o.hp <= 0 || o.team === e.team || o === e) continue;
          if (!targetable(o)) continue;
          if (U.dist(e.x, e.y, o.x, o.y) > e.range + o.r) continue;
          var oa = U.angle(e.x, e.y, o.x, o.y);
          if (Math.abs(U.angDiff(ang, oa)) > 0.85 && lineHit(e, o, ang) === false) continue;
          hitCount++;
          var d2 = e.ad * (crit ? e.critDmg : 1) * e.damageMul * (o === tgt ? 1 : 0.62);
          S.damage(run, e, o, d2, { type: 'phys', source: 'aa', crit: crit });
          if (e.sheenReady && e.onHitMagic) {
            S.damage(run, e, o, e.onHitMagic, { type: 'magic', source: 'skill' });
            e.sheenReady = false;
          }
        }
        fx(run, 'cleave', e.x, e.y, { ang: ang, life: 0.26, r: e.range + 14 });
        if (stealth) { text(run, e.x, e.y - 54, '매복!', '#ffd166', { life: 0.9, size: 14 }); run.hitstop = Math.max(run.hitstop, 0.05); }
      }
      e.lastAttackT = run.time;
      e.stealth = false;
      emit(run, 'aa', { champ: e.champId });
      return;
    }

    if (ranged) {
      var pdmg = e.kind === 'tower' && e.dmgNow ? e.dmgNow : e.dmg;
      projectile(run, e, tgt, {
        dmg: pdmg, kind: e.kind === 'tower' ? 'turretbolt' : (e.kind === 'turret' ? 'laser' : 'bolt'),
        speed: e.kind === 'tower' ? 900 : 700, color: e.team === 'ally' ? '#8ff0ff' : '#ff8fb0',
        source: e.kind === 'tower' || e.kind === 'turret' ? 'tower' : 'aa'
      });
    } else {
      meleeSwing(run, e, tgt, e.dmg, { color: e.team === 'ally' ? '#bfefff' : '#ffb0c6' });
    }
  }

  function lineHit(e, o, ang) {
    /* allow cleave targets that are roughly in front */
    return Math.abs(U.angDiff(ang, U.angle(e.x, e.y, o.x, o.y))) < 1.15;
  }

  /* ======================================================================
   * Skills
   * ====================================================================*/
  function aimDir(run) {
    var c = run.champ, a = run.input.aim;
    if (a && typeof a.x === 'number') {
      var dx = a.x - c.x, dy = a.y - c.y;
      if (dx * dx + dy * dy > 25) return U.norm(dx, dy);
    }
    return { x: c.facing.x, y: c.facing.y };
  }
  S.aimDir = aimDir;

  function aimPoint(run, maxDist) {
    var c = run.champ, a = run.input.aim, dir = aimDir(run);
    var d = maxDist;
    if (a && typeof a.x === 'number') d = Math.min(maxDist, U.dist(c.x, c.y, a.x, a.y));
    return { x: c.x + dir.x * d, y: c.y + dir.y * d, dir: dir };
  }
  S.aimPoint = aimPoint;

  S.cast = function (run, slot) {
    var c = run.champ;
    if (!c || c.dead || run.phase !== 'combat') return { ok: false, reason: 'dead' };
    if (c.stun > 0) return { ok: false, reason: 'stun' };
    if (c.cds[slot] > 0) return { ok: false, reason: 'cd', left: c.cds[slot] };
    if (slot === 'r' && c.level < CFG.ultLevel) return { ok: false, reason: 'locked' };
    if (run.recall.active) { run.recall.active = false; }

    var dir = aimDir(run);
    var isRanger = c.champId === 'ranger';
    var ad = c.ad;
    var T = function (id) { return run.cards[id] || 0; };
    var ok = true;

    if (slot === 'q') {
      if (isRanger) {
        var dmg = (68 + 0.85 * ad) * c.qDmgMul;
        var shots = 1 + c.qExtra;
        for (var i = 0; i < shots; i++) {
          var ang = Math.atan2(dir.y, dir.x) + (shots > 1 ? (i - (shots - 1) / 2) * 0.14 : 0);
          var dd = { x: Math.cos(ang), y: Math.sin(ang) };
          run.projs.push({
            x: c.x + dd.x * 20, y: c.y + dd.y * 18 - 6,
            vx: dd.x * 900, vy: dd.y * 900, speed: 900,
            team: 'ally', owner: c, target: null, homing: false,
            dmg: dmg * (i === 0 ? 1 : 0.7), dmgType: 'magic', kind: 'qarrow',
            r: 15, life: 1.15, pierce: true, hit: {}, color: '#9fe8ff', source: 'skill', skill: 'q'
          });
        }
        fx(run, 'muzzle', c.x + dir.x * 26, c.y + dir.y * 26 - 6, { ang: Math.atan2(dir.y, dir.x), life: 0.2 });
      } else {
        /* Bruiser lunge thrust */
        var qr = 118 * (1 + 0.28 * c.qExtra);
        var qdmg = (86 + 1.0 * ad) * c.qDmgMul;
        var tx = c.x + dir.x * 92, ty = c.y + dir.y * 92;
        c.x = U.clamp(tx, 24, CFG.WORLD_W - 24);
        c.y = U.clamp(ty, 24, CFG.WORLD_H - 24);
        fx(run, 'thrust', c.x, c.y, { ang: Math.atan2(dir.y, dir.x), life: 0.3, r: qr });
        run.shake = Math.max(run.shake, 3);
        enemiesOf(run, 'ally').forEach(function (o) {
          if (!targetable(o)) return;
          if (U.dist(c.x, c.y, o.x, o.y) < qr + o.r) {
            S.damage(run, c, o, qdmg, { type: 'phys', source: 'skill' });
            if (o.kind === 'minion' || o.kind === 'champ' || o.kind === 'captain') {
              var kn = 58;
              o.x += dir.x * kn; o.y += dir.y * kn;
            }
          }
        });
      }
      c.sheenReady = !!c.onHitMagic;
      emit(run, 'q', { champ: c.champId });
    } else if (slot === 'w') {
      if (isRanger) {
        var pt = aimPoint(run, 400);
        var trapR = 108 * (1 + 0.06 * T('w_power'));
        run.zones.push({
          type: 'trap', team: 'ally', owner: c, x: pt.x, y: pt.y, r: trapR,
          life: 6.5, maxLife: 6.5, tick: 0, tickEvery: 0.55,
          dmg: (30 + 0.26 * ad) * c.wDmgMul, dmgType: 'magic', slow: 0.42 * (1 + 0.1 * T('w_power')),
          color: '#7fd9ff', color2: '#a78bfa'
        });
        fx(run, 'trapdrop', pt.x, pt.y, { life: 0.5, r: trapR });
      } else {
        var shieldAmt = c.maxHp * (0.18 + 0.03 * T('w_power'));
        c.shield = shieldAmt;
        c.shielT = 3.2;
        c.spin = 1.5;
        run.zones.push({
          type: 'spin', team: 'ally', owner: c, x: c.x, y: c.y, r: 138,
          life: 1.5, maxLife: 1.5, tick: 0, tickEvery: 0.3, follow: c,
          dmg: (20 + 0.24 * ad) * c.wDmgMul, dmgType: 'phys',
          color: '#ffb454', color2: '#ff7b3d'
        });
        fx(run, 'shieldpop', c.x, c.y, { life: 0.5 });
      }
      c.sheenReady = !!c.onHitMagic;
      emit(run, 'w', { champ: c.champId });
    } else if (slot === 'e') {
      if (isRanger) {
        var s0 = { x: c.x, y: c.y };
        var ex = c.x + dir.x * 262, ey = c.y + dir.y * 262;
        c.x = U.clamp(ex, 24, CFG.WORLD_W - 24);
        c.y = U.clamp(ey, 24, CFG.WORLD_H - 24);
        var edmg = (48 + 0.36 * ad) * c.eDmgMul;
        var eang = Math.atan2(dir.y, dir.x);
        enemiesOf(run, 'ally').forEach(function (o) {
          if (!targetable(o)) return;
          if (U.pointSegDist2(o.x, o.y, s0.x, s0.y, c.x, c.y) < Math.pow(34 + o.r, 2)) {
            S.damage(run, c, o, edmg, { type: 'magic', source: 'skill' });
          }
        });
        fx(run, 'dash', (s0.x + c.x) / 2, (s0.y + c.y) / 2, { ang: eang, life: 0.35, len: U.dist(s0.x, s0.y, c.x, c.y), color: '#8ff0ff' });
        run.shake = Math.max(run.shake, 2.5);
      } else {
        var pt2 = aimPoint(run, 320);
        var sx = c.x, sy = c.y;
        c.x = U.clamp(pt2.x, 24, CFG.WORLD_W - 24);
        c.y = U.clamp(pt2.y, 24, CFG.WORLD_H - 24);
        var stunR = 104;
        var edmg2 = (64 + 0.7 * ad) * c.eDmgMul;
        run.ents.slice().forEach(function (o) {
          if (o.dead || o.hp <= 0 || o.team === 'ally' || !targetable(o)) return;
          if (U.dist(c.x, c.y, o.x, o.y) < stunR + o.r) {
            S.damage(run, c, o, edmg2, { type: 'phys', source: 'skill' });
            if (o.kind !== 'tower' && o.kind !== 'portal' && o.kind !== 'nexus') o.stun = Math.max(o.stun, 0.95);
          }
        });
        fx(run, 'leap', (sx + c.x) / 2, (sy + c.y) / 2, { life: 0.4, sx: sx, sy: sy, ex: c.x, ey: c.y });
        fx(run, 'slam', c.x, c.y, { life: 0.45, r: stunR });
        run.shake = Math.max(run.shake, 7);
        run.hitstop = Math.max(run.hitstop, 0.03);
      }
      c.sheenReady = !!c.onHitMagic;
      emit(run, 'e', { champ: c.champId });
    } else if (slot === 'r') {
      if (isRanger) {
        var pt3 = aimPoint(run, 470);
        run.zones.push({
          type: 'rain', team: 'ally', owner: c, x: pt3.x, y: pt3.y, r: 208,
          life: 1.7, maxLife: 1.7, tick: 0, tickEvery: 0.22,
          dmg: (52 + 0.26 * ad) * c.rDmgMul, dmgType: 'magic',
          color: '#c9a7ff', color2: '#7fd9ff', rain: true
        });
        run.shake = Math.max(run.shake, 6);
        run.flash = Math.max(run.flash, 0.14);
        text(run, c.x, c.y - 70, '화살비', '#c9a7ff', { life: 1.2, size: 16 });
      } else {
        var rr = 205;
        var rdmg = (240 + 1.35 * ad) * c.rDmgMul;
        var dealt = 0;
        run.ents.slice().forEach(function (o) {
          if (o.dead || o.hp <= 0 || o.team === 'ally' || !targetable(o)) return;
          var d = U.dist(c.x, c.y, o.x, o.y);
          if (d < rr + o.r) {
            var bonus = (o.hp / o.maxHp < 0.25 && o.kind !== 'tower' && o.kind !== 'nexus' && o.kind !== 'portal') ? 1.5 : 1;
            dealt += S.damage(run, c, o, rdmg * bonus, { type: 'phys', source: 'skill' });
          }
        });
        S.heal(run, c, dealt * 0.18);
        fx(run, 'quake', c.x, c.y, { life: 0.8, r: rr });
        run.shake = 14; run.hitstop = Math.max(run.hitstop, 0.07); run.flash = Math.max(run.flash, 0.2);
        text(run, c.x, c.y - 74, '대격돌', '#ffb454', { life: 1.3, size: 17 });
      }
      c.sheenReady = !!c.onHitMagic;
      emit(run, 'r', { champ: c.champId });
    }

    if (ok) c.cds[slot] = S.skillCd(run, slot);
    return { ok: ok };
  };

  /* ======================================================================
   * Recall / pack opening
   * ====================================================================*/
  S.startRecall = function (run) {
    if (run.phase !== 'combat') return { ok: false, reason: 'phase' };
    if (run.champ.dead) return { ok: false, reason: 'dead' };
    if (run.packs <= 0) return { ok: false, reason: 'nopack' };
    if (run.pack) return { ok: false, reason: 'open' };
    run.recall.active = true;
    run.recall.t = 0;
    emit(run, 'recallstart', {});
    return { ok: true };
  };

  S.openPack = function (run) {
    if (run.packs <= 0) return null;
    run.packs -= 1;
    run.recall.active = false;
    run.recall.t = 0;
    return S.drawPack(run);
  };

  /* ======================================================================
   * Tower building
   * ====================================================================*/
  S.towerUnlocked = function (run, type) {
    var map = { laser: 'unlock_laser', frost: 'unlock_frost', barracks: 'unlock_barracks' };
    return (run.cards[map[type]] || 0) > 0;
  };

  S.buildTower = function (run, padIndex, type) {
    var pad = run.pads[padIndex];
    if (!pad) return { ok: false, reason: 'nopad' };
    if (pad.type) return { ok: false, reason: 'occupied' };
    if (!S.towerUnlocked(run, type)) return { ok: false, reason: 'locked' };
    var cost = CFG.towerBuildCost[type];
    if (run.gold < cost) return { ok: false, reason: 'gold', cost: cost };
    run.gold -= cost;
    pad.type = type;
    pad.level = 1;
    var t = { x: pad.x, y: pad.y, r: 26, hp: 700, maxHp: 700, dead: false, team: 'ally', kind: 'turret', padIndex: padIndex, lane: pad.lane, lvl: 1, tt: type };
    if (type === 'laser') { t.dmg = 26; t.baseDmg = 26; t.range = 268; t.as = 1.7; t.armor = 0.2; t.mr = 0.2; }
    else if (type === 'frost') { t.dmg = 19; t.baseDmg = 19; t.range = 236; t.as = 1.05; t.armor = 0.24; t.mr = 0.24; }
    else { t.dmg = 0; t.baseDmg = 0; t.range = 0; t.as = 0; t.armor = 0.32; t.mr = 0.32; t.spawnCd = 5; }
    var ent = mk(t);
    pad.ent = ent;
    run.ents.push(ent);
    run.stats.towersBuilt += 1;
    fx(run, 'build', pad.x, pad.y, { life: 0.7 });
    text(run, pad.x, pad.y - 44, (type === 'laser' ? '레이저 포탑' : type === 'frost' ? '빙결 포탑' : '대포 병영') + ' 건설', '#8ff0ff', { life: 1.4 });
    emit(run, 'build', { type: type });
    return { ok: true, cost: cost };
  };

  S.upgradeTower = function (run, padIndex) {
    var pad = run.pads[padIndex];
    if (!pad || !pad.ent || pad.ent.dead) return { ok: false, reason: 'empty' };
    if (pad.level >= 3) return { ok: false, reason: 'max' };
    var cost = CFG.towerUpgradeCost;
    if (run.gold < cost) return { ok: false, reason: 'gold', cost: cost };
    run.gold -= cost;
    pad.level += 1;
    var ent = pad.ent;
    ent.lvl = pad.level;
    ent.maxHp = Math.round(700 * (1 + (pad.level - 1) * 0.5));
    ent.hp = ent.maxHp;
    if (ent.tt === 'laser') { ent.baseDmg = 26 * (1 + (pad.level - 1) * 0.65); ent.dmg = ent.baseDmg; ent.as = 1.7 + (pad.level - 1) * 0.15; }
    if (ent.tt === 'frost') { ent.baseDmg = 19 * (1 + (pad.level - 1) * 0.55); ent.dmg = ent.baseDmg; ent.range = 236 + (pad.level - 1) * 16; }
    if (ent.tt === 'barracks') { ent.spawnCd = Math.max(4, 6 - pad.level); }
    fx(run, 'build', pad.x, pad.y, { life: 0.6 });
    text(run, pad.x, pad.y - 44, '포탑 Lv.' + pad.level, '#ffd166', { life: 1.3 });
    emit(run, 'upgrade', {});
    return { ok: true, cost: cost };
  };

  /* tower damage multiplier applied at fire time */
  function towerFireDmg(run, t) {
    var mul = run.towerDmgMul;
    if (t.tt === 'laser' && run.cards.unlock_laser) mul *= 1 + 0.25 * (run.cards.unlock_laser - 1);
    if (t.tt === 'frost' && run.cards.unlock_frost) mul *= 1 + 0.25 * (run.cards.unlock_frost - 1);
    return t.dmg * mul;
  }

  /* ======================================================================
   * Per-entity updates
   * ====================================================================*/
  function updateChamp(run, dt) {
    var c = run.champ;
    if (c.dead) {
      c.respawn -= dt;
      if (c.respawn <= 0) {
        c.dead = false;
        c.hp = c.maxHp;
        c.shield = 0;
        c.x = CFG.nexus.x;
        c.y = CFG.nexus.y - 132;
        c.cds.q = c.cds.w = c.cds.e = c.cds.r = 0;
        fx(run, 'respawn', c.x, c.y, { life: 0.9 });
        text(run, c.x, c.y - 60, '부활', '#8ff0ff', { life: 1.3 });
        emit(run, 'respawn', {});
      }
      return;
    }
    for (var k in c.cds) if (c.cds[k] > 0) c.cds[k] = Math.max(0, c.cds[k] - dt);
    if (c.shielT > 0) { c.shielT -= dt; if (c.shielT <= 0) c.shield = 0; }
    if (c.spin > 0) c.spin -= dt;
    if (c.stun > 0) { c.stun -= dt; return; }

    var mv = run.input.move || { x: 0, y: 0 };
    var ml = Math.sqrt(mv.x * mv.x + mv.y * mv.y);
    if (ml > 1) { mv.x /= ml; mv.y /= ml; ml = 1; }
    if (ml > 0.01) {
      var sp = c.speed;
      if (S.inRiver(c.x, c.y)) sp *= 0.9;
      var nx = c.x + mv.x * sp * dt;
      var ny = c.y + mv.y * sp * dt;
      c.x = U.clamp(nx, 26, CFG.WORLD_W - 26);
      c.y = U.clamp(ny, 26, CFG.WORLD_H - 26);
      c.facing = { x: mv.x / (ml || 1), y: mv.y / (ml || 1) };
      c.moving = true;
      c.animT += dt * 9;
    } else {
      c.moving = false;
      c.animT += dt * 2.2;
    }

    /* recall channel */
    if (run.recall.active) {
      run.recall.t += dt;
      if (run.recall.t >= run.recall.dur) {
        S.openPack(run);
        emit(run, 'packready', { rarity: run.pack ? run.pack.rarity : 0 });
        run.pauseRequest = 'pack';
      }
    }

    /* auto attack */
    if (c.atkCd > 0) c.atkCd -= dt;
    if (c.atkCd <= 0 && !run.recall.active) {
      var tgt = nearest(run, c, c.range + 26, targetable);
      if (tgt) { attack(run, c, tgt, {}); c.atkCd = 1 / Math.max(0.35, c.as); }
    }
    if (c.atkAnim > 0) c.atkAnim -= dt;
    if (c.hitFlash > 0) c.hitFlash -= dt;

    /* stealth tracking */
    c.bushTime = S.inBush(c.x, c.y) ? c.bushTime + dt : 0;
    c.stealth = S.isStealthed(run);

    /* spin zone follows champion */
    /* (zone handles follow) */
  }

  function marchAlongLane(run, e, dt) {
    var path = CFG.LANES[e.lane];
    if (!path) return;
    e.t = U.clamp(e.t + e.dir * (e.speed * dt) / path.length, 0, 1);
    var p = path.at(e.t);
    e.x = p.x;
    e.y = p.y;
    e.laneAng = p.ang;
  }

  function moveToward(e, tx, ty, dt, stopAt) {
    var d = U.dist(e.x, e.y, tx, ty);
    if (d <= stopAt) return true;
    var sp = e.speed * (e.slowT > 0 ? (1 - e.slowAmt) : 1);
    var step = Math.min(d - stopAt, sp * dt);
    var n = U.norm(tx - e.x, ty - e.y);
    e.x += n.x * step;
    e.y += n.y * step;
    e.facing = n;
    e.animT += dt * 8;
    return d - step <= stopAt + 0.5;
  }

  function updateLaneUnit(run, e, dt) {
    if (e.stun > 0) { e.stun -= dt; return; }
    var tgt = e.target;
    if (tgt && (tgt.dead || tgt.hp <= 0 || U.dist(e.x, e.y, tgt.x, tgt.y) > 420 || !canSee(run, e, tgt))) tgt = null;
    if (!tgt) {
      var isCaptain = e.kind === 'captain';
      tgt = nearest(run, e, isCaptain ? 420 : 265, targetable);
      if (isCaptain && !tgt) {
        /* captains hunt the champion from further away */
        var c = run.champ;
        if (!c.dead && canSee(run, e, c) && U.dist(e.x, e.y, c.x, c.y) < 520) tgt = c;
      }
      e.target = tgt;
    }

    var base = e.team === 'enemy' ? run.nexusEnt : run.portalEnt;
    if (tgt) {
      var inRange = U.dist(e.x, e.y, tgt.x, tgt.y) <= e.range + tgt.r + 2;
      if (inRange) {
        if (e.atkCd <= 0) {
          attack(run, e, tgt, {});
          e.atkCd = 1 / Math.max(0.3, e.as);
        }
      } else {
        moveToward(e, tgt.x, tgt.y, dt, e.range * 0.85);
      }
    } else {
      /* march */
      if (e.t <= 0.001 || e.t >= 0.999) {
        e.atEnd = true;
      }
      if (!e.atEnd) {
        marchAlongLane(run, e, dt);
        if (e.t >= 0.999 || e.t <= 0.001) e.atEnd = true;
      } else {
        /* approach the enemy base */
        var d = U.dist(e.x, e.y, base.x, base.y);
        if (d <= e.range + base.r + 6) {
          if (e.atkCd <= 0) { attack(run, e, base, {}); e.atkCd = 1 / Math.max(0.3, e.as); }
        } else {
          moveToward(e, base.x, base.y, dt, e.range + base.r - 4);
        }
      }
    }
    if (e.atkCd > 0) e.atkCd -= dt;
  }

  function updateTower(run, e, dt) {
    if (e.atkCd > 0) e.atkCd -= dt;
    var tgt = nearest(run, e, e.range, targetable);
    if (tgt) {
      if (e.rampTarget !== tgt.id) { e.rampTarget = tgt.id; e.towerRamp = 0; }
    } else {
      e.rampTarget = 0; e.towerRamp = 0;
    }
    if (tgt && e.atkCd <= 0) {
      var ramp = 1 + 0.22 * Math.min(4, e.towerRamp || 0);
      e.dmgNow = Math.round(e.dmg * ramp);
      attack(run, e, tgt, {});
      e.towerRamp = Math.min(4, (e.towerRamp || 0) + 1);
      e.atkCd = 1 / Math.max(0.3, e.as);
      e.facing = U.norm(tgt.x - e.x, tgt.y - e.y);
      if (e.towerRamp >= 3 && tgt.kind === 'champ') {
        text(run, e.x, e.y - 110, '포탑 과열!', '#ff9f68', { life: 0.7, size: 12 });
      }
    }
    if (e.atkAnim > 0) e.atkAnim -= dt;
  }

  function updateTurret(run, e, dt) {
    if (e.dead) return;
    if (e.atkCd > 0) e.atkCd -= dt;
    if (e.tt === 'barracks') {
      e.spawnCd -= dt;
      if (e.spawnCd <= 0) {
        e.spawnCd = Math.max(4.5, 7 - e.lvl);
        var m = S.spawnMinion(run, { team: 'ally', lane: e.lane, kind: 'cannon', t: 0.985 });
        m.x = e.x + (run.rng() - 0.5) * 20; /* 시뮬: run.rng (스펙 §3.3-5) */
        m.y = e.y + 12;
        m.t = 0.985 - e.lane * 0; /* begin close to pad */
        var path = CFG.LANES[e.lane];
        m.t = U.clamp(path.nearestT(e.x, e.y).t, 0.01, 0.99);
        fx(run, 'build', m.x, m.y, { life: 0.4 });
        emit(run, 'spawncannon', {});
      }
      return;
    }
    var range = e.range * run.towerRangeMul;
    var tgt = nearest(run, e, range, targetable);
    if (tgt && e.atkCd <= 0) {
      var dmg = towerFireDmg(run, e);
      e.atkAnim = 0.18;
      e.facing = U.norm(tgt.x - e.x, tgt.y - e.y);
      if (e.tt === 'laser') {
        run.projs.push({
          x: e.x, y: e.y - 26, vx: 0, vy: 0, team: 'ally', owner: e, target: tgt, homing: true, speed: 1500,
          dmg: dmg, dmgType: 'phys', kind: 'laser', r: 6, life: 1, color: '#6ff0ff', source: 'tower'
        });
      } else {
        /* frost: slow pulse projectile */
        run.projs.push({
          x: e.x, y: e.y - 26, vx: 0, vy: 0, team: 'ally', owner: e, target: tgt, homing: true, speed: 780,
          dmg: dmg, dmgType: 'magic', kind: 'frost', r: 9, life: 1.4, slow: 0.35 + 0.1 * ((run.cards.unlock_frost || 1) - 1),
          color: '#a7e8ff', source: 'tower'
        });
      }
      e.atkCd = 1 / Math.max(0.3, e.as);
    }
    if (e.atkAnim > 0) e.atkAnim -= dt;
  }

  function updateBoss(run, e, dt) {
    if (e.atkCd > 0) e.atkCd -= dt;
    if (e.stun > 0) { e.stun -= dt; return; }
    var c = run.champ;
    var dToPit = U.dist(e.x, e.y, e.homeX, e.homeY);
    var canAggro = !c.dead && canSee(run, e, c) && U.dist(e.x, e.y, c.x, c.y) < 430;
    if (!canAggro) {
      if (e.aggro) {
        if (dToPit > 8) moveToward(e, e.homeX, e.homeY, dt * 1.3, 4);
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.09 * dt);
        if (dToPit < 12) e.aggro = false;
      }
      return;
    }
    e.aggro = true;
    var d = U.dist(e.x, e.y, c.x, c.y);
    if (d > e.range - 10) moveToward(e, c.x, c.y, dt, e.range - 16);
    else if (e.atkCd <= 0) {
      attack(run, e, c, {});
      e.atkCd = 1 / Math.max(0.3, e.as);
      run.shake = Math.max(run.shake, 4);
    }
    /* breath attack every few seconds */
    e.breathCd -= dt;
    if (e.breathCd <= 0 && d < 520) {
      e.breathCd = 7.5;
      var ang = U.angle(e.x, e.y, c.x, c.y);
      var self = this;
      run.zones.push({
        type: 'breath', team: 'enemy', owner: e, x: c.x, y: c.y, r: 96,
        life: 0.7, maxLife: 0.7, tick: 0, tickEvery: 0.2,
        dmg: e.dmg * 0.5, dmgType: 'magic', color: '#ff7b3d', color2: '#ffd166'
      });
      fx(run, 'breath', e.x, e.y, { ang: ang, life: 0.5, len: d });
      emit(run, 'bossbreath', {});
    }
  }

  /* ======================================================================
   * Projectiles & zones
   * ====================================================================*/
  function updateProjs(run, dt) {
    for (var i = 0; i < run.projs.length; i++) {
      var p = run.projs[i];
      p.life -= dt;
      if (p.life <= 0) { p.dead = true; continue; }
      if (p.homing && p.target && !p.target.dead && p.target.hp > 0) {
        var n = U.norm(p.target.x - p.x, p.target.y - p.y);
        p.vx = n.x * p.speed; p.vy = n.y * p.speed;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -40 || p.x > CFG.WORLD_W + 40 || p.y < -40 || p.y > CFG.WORLD_H + 40) { p.dead = true; continue; }

      for (var j = 0; j < run.ents.length; j++) {
        var e = run.ents[j];
        if (e.dead || e.hp <= 0 || e.team === p.team) continue;
        if (!targetable(e)) continue;
        if (p.pierce) { if (p.hit[e.id]) continue; }
        else if (p.homing && p.target && e !== p.target && e.kind !== 'nexus' && e.kind !== 'portal') continue;
        var rr = p.r + e.r;
        if (U.dist2(p.x, p.y, e.x, e.y) <= rr * rr) {
          S.damage(run, p.owner, e, p.dmg, { type: p.dmgType, source: p.source, crit: p.crit, magic: p.dmgType === 'magic' });
          if (p.slow) { e.slowT = 1.5; e.slowAmt = Math.max(e.slowAmt, p.slow); }
          if (p.pierce) { p.hit[e.id] = true; }
          else { p.dead = true; }
          if (p.kind === 'arrow' || p.kind === 'qarrow' || p.kind === 'bolt' || p.kind === 'spear') {
            fx(run, 'projectilehit', p.x, p.y, { life: 0.22, color: p.color });
          }
          break;
        }
      }
    }
    run.projs = run.projs.filter(function (p) { return !p.dead; });
  }

  function updateZones(run, dt) {
    for (var i = 0; i < run.zones.length; i++) {
      var z = run.zones[i];
      z.life -= dt;
      if (z.follow) { z.x = z.follow.x; z.y = z.follow.y; }
      if (z.life <= 0) { z.dead = true; continue; }
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = z.tickEvery;
        for (var j = 0; j < run.ents.length; j++) {
          var e = run.ents[j];
          if (e.dead || e.hp <= 0 || e.team === z.team) continue;
          if (!targetable(e)) continue;
          if (U.dist(z.x, z.y, e.x, e.y) <= z.r + e.r * 0.6) {
            S.damage(run, z.owner, e, z.dmg, { type: z.dmgType, source: 'skill', magic: z.dmgType === 'magic' });
            if (z.slow) { e.slowT = 1.2; e.slowAmt = Math.max(e.slowAmt, z.slow); }
          }
        }
        if (z.rain) {
          for (var k = 0; k < 3; k++) {
            fx(run, 'rainarrow', z.x + (run.fxRng() - 0.5) * z.r * 1.7, z.y + (run.fxRng() - 0.5) * z.r * 1.7, { life: 0.3 });
          }
        }
      }
    }
    run.zones = run.zones.filter(function (z) { return !z.dead; });
  }

  /* ======================================================================
   * Main update
   * ====================================================================*/
  S.update = function (run, dt) {
    if (!run || run.phase === 'ended') return;
    if (run.paused) return;
    dt = Math.min(dt || 0.016, 0.05);
    if (run.hitstop > 0) { run.hitstop -= dt; return; }
    run.time += dt;

    if (run.shake > 0) run.shake = Math.max(0, run.shake - dt * 26);
    if (run.flash > 0) run.flash = Math.max(0, run.flash - dt * 1.6);
    if (run.buffs.baron > 0) {
      run.buffs.baron -= dt;
      if (run.buffs.baron <= 0) { run.buffs.baron = 0; S.recompute(run); }
    }

    /* slow timers on all entities */
    for (var i = 0; i < run.ents.length; i++) {
      var e = run.ents[i];
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowAmt = 0; }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    updateChamp(run, dt);

    for (var j = 0; j < run.ents.length; j++) {
      var u = run.ents[j];
      if (u.dead || u.hp <= 0) continue;
      if (u.kind === 'minion' || u.kind === 'captain' || u.kind === 'cannon') updateLaneUnit(run, u, dt);
      else if (u.kind === 'tower') updateTower(run, u, dt);
      else if (u.kind === 'turret') updateTurret(run, u, dt);
      else if (u.kind === 'boss') updateBoss(run, u, dt);
    }

    updateProjs(run, dt);
    updateZones(run, dt);

    /* fx / texts lifetimes (renderer only reads them) */
    for (var f = 0; f < run.fx.length; f++) run.fx[f].t += dt;
    run.fx = run.fx.filter(function (o) { return o.t < o.life; });
    for (var t = 0; t < run.texts.length; t++) run.texts[t].t += dt;
    run.texts = run.texts.filter(function (o) { return o.t < o.life; });

    if (run.portalEnt) run.portalEnt.sealed = S.portalSealed(run);

    /* the portal knits itself back together when left alone */
    if (run.phase === 'combat' && run.portalEnt && run.portalEnt.hp > 0 && run.portalEnt.hp < run.portalEnt.maxHp) {
      var pressure = false;
      for (var pi = 0; pi < run.ents.length; pi++) {
        var pe = run.ents[pi];
        if (!pe.dead && pe.team === 'ally' && pe.kind !== 'nexus' && U.dist(pe.x, pe.y, run.portalEnt.x, run.portalEnt.y) < 460) { pressure = true; break; }
      }
      if (!pressure) run.portalEnt.hp = Math.min(run.portalEnt.maxHp, run.portalEnt.hp + 28 * dt);
    }

    /* wave manager */
    if (run.phase === 'combat') {
      run.waveTimer -= dt;
      if (run.waveTimer <= 0) S.spawnWave(run);
      run.allyTimer -= dt;
      if (run.allyTimer <= 0) { S.spawnAllyWave(run); run.allyTimer = CFG.allyWave.every; }
    }

    /* cleanup dead entities (keep bases/towers references) */
    var pruned = [];
    for (var k = 0; k < run.ents.length; k++) {
      var en = run.ents[k];
      if (en.dead && en.kind !== 'champ' && en.kind !== 'nexus' && en.kind !== 'portal') continue;
      if (en.hp <= 0 && en.kind !== 'champ' && en.kind !== 'nexus' && en.kind !== 'portal') continue;
      pruned.push(en);
    }
    run.ents = pruned;

    /* keep references valid */
    run.nexusEnt = run.ents.indexOf(run.nexusEnt) >= 0 ? run.nexusEnt : null;
    run.portalEnt = run.ents.indexOf(run.portalEnt) >= 0 ? run.portalEnt : null;

    if (run.champ.hp <= 0 && !run.champ.dead) S.kill(run, run.champ, null);

    if (run.nexusEnt && run.nexusEnt.hp <= 0 && run.phase === 'combat') S.kill(run, run.nexusEnt, null);
    if (run.portalEnt && run.portalEnt.hp <= 0 && run.phase === 'combat') S.kill(run, run.portalEnt, null);
  };

  /* ======================================================================
   * Summary / debug helpers
   * ====================================================================*/
  S.summary = function (run) {
    return {
      won: run.result === 'win',
      wave: run.wave,
      kills: run.kills,
      cs: run.cs,
      gold: run.gold,
      time: run.time,
      level: run.champ.level,
      cards: Object.keys(run.cards).length,
      deaths: run.deaths
    };
  };

  S.grantEverything = function (run) {
    /* debug helper used by the E2E harness */
    CARDS.forEach(function (cd) { run.cards[cd.id] = cd.maxTier; });
    S.recompute(run);
    run.gold += 1200;
  };
