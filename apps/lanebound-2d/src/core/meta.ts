/* eslint-disable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original port: logic fidelity first (spec 3), typing hardening at L1 @game/core (PR-B decision)
/* ============================================================================
 * 라인바운드 (Lanebound) — meta.js
 * Permanent progression: soul shards, rune page, card codex.
 * Storage is any {getItem,setItem} object (localStorage in the app, fake in tests).
 * ==========================================================================*/
  import { CFG, RUNES, CARD_BY_ID, runeCost } from './config.ts';

/* 라인바운드 core — meta.ts (2D 원본 TS 포트, PR-B)
 * 저장소는 {getItem,setItem} 주입 (StorageLike) */
export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; }

  var KEY = 'lanebound.meta.v2';

  export const Meta = {
    KEY: KEY,

    fresh: function () {
      return {
        v: 2,
        shards: 0,
        runes: { offense: 0, defense: 0, greed: 0 },
        cards: {},          /* id -> {count, tier} */
        runs: 0,
        wins: 0,
        bestWave: 0,
        bestCs: 0,
        bestTime: 0,
        totalShards: 0,
        introSeen: false
      };
    },

    sanitize: function (raw) {
      var m = Meta.fresh();
      if (!raw || typeof raw !== 'object') return m;
      if (typeof raw.shards === 'number' && isFinite(raw.shards)) m.shards = Math.max(0, Math.floor(raw.shards));
      if (raw.runes && typeof raw.runes === 'object') {
        for (var i = 0; i < RUNES.length; i++) {
          var id = RUNES[i].id;
          var v = raw.runes[id];
          m.runes[id] = (typeof v === 'number' && isFinite(v)) ? Math.max(0, Math.min(CFG.runeMax, Math.floor(v))) : 0;
        }
      }
      if (raw.cards && typeof raw.cards === 'object') {
        for (var k in raw.cards) {
          if (!CARD_BY_ID[k]) continue;
          var c = raw.cards[k] || {};
          m.cards[k] = {
            count: Math.max(1, Math.floor(c.count || 1)),
            tier: Math.max(1, Math.min(CARD_BY_ID[k].maxTier, Math.floor(c.tier || 1)))
          };
        }
      }
      ['runs', 'wins', 'bestWave', 'bestCs'].forEach(function (f) {
        if (typeof raw[f] === 'number' && isFinite(raw[f])) m[f] = Math.max(0, Math.floor(raw[f]));
      });
      if (typeof raw.bestTime === 'number' && isFinite(raw.bestTime)) m.bestTime = Math.max(0, raw.bestTime);
      if (typeof raw.totalShards === 'number' && isFinite(raw.totalShards)) m.totalShards = Math.max(0, Math.floor(raw.totalShards));
      m.introSeen = !!raw.introSeen;
      return m;
    },

    load: function (storage) {
      try {
        var raw = storage && storage.getItem(KEY);
        if (!raw) return Meta.fresh();
        return Meta.sanitize(JSON.parse(raw));
      } catch (e) {
        return Meta.fresh();
      }
    },

    save: function (storage, meta) {
      try {
        if (storage) storage.setItem(KEY, JSON.stringify(meta));
        return true;
      } catch (e) {
        return false;
      }
    },

    runeMult: function (meta, id) {
      var r = null;
      for (var i = 0; i < RUNES.length; i++) if (RUNES[i].id === id) r = RUNES[i];
      if (!r) return 0;
      var lvl = (meta && meta.runes && meta.runes[id]) || 0;
      return lvl * r.per;
    },

    upgradeRune: function (meta, id) {
      var lvl = (meta.runes[id] || 0);
      if (lvl >= CFG.runeMax) return { ok: false, reason: 'max' };
      var cost = runeCost(lvl);
      if (meta.shards < cost) return { ok: false, reason: 'shards', cost: cost };
      meta.shards -= cost;
      meta.runes[id] = lvl + 1;
      return { ok: true, level: lvl + 1, cost: cost };
    },

    /* Record a card in the codex. Returns previous tier for UI badges. */
    discover: function (meta, cardId, tier) {
      var prev = meta.cards[cardId];
      var maxT = CARD_BY_ID[cardId] ? CARD_BY_ID[cardId].maxTier : 1;
      if (!prev) {
        meta.cards[cardId] = { count: 1, tier: Math.min(maxT, tier || 1) };
        return { isNew: true, tier: Math.min(maxT, tier || 1) };
      }
      prev.count += 1;
      prev.tier = Math.max(prev.tier, Math.min(maxT, tier || 1));
      return { isNew: false, tier: prev.tier };
    },

    /* End-of-run reward. */
    award: function (meta, summary) {
      var s = summary || {};
      var shards = Math.floor((s.wave || 0) * 4 + (s.kills || 0) * 0.8 + (s.cs || 0) * 0.35 + (s.gold || 0) / 60);
      if (s.won) shards += 30;
      if (s.wave >= 10) shards += 8;
      shards = Math.max(3, shards);
      meta.shards += shards;
      meta.totalShards += shards;
      meta.runs += 1;
      if (s.won) meta.wins += 1;
      meta.bestWave = Math.max(meta.bestWave, s.wave || 0);
      meta.bestCs = Math.max(meta.bestCs, s.cs || 0);
      if (s.time) meta.bestTime = Math.max(meta.bestTime, s.time);
      return shards;
    }
  };
