/* ============================================================================
 * 라인바운드 (Lanebound) — main.ts
 * Entry point: fixed-step loop, input, audio, HUD & Canvas 2D renderer.
 * ==========================================================================*/
/* eslint-disable no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original main.js port: logic fidelity first
import { createFixedStepLoop, TICK_SECONDS } from './core/loop';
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

  var touch = { active: false, id: null, cx: 0, cy: 0, vx: 0, vy: 0 };
  var isTouch = false;
  var aimFromMouse = false;
  var mouseWorld = { x: 0, y: 0 };
  var hintTimers = {};

  /* ======================================================================
   * Storage
   * ====================================================================*/
  function getStore() {
    try {
      if (window.localStorage) {
        var k = '__lb_test__';
        window.localStorage.setItem(k, '1');
        window.localStorage.removeItem(k);
        return window.localStorage;
      }
    } catch (e) { /* fall through */ }
    var mem = {};
    return {
      getItem: function (k) { return mem[k] === undefined ? null : mem[k]; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; }
    };
  }

  function saveMeta() { if (meta) Meta.save(store, meta); }

  /* ======================================================================
   * Screens
   * ====================================================================*/
  function goTitle() {
    mode = 'title';
    run = null;
    UI.showTitle(meta);
    UI.setPlaying(false);
  }

  function goSelect() {
    mode = 'select';
    UI.showSelect(meta);
    A.play('ui');
  }

  function startRun(champId) {
    run = S.createRun({ champId: champId, meta: meta, seed: IS_CI ? 42 : ((Date.now() >>> 0) || 42) });
    mode = 'playing';
    UI.hideTitle();
    UI.hide(document.getElementById('screenSelect'));
    UI.setPlaying(true);
    UI.setupHUD(run);
    R.updateCamera(run, 1, {});
    R.cam.x = run.champ.x;
    R.cam.y = run.champ.y - 40;
    A.resume();
    A.play('ui');
    UI.banner('WAVE 1', '두 라인을 지켜라', 2000);
    UI.hint(isTouch ? '왼쪽 스틱으로 이동 · 오른쪽 버튼으로 스킬' : 'WASD 이동 · QWER 스킬 · B 카드팩', 4200);
    hintTimers = {};
    UI._packOpen = false;
    saveMeta();
  }

  function togglePause() {
    if (mode !== 'playing' || !run) return;
    if (UI.isBuildOpen()) { UI.closeBuild(); return; }
    if (run.paused && !UI._packOpen) {
      run.paused = false;
      UI.closePause();
      UI.setPlaying(true);
      A.resume();
    } else if (!run.paused) {
      run.paused = true;
      UI.pauseOverlay(run);
      UI.setPlaying(false);
      A.play('ui');
    }
  }

  function resumeFromPause() {
    if (!run) return;
    run.paused = false;
    UI.closePause();
    UI.setPlaying(true);
    A.resume();
  }

  function quitRun() {
    if (!run) return;
    UI.closePause();
    finishRun(true);
  }

  function finishRun(quit) {
    if (!run || run._awarded) return;
    run._awarded = true;
    run.phase = 'ended';
    if (!run.result) run.result = 'lose';
    var summary = S.summary(run);
    var shards = Meta.award(meta, summary);
    saveMeta();
    mode = 'ended';
    run.paused = true;
    UI.endOverlay(run, summary, shards);
    UI.setPlaying(false);
    A.play(summary.won ? 'win' : 'lose');
  }

  /* ======================================================================
   * Card pack flow
   * ====================================================================*/
  function openPackUI() {
    if (!run || !run.pack) return;
    UI._packOpen = true;
    run.paused = true;
    UI.packOverlay(run);
  }

  function takePack() {
    if (!run || !run.pack) return;
    var results = S.takePack(run);
    results.forEach(function (r) {
      if (!r) return;
      Meta.discover(meta, r.id, r.tier);
    });
    saveMeta();
    UI._packOpen = false;
    UI.closePack();
    run.paused = false;
    UI.setPlaying(true);
    var names = results.filter(Boolean).map(function (r) {
      var cd = CARD_BY_ID[r.id];
      return cd.name + (r.maxed ? ' (환불)' : ' T' + r.tier);
    });
    if (names.length) UI.toast('획득 · ' + names.join(', '), '#c9f7ff');
    A.play('cardgain');
  }

  function rerollPack() {
    if (!run || !run.pack) return;
    var res = S.rerollPack(run);
    if (!res.ok) {
      UI.toast(res.reason === 'gold' ? '골드가 부족합니다' : '리롤할 수 없습니다', '#ff9f68');
      A.play('ui');
      return;
    }
    A.play('reroll');
    UI.renderPack(run);
  }

  /* ======================================================================
   * Skills
   * ====================================================================*/
  function castSlot(slot) {
    if (!run || mode !== 'playing' || run.paused) return;
    if (slot === 'b') {
      var r = S.startRecall(run);
      if (!r.ok) {
        if (r.reason === 'nopack') UI.hint('카드팩이 없습니다. 웨이브를 막아 팩을 획득하세요.', 2200);
        else if (r.reason === 'dead') UI.hint('부활을 기다리는 중입니다.', 1600);
        return;
      }
      A.play('ui');
      return;
    }
    var res = S.cast(run, slot);
    if (!res.ok && res.reason === 'locked') UI.hint('Lv.6에 궁극기가 해금됩니다.', 1800);
    if (!res.ok && res.reason === 'cd') UI.hint('쿨타임 ' + res.left.toFixed(1) + '초', 800);
  }

  /* ======================================================================
   * Build
   * ====================================================================*/
  function buildOnPad(padIndex, type) {
    if (!run) return;
    var res = S.buildTower(run, padIndex, type);
    if (!res.ok) {
      UI.toast(res.reason === 'gold' ? '골드가 부족합니다 (◈ ' + res.cost + ')' : '아직 해금되지 않았습니다', '#ff9f68');
    } else {
      UI.closeBuild();
    }
  }

  function upgradeOnPad(padIndex) {
    if (!run) return;
    var res = S.upgradeTower(run, padIndex);
    if (!res.ok) UI.toast(res.reason === 'gold' ? '골드가 부족합니다' : '업그레이드할 수 없습니다', '#ff9f68');
    else UI.closeBuild();
  }

  /* ======================================================================
   * Input
   * ====================================================================*/
  function moveFromKeys() {
    var mx = 0, my = 0;
    if (keys['a'] || keys['arrowleft'] || keys['ㅁ']) mx -= 1;
    if (keys['d'] || keys['arrowright'] || keys['ㅇ']) mx += 1;
    if (keys['w'] || keys['arrowup']) my -= 1;
    if (keys['s'] || keys['arrowdown']) my += 1;
    return { x: mx, y: my };
  }

  function bindInput() {
    document.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (e.key === ' ' || k.indexOf('arrow') === 0) e.preventDefault();
      if (k === 'tab') e.preventDefault();
      if (mode === 'playing' && run && !run.paused) {
        if (k === 'q' || k === 'w' || k === 'e' || k === 'r') { castSlot(k); return; }
        if (k === 'b') { castSlot('b'); return; }
        if (k === 'p' || k === 'escape') { togglePause(); return; }
      } else if (mode === 'playing' && run && run.paused && (k === 'p' || k === 'escape')) {
        if (!UI._packOpen) resumeFromPause();
        return;
      }
      if ((k === 'enter' || k === ' ') && mode === 'select') { startRun('ranger'); return; }
      keys[k] = true;
    });
    document.addEventListener('keyup', function (e) {
      keys[(e.key || '').toLowerCase()] = false;
    });

    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var rect = canvas.getBoundingClientRect();
      var p = R.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      mouseWorld = {
        x: U.clamp(p.x, 0, CFG.WORLD_W),
        y: U.clamp(p.y, 0, CFG.WORLD_H)
      };
      aimFromMouse = true;
      if (run) run.input.aim = { x: mouseWorld.x, y: mouseWorld.y };
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (mode !== 'playing' || !run || run.paused) return;
      var rect = canvas.getBoundingClientRect();
      var p = R.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      A.resume();
      /* build pad? */
      var best = null, bd = 80 * 80;
      run.pads.forEach(function (pad) {
        var d = U.dist2(p.x, p.y, pad.x, pad.y);
        if (d < bd) { bd = d; best = pad; }
      });
      if (best) {
        UI.popSign = true;
        UI.openBuild(best.index, run, e.clientX, e.clientY);
        A.play('ui');
        return;
      }
      UI.closeBuild();
      if (e.pointerType !== 'touch') {
        aimFromMouse = true;
        run.input.aim = { x: p.x, y: p.y };
      }
    });

    /* joystick */
    var stick = document.getElementById('stick');
    var knob = document.getElementById('stickKnob');
    if (stick) {
      var maxR = 46;
      function setStick(ev) {
        var rect = stick.getBoundingClientRect();
        var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        var dx = ev.clientX - cx, dy = ev.clientY - cy;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; d = maxR; }
        touch.vx = dx / maxR; touch.vy = dy / maxR;
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      }
      stick.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        touch.active = true; touch.id = ev.pointerId;
        stick.setPointerCapture(ev.pointerId);
        setStick(ev);
        A.resume();
      });
      stick.addEventListener('pointermove', function (ev) {
        if (!touch.active || ev.pointerId !== touch.id) return;
        ev.preventDefault();
        setStick(ev);
      });
      function endStick(ev) {
        if (ev.pointerId !== touch.id) return;
        touch.active = false; touch.vx = 0; touch.vy = 0;
        knob.style.transform = 'translate(0,0)';
      }
      stick.addEventListener('pointerup', endStick);
      stick.addEventListener('pointercancel', endStick);
    }

    window.addEventListener('resize', function () {
      R.resize();
      if (run) R.updateCamera(run, 1, {});
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { R.resize(); }, 260);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && mode === 'playing' && run && !run.paused) togglePause();
    });
  }

  /* ======================================================================
   * Aim assist (touch)
   * ====================================================================*/
  function updateAim() {
    if (!run) return;
    var c = run.champ;
    if (isTouch) {
      var t = S.nearest(run, c, 640, function (e) { return e.kind !== 'nexus' && e.kind !== 'portal'; });
      if (t) run.input.aim = { x: t.x, y: t.y };
      else run.input.aim = { x: c.x + c.facing.x * 180, y: c.y + c.facing.y * 180 };
    } else if (!aimFromMouse) {
      run.input.aim = { x: c.x + c.facing.x * 220, y: c.y + c.facing.y * 220 };
    }
  }

  /* ======================================================================
   * Events -> feedback
   * ====================================================================*/
  function drainEvents() {
    if (!run) return;
    for (var i = 0; i < run.events.length; i++) {
      var ev = run.events[i];
      A.fromEvent(ev);
      if (ev.type === 'wave') {
        var sub = ev.wave % 3 === 0 ? '정글 드래곤이 깨어난다' : (ev.wave % 3 === 1 ? '적 부대장 출현' : '라인을 지켜라');
        UI.banner('WAVE ' + ev.wave, sub, 1700);
      } else if (ev.type === 'levelup') {
        UI.toast('레벨 업 · Lv.' + ev.level, '#ffe08a');
      } else if (ev.type === 'ultunlock') {
        UI.banner('궁극기 해금', 'R — ' + run.def.skills.r.name, 1800);
      } else if (ev.type === 'towerkill') {
        UI.toast('적 포탑 파괴 · 카드팩 +1', '#ffd166');
      } else if (ev.type === 'boss') {
        UI.toast('드래곤 처치 · 공격력 증가 + 카드팩', '#ffb454');
      } else if (ev.type === 'champdeath') {
        UI.hint('쓰러졌습니다 — 8초 후 넥서스에서 부활합니다', 3000);
      } else if (ev.type === 'towerlost') {
        UI.toast('포탑이 파괴되었습니다', '#ff9f68');
      } else if (ev.type === 'build') {
        UI.toast('포탑 건설 완료', '#8ff0ff');
      } else if (ev.type === 'upgrade') {
        UI.toast('포탑 업그레이드', '#ffd166');
      }
    }
    run.events.length = 0;
  }

  /* ======================================================================
   * Hints
   * ====================================================================*/
  function tickHints() {
    if (!run || run.paused) return;
    var t = run.time;
    if (t > 6 && !hintTimers.b && run.packs > 0) {
      hintTimers.b = true;
      UI.hint(isTouch ? 'B 버튼으로 카드팩을 뜯을 수 있습니다' : 'B — 카드팩 뜯기 (1.2초 귀환)', 3600);
    }
    if (t > 15 && !hintTimers.pad && run.pads.every(function (p) { return !p.type; })) {
      hintTimers.pad = true;
      UI.hint(isTouch ? '터렛 패드를 탭해 포탑을 세우세요' : '터렛 패드를 클릭해 포탑을 세우세요', 3600);
    }
    if (run.wave >= 3 && !hintTimers.boss && run.buffs.baronKills === 0) {
      hintTimers.boss = true;
      UI.hint('중앙 정글의 드래곤을 사냥하면 강력한 버프를 얻습니다', 3600);
    }
  }

  /* ======================================================================
   * Loop
   * ====================================================================*/
  var elapsedSec = 0;
  var gameLoop = createFixedStepLoop({
    time: { now: function () { return performance.now(); } },
    update: function (_cmd) {
      var dt = TICK_SECONDS;
      elapsedSec += dt;
      if (mode === 'playing' && run) {
        if (!run.paused) {
          run.input.move = touch.active ? { x: touch.vx, y: touch.vy } : moveFromKeys();
          updateAim();
          S.update(run, dt);
          drainEvents();
          tickHints();
          if (run.pauseRequest === 'pack') {
            run.pauseRequest = null;
            openPackUI();
          }
        }
        R.updateCamera(run, dt);
        UI.updateHUD(run, dt);
        UI.refreshBuild(run);
        if (run.phase === 'ended') finishRun(false);
      } else if (mode === 'title' || mode === 'select' || mode === 'boot') {
        var ang = elapsedSec * 0.045;
        var target = {
          x: CFG.WORLD_W / 2 + Math.cos(ang) * 240,
          y: CFG.WORLD_H / 2 + Math.sin(ang * 0.8) * 180
        };
        R.updateCamera(null, dt, { freeTarget: target });
      } else if (mode === 'ended' && run) {
        R.updateCamera(run, dt);
      }
    },
    render: function (_alpha) {
      R.draw(run, TICK_SECONDS);
    },
  });

  /* ======================================================================
   * Debug hooks (used by the E2E harness and for screenshots)
   * ====================================================================*/
  function exposeDebug() {
    (window as unknown as Record<string, unknown>).__LB = {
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
      R.updateCamera(run, TICK_SECONDS);
      R.draw(run, TICK_SECONDS);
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
