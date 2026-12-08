/* ============================================================================
 * 라인바운드 (Lanebound) — main.ts
 * Entry point: fixed-step loop, input, audio, HUD & Canvas 2D renderer.
 * ==========================================================================*/
/* eslint-disable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original main.js port: logic fidelity first
import { createFixedStepLoop } from './core/loop';
import { CFG, CARD_BY_ID } from './core/config';
import { U } from './core/util';
import { Meta } from './core/meta';
import { State as S } from './core/state';
import { R } from './render/canvas2d';
import { attachGameHooks } from './render/metrics';
import { UI, setUIAudio } from './ui/hud';
import { createAudio } from './ui/audio';

const A = createAudio();
const IS_CI = import.meta.env.MODE === 'ci' || (typeof window !== 'undefined' && window.location.search.includes('autostart=1'));


  var canvas, ctx;
  var store = null;
  var meta = null;
  var run = null;
  var mode = 'boot';            /* boot | title | select | playing | ended */
  var keys = {};
  
  var gameLoop = createFixedStepLoop({
    step: function (dt) {
      if (mode === 'play' && run) {
        if (!run.paused) {
          applyInput();
          S.update(run, dt);
          drainEvents();
          if (run.ended && mode === 'play') endRun();
        } else {
          UI.refreshBuild(run);
        }
      }
      UI.updateHud(run);
    },
    render: function () {
      R.render(run, { padHover: padHover, showRanges: mode === 'play' });
    },
  });


  /* ======================================================================
   * Debug hooks (used by the E2E harness and for screenshots)
   * ====================================================================*/
  function exposeDebug() {
    g.__LB = {
      get run() { return run; },
      get mode() { return mode; },
      get meta() { return meta; },
      start: function (champId) { startRun(champId || 'ranger'); },
      grantCard: function (id) { if (run) { S.grantCard(run, id); } },
      grantAll: function () { if (run) S.grantEverything(run); },
      addGold: function (n) { if (run) run.gold += n; },
      addPacks: function (n) { if (run) run.packs += n; },
      openPack: function () { if (run) { run.packs = Math.max(1, run.packs); S.openPack(run); openPackUI(); } },
      spawnWave: function (n) { if (run) S.spawnWave(run, n); },
      placeTower: function (padIndex, type) { if (run) return S.buildTower(run, padIndex, type); },
      god: function () {
        if (!run) return;
        run.champ.maxHp = 99999; run.champ.hp = 99999;
        run.nexusEnt.hp = 999999; run.nexusEnt.maxHp = 999999;
      },
      teleport: function (x, y) { if (run) { run.champ.x = x; run.champ.y = y; } },
      teleportPad: function (i) { if (run) { var p = run.pads[i]; run.champ.x = p.x; run.champ.y = p.y + 70; } },
      setLevel: function (n) { if (run) { run.champ.level = n; S.recompute(run); run.champ.hp = run.champ.maxHp; } },
      cast: function (s) { if (run) return S.cast(run, s); },
      aim: function (x, y) { if (run) run.input.aim = { x: x, y: y }; },
      unseal: function () {
        if (!run) return;
        run.ents.filter(function (e) { return e.kind === 'tower' && e.team === 'enemy' && !e.dead; })
          .forEach(function (t) { S.kill(run, t, run.champ); });
      },
      win: function () {
        if (!run) return;
        this.unseal();
        run.portalEnt.hp = 1;
        S.damage(run, run.champ, run.portalEnt, 500, { type: 'phys' });
      },
      lose: function () { if (run) { run.nexusEnt.hp = 1; S.damage(run, null, run.nexusEnt, 500, { type: 'phys' }); } },
      step: function (seconds) {
        if (!run) return;
        var n = Math.ceil(seconds / (1 / 60));
        for (var i = 0; i < n; i++) { S.update(run, 1 / 60); drainEvents(); }
      },
      state: function () {
        return run ? {
          wave: run.wave, cs: run.cs, gold: run.gold, packs: run.packs,
          level: run.champ.level, hp: run.champ.hp, maxHp: run.champ.maxHp,
          cards: Object.keys(run.cards).length, phase: run.phase, result: run.result,
          paused: !!run.paused, ents: run.ents.length, pads: run.pads.map(function (p) { return p.type; }),
          time: run.time
        } : null;
      }
    };
  }

  /* ======================================================================
   * Boot
   * ====================================================================*/
  function boot() {
    canvas = document.getElementById('game');
    store = getStore();
    meta = Meta.load(store);

    isTouch = !!((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      (('ontouchstart' in window) && Math.min(window.innerWidth, window.innerHeight) <= 820));
    if (isTouch) document.body.classList.add('is-touch');

    R.init(canvas, { mobile: isTouch });

    setUIAudio(A);
    UI.init({
      meta: function () { return meta; },
      drawPortrait: function (cv, id, sc) { if (R.portrait) R.portrait(cv, id, sc); },
      drawMinimap: function (cv, r) { if (R.drawMinimap) R.drawMinimap(cv, r); },
      play: goSelect,
      back: goTitle,
      select: startRun,
      pause: togglePause,
      resume: resumeFromPause,
      quit: quitRun,
      take: takePack,
      reroll: rerollPack,
      again: function () {
        UI.closeEnd();
        var id = run ? run.champId : 'ranger';
        startRun(id);
      },
      title: function () { UI.closeEnd(); goTitle(); },
      sound: function () {
        A.setEnabled(!A.enabled);
        if (A.enabled) { A.resume(); A.startMusic(); }
        return A.enabled;
      },
      upgradeRune: function (id) {
        var res = Meta.upgradeRune(meta, id);
        saveMeta();
        return res;
      },
      build: buildOnPad,
      upgradeTower: upgradeOnPad,
      skill: castSlot,
      firstTouch: function () { A.resume(); A.startMusic(); }
    });

    bindInput();
    exposeDebug();
    if (IS_CI) {
      startRun('ranger');
      R.render(run, { padHover: padHover, showRanges: true });
    } else {
      goTitle();
    }
    if (import.meta.env.DEV || import.meta.env.MODE === 'ci') {
      attachGameHooks({ getDrawCalls: function () { return R.getDrawCalls(); }, loop: gameLoop });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) gameLoop.stop();
      else gameLoop.start();
    });
    gameLoop.start();

    /* resize after fonts settle */
    setTimeout(function () { R.resize(); }, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
