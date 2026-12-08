/* ============================================================================
 * 라인바운드 (Lanebound) — ui/hud.ts
 * DOM layer ported from 2D original ui.js.
 * ==========================================================================*/
/* eslint-disable @typescript-eslint/no-explicit-any, no-var, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck — 2D original ui.js port: logic fidelity first
import { U } from '../core/util';
import { CFG, CHAMPIONS, RUNES, CARD_BY_ID, RARITY, CARDS, runeCost } from '../core/config';
import { State } from '../core/state';
import type { AudioEngine } from './audio';

export const UI: Record<string, any> = {};
let audio: AudioEngine;
export function setUIAudio(a: AudioEngine): void {
  audio = a;
}

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function show(node) { if (node) node.classList.remove('hidden'); }
  function hide(node) { if (node) node.classList.add('hidden'); }
  UI.show = show; UI.hide = hide;

  var H = {};
  var prev = {};

  /* crisp vector glyphs instead of emoji-presentation characters */
  var ICONS = {
    q: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21 15 9"/><path d="M9 21h12V9"/><path d="M15 9l6-6"/><path d="M13 3h8v8"/></svg>',
    w: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/><path d="M12 5.5 9.5 3M12 5.5 14.5 3M12 18.5 9.5 21M12 18.5 14.5 21"/></svg>',
    e: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5l7 7-7 7"/><path d="M13 5l7 7-7 7"/></svg>',
    r: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19"/><circle cx="12" cy="12" r="3.4"/></svg>',
    b: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="6" width="11" height="14" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v11"/><path d="M8.5 11.5 9.5 14l2.5.3-1.8 1.8.4 2.4-2.1-1.2-2.2 1.2.5-2.4L5 14.3l2.5-.3z"/></svg>'
  };
  UI.ICONS = ICONS;

  UI.init = function (on) {
    UI.on = on || {};
    H = {
      hud: $('hud'), title: $('screenTitle'), select: $('screenSelect'),
      pack: $('overlayPack'), pause: $('overlayPause'), end: $('overlayEnd'),
      runes: $('overlayRunes'), codex: $('overlayCodex'), help: $('overlayHelp'),
      build: $('buildMenu'), banner: $('banner'), toasts: $('toasts'), hint: $('hint'), minimap: $('minimap'),
      recall: $('recallRing'), skillbar: $('skillbar')
    };

    $('btnPlay').onclick = function () { if (UI.on.play) UI.on.play(); };
    $('btnRunes').onclick = function () { UI.openRunes(); };
    $('btnCodex').onclick = function () { UI.openCodex(); };
    $('btnHelp').onclick = function () { UI.showHelp(); };
    $('btnHelpClose').onclick = function () { UI.hide(H.help); };
    $('btnSelectBack').onclick = function () { if (UI.on.back) UI.on.back(); else UI.showTitle(UI.on.meta ? UI.on.meta() : null); };
    $('pauseBtn').onclick = function () { if (UI.on.pause) UI.on.pause(); };
    $('btnResume').onclick = function () { if (UI.on.resume) UI.on.resume(); };
    $('btnQuit').onclick = function () { if (UI.on.quit) UI.on.quit(); };
    $('btnSound').onclick = function () {
      if (UI.on.sound) {
        var on2 = UI.on.sound();
        $('btnSound').textContent = '소리: ' + (on2 ? '켜짐' : '꺼짐');
      }
    };
    $('btnTakeAll').onclick = function () { if (UI.on.take) UI.on.take(); };
    $('btnReroll').onclick = function () { if (UI.on.reroll) UI.on.reroll(); };
    $('btnAgain').onclick = function () { if (UI.on.again) UI.on.again(); };
    $('btnEndTitle').onclick = function () { if (UI.on.title) UI.on.title(); };
    $('btnEndRunes').onclick = function () { UI.openRunes(); };
    $('btnRunesClose').onclick = function () { UI.closeRunes(); };
    $('btnCodexClose').onclick = function () { UI.closeCodex(); };
    $('buildClose').onclick = function () { UI.closeBuild(); };

    /* skill buttons: pointerdown for low latency */
    Array.prototype.forEach.call(document.querySelectorAll('.skill'), function (b) {
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        var slot = b.getAttribute('data-slot');
        if (UI.on.skill) UI.on.skill(slot);
      });
    });

    var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      (('ontouchstart' in window) && Math.min(window.innerWidth, window.innerHeight) <= 820);
    if (coarse) document.body.classList.add('is-touch');
    window.addEventListener('pointerdown', function () { if (UI.on.firstTouch) UI.on.firstTouch(); }, { once: true });
  };

  /* ======================================================================
   * Title / select
   * ====================================================================*/
  UI.showTitle = function (meta) {
    hide(H.hud); hide(H.select); hide(H.pack); hide(H.pause); hide(H.end);
    hide(H.runes); hide(H.codex); hide(H.help); hide(H.build);
    show(H.title);
    UI.setPlaying(false);
    if (meta) {
      $('titleShards').textContent = meta.shards;
      $('titleBest').textContent = meta.bestWave;
      $('titleCards').textContent = Object.keys(meta.cards || {}).length;
    }
  };

  UI.hideTitle = function () { hide(H.title); };

  UI.showSelect = function (meta) {
    hide(H.title); hide(H.hud);
    show(H.select);
    UI.setPlaying(false);
    if (meta) $('selectShards').textContent = meta.shards;
    var grid = $('champGrid');
    grid.innerHTML = '';
    CHAMPIONS.forEach(function (def) {
      var card = el('div', 'champ-card ' + def.id);
      var art = el('div', 'champ-art');
      var cv = document.createElement('canvas');
      cv.width = 340; cv.height = 300;
      art.appendChild(cv);
      var body = el('div', 'champ-body');
      body.innerHTML =
        '<div class="champ-role">' + def.role + '</div>' +
        '<h3 class="champ-name">' + def.name + '</h3>' +
        '<p class="champ-tag">' + def.tagline + '</p>' +
        '<div class="champ-stats">' +
          '<div class="champ-stat"><b>' + def.hp + '</b>체력</div>' +
          '<div class="champ-stat"><b>' + def.ad + '</b>공격력</div>' +
          '<div class="champ-stat"><b>' + def.range + '</b>사거리</div>' +
          '<div class="champ-stat"><b>' + def.speed + '</b>이동</div>' +
        '</div>' +
        '<div class="champ-skills">' +
          ['q', 'w', 'e', 'r'].map(function (k) {
            var s = def.skills[k];
            return '<div class="champ-skill"><b>' + ICONS[k] + '</b><span>' + s.key + ' ' + s.name + '</span></div>';
          }).join('') +
        '</div>';
      var pick = el('button', 'btn primary champ-pick', '이 챔피언으로 시작');
      pick.onclick = function () { if (UI.on.select) UI.on.select(def.id); };
      body.appendChild(pick);
      card.appendChild(art);
      card.appendChild(body);
      card.onclick = function (ev) {
        if (ev.target === pick) return;
        if (UI.on.select) UI.on.select(def.id);
      };
      grid.appendChild(card);
      if (UI.on && UI.on.drawPortrait) UI.on.drawPortrait(cv, def.id, 1);
    });
    var rm = $('runeMini');
    if (rm && meta) {
      rm.innerHTML = RUNES.map(function (r) {
        return '<span>' + r.icon + ' ' + r.name.replace(' 룬', '') + ' <b>Lv.' + (meta.runes[r.id] || 0) + '</b></span>';
      }).join('') + '<span>◈ <b>' + meta.shards + '</b></span>';
    }
  };

  /* ======================================================================
   * HUD
   * ====================================================================*/
  UI.setPlaying = function (on) {
    document.body.classList.toggle('is-playing', !!on);
    if (on) show(H.hud); else hide(H.hud);
    if (!on) UI.closeBuild();
  };

  UI.setupHUD = function (run) {
    var def = run.def;
    $('hudChampName').textContent = def.name;
    $('hudLevel').textContent = run.champ.level;
    $('skillbar').querySelectorAll('.skill').forEach(function (b) {
      var slot = b.getAttribute('data-slot');
      var s = def.skills[slot];
      if (s) {
        b.querySelector('.sk-glyph').innerHTML = ICONS[slot] || s.icon;
        b.querySelector('.sk-tip').innerHTML = '<b>' + s.key + ' · ' + s.name + '</b>' + s.desc +
          '<em>' + (s.unlock ? 'Lv.' + s.unlock + ' 해금 · ' : '') + '쿨 ' + s.cd + '초</em>';
      }
      if (slot === 'b') {
        b.querySelector('.sk-glyph').innerHTML = ICONS.b;
        b.querySelector('.sk-tip').innerHTML = '<b>B · 카드팩 개봉</b>1.2초 귀환 후 카드팩을 뜯습니다.<em>보유한 팩만큼 반복 가능</em>';
      }
    });
    var pc = $('hudPortrait');
    if (pc && UI.on && UI.on.drawPortrait) UI.on.drawPortrait(pc, def.id, 1);
    prev = {};
    var ring = $('recallRing');
    ring.classList.remove('on');
  };

  function fmtTime(s) {
    s = Math.max(0, Math.ceil(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  UI.updateHUD = function (run, dt) {
    var c = run.champ;
    var nf = run.nexusEnt ? run.nexusEnt.hp / run.nexusEnt.maxHp : 0;
    var pf = run.portalEnt ? run.portalEnt.hp / run.portalEnt.maxHp : 0;
    if (prev.nf !== nf) { $('nexusFill').style.width = (nf * 100) + '%'; prev.nf = nf; }
    if (prev.pf !== pf) { $('portalFill').style.width = (pf * 100) + '%'; prev.pf = pf; }
    var hpF = c.hp / c.maxHp;
    if (prev.hp !== Math.round(c.hp)) {
      $('hpFill').style.width = (hpF * 100) + '%';
      $('hpText').textContent = Math.max(0, Math.round(c.hp)) + ' / ' + c.maxHp;
      prev.hp = Math.round(c.hp);
    }
    var xpNeed = CFG.xpNeed(c.level);
    var xpF = c.level >= CFG.maxLevel ? 1 : c.xp / xpNeed;
    if (prev.xpF !== Math.round(xpF * 100)) { $('xpFill').style.width = (xpF * 100) + '%'; prev.xpF = Math.round(xpF * 100); }
    if (prev.lvl !== c.level) {
      $('hudLevel').textContent = c.level;
      prev.lvl = c.level;
    }
    var wv = Math.max(1, run.wave);
    if (prev.wave !== wv) {
      $('waveNum').textContent = wv;
      prev.wave = wv;
    }
    var wt = fmtTime(run.waveTimer);
    if (prev.wt !== wt) { $('waveTimer').textContent = wt; prev.wt = wt; }
    var wf = 1 - U.clamp(run.waveTimer / Math.max(1, CFG.waveInterval), 0, 1);
    $('waveFill').style.width = (wf * 100) + '%';
    if (prev.gold !== run.gold) { $('goldNum').textContent = U.fmt(run.gold); prev.gold = run.gold; }
    if (prev.cs !== run.cs) { $('csNum').textContent = run.cs; prev.cs = run.cs; }
    if (prev.packs !== run.packs) { $('packNum').textContent = run.packs; prev.packs = run.packs; }

    /* cooldowns */
    ['q', 'w', 'e', 'r'].forEach(function (slot) {
      var b = H.skillbar.querySelector('.skill[data-slot="' + slot + '"]');
      if (!b) return;
      var cd = c.cds[slot], max = State.skillCd(run, slot);
      var pct = max > 0 ? U.clamp(cd / max, 0, 1) : 0;
      b.querySelector('.sk-cd').style.height = (pct * 100) + '%';
      var txt = b.querySelector('.sk-cdtext');
      txt.textContent = cd > 0 ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : '';
      var locked = slot === 'r' && c.level < CFG.ultLevel;
      b.classList.toggle('locked', locked);
    });
    if (H.minimap && (run.time - (UI._mmT || -1)) > 0.1) {
      UI._mmT = run.time;
      if (UI.on && UI.on.drawMinimap) UI.on.drawMinimap(H.minimap, run);
    }

    var bb = H.skillbar.querySelector('.skill[data-slot="b"]');
    if (bb) {
      bb.classList.toggle('locked', run.packs <= 0);
      bb.querySelector('.sk-lock').textContent = '팩 없음';
    }

    /* recall */
    if (run.recall.active) {
      H.recall.classList.add('on');
      var circ = H.recall.querySelector('circle');
      var p = U.clamp(run.recall.t / run.recall.dur, 0, 1);
      circ.style.strokeDashoffset = (107 * (1 - p)).toFixed(1);
    } else if (H.recall.classList.contains('on')) {
      H.recall.classList.remove('on');
    }
  };

  UI.updateBuildAfford = function (run) { /* reserved */ };

  UI.banner = function (main, sub, ms) {
    var b = H.banner;
    b.querySelector('.banner-main').textContent = main;
    b.querySelector('.banner-sub').textContent = sub || '';
    b.classList.add('on');
    clearTimeout(UI._bt);
    UI._bt = setTimeout(function () { b.classList.remove('on'); }, ms || 1800);
  };

  UI.toast = function (msg, color) {
    var t = el('div', 'toast', msg);
    if (color) t.style.color = color;
    H.toasts.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .3s, transform .3s';
      t.style.opacity = '0';
      t.style.transform = 'translateX(20px)';
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320);
    }, 1900);
    while (H.toasts.children.length > 4) H.toasts.removeChild(H.toasts.firstChild);
  };

  UI.hint = function (msg, ms) {
    if (!msg) { H.hint.classList.remove('show'); return; }
    H.hint.textContent = msg;
    H.hint.classList.add('show');
    clearTimeout(UI._ht);
    UI._ht = setTimeout(function () { H.hint.classList.remove('show'); }, ms || 3200);
  };

  /* ======================================================================
   * Pack overlay
   * ====================================================================*/
  UI.packOverlay = function (run) {
    show(H.pack);
    UI.setPlaying(false);
    UI.renderPack(run);
    audio.play('packdraw');
    audio.play(run.pack && run.pack.rarity >= 2 ? 'legendary' : 'cardgain');
  };

  UI.renderPack = function (run) {
    var stage = $('packStage');
    stage.innerHTML = '';
    var pack = run.pack;
    if (!pack) return;
    pack.cards.forEach(function (card, i) {
      var cd = CARD_BY_ID[card.id];
      var have = run.cards[card.id] || 0;
      var maxed = have >= cd.maxTier;
      var node = el('div', 'card dealt');
      node.setAttribute('data-rarity', cd.rarity);
      node.style.animationDelay = (i * 0.09) + 's';
      var badge = maxed ? '<span class="card-badge max">MAX · 환불</span>' :
        (have === 0 ? '<span class="card-badge">NEW</span>' : '<span class="card-badge up">TIER UP</span>');
      var tierNow = Math.min(cd.maxTier, have + 1);
      node.innerHTML =
          '<div class="card-back">' +
            '<span class="cb-rune">✧</span>' +
            '<span class="cb-brand">LANEBOUND</span>' +
          '</div>' +
          '<div class="card-face">' +
            '<div class="cf-top">' +
              '<span class="card-type">' + ({ skill: '스킬 변이', tower: '포탑 · 미니언', item: '전설 아이템' }[cd.type]) + '</span>' +
              '<span class="card-rarity">' + RARITY[cd.rarity].name + '</span>' +
            '</div>' +
            '<div class="card-glyph">' + cd.glyph + '</div>' +
            '<div class="card-name">' + cd.name + '</div>' +
            '<div class="card-desc">' + cd.desc(tierNow) + '</div>' +
            '<div class="cf-bottom">' + badge +
              (have > 0 ? '<span class="card-tier">T' + tierNow + '</span>' : '<span></span>') +
            '</div>' +
          '</div>';
      stage.appendChild(node);
      setTimeout(function () { node.classList.add('flip'); }, 260 + i * 190);
    });
    $('packSub').textContent = pack.rerolls > 0 ? '다시 뽑은 팩 · ' + (pack.rerolls + 1) + '번째' : '세 장의 카드가 빛을 기다리고 있다';
    var cost = State.rerollCost(run);
    $('rerollCost').textContent = cost;
    $('btnReroll').disabled = run.gold < cost;
    $('btnTakeAll').disabled = false;
    $('btnTakeAll').textContent = '모두 획득';
  };

  UI.closePack = function () {
    hide(H.pack);
  };

  /* ======================================================================
   * Pause / end
   * ====================================================================*/
  UI.pauseOverlay = function (run) {
    show(H.pause);
    $('pauseStats').innerHTML =
      '챔피언 <b>' + run.def.name + '</b> · Lv.<b>' + run.champ.level + '</b><br>' +
      '웨이브 <b>' + run.wave + '</b> · CS <b>' + run.cs + '</b> · 골드 <b>' + run.gold + '</b><br>' +
      '보유 카드 <b>' + Object.keys(run.cards).length + '</b>종 · 남은 팩 <b>' + run.packs + '</b>';
    $('btnSound').textContent = '소리: ' + (audio.enabled ? '켜짐' : '꺼짐');
  };

  UI.closePause = function () { hide(H.pause); };

  UI.endOverlay = function (run, summary, shards) {
    hide(H.pause); hide(H.pack);
    show(H.end);
    UI.setPlaying(false);
    var endCard = H.end.querySelector('.end-card') || H.end.firstChild;
    H.end.classList.toggle('defeat', !summary.won);
    $('endKicker').textContent = summary.won ? 'VICTORY' : 'DEFEAT';
    $('endTitle').textContent = summary.won ? '적 포탈을 부쉈다' : '넥서스가 무너졌다';
    $('endDesc').textContent = summary.won
      ? '두 라인을 지켜내고 마침내 포탈을 무너뜨렸습니다. 영혼 파편으로 룬을 강화해 더 깊이 들어가 보세요.'
      : '라인을 밀어붙이는 힘이 조금 모자랐습니다. 팩을 더 뜯고 포탑을 세워 다시 도전해 보세요.';
    $('endStats').innerHTML =
      '<div class="end-stat"><b>' + summary.wave + '</b><span>웨이브</span></div>' +
      '<div class="end-stat"><b>' + summary.cs + '</b><span>CS</span></div>' +
      '<div class="end-stat"><b>' + summary.kills + '</b><span>처치</span></div>' +
      '<div class="end-stat"><b>' + fmtTime(summary.time) + '</b><span>시간</span></div>';
    $('endShards').textContent = '+' + shards;
  };

  UI.closeEnd = function () { hide(H.end); };

  /* ======================================================================
   * Runes
   * ====================================================================*/
  UI.openRunes = function () {
    var meta = UI.on.meta ? UI.on.meta() : null;
    if (!meta) return;
    UI.renderRunes(meta);
    show(H.runes);
  };
  UI.closeRunes = function () { hide(H.runes); };

  UI.renderRunes = function (meta) {
    $('runeShards').textContent = meta.shards;
    var list = $('runeList');
    list.innerHTML = '';
    RUNES.forEach(function (r) {
      var lvl = meta.runes[r.id] || 0;
      var max = CFG.runeMax;
      var cost = runeCost(lvl);
      var row = el('div', 'rune-row');
      var pips = '';
      for (var i = 0; i < max; i++) pips += '<i class="' + (i < lvl ? 'on' : '') + '"></i>';
      row.innerHTML =
        '<div class="rune-ico" style="color:' + r.color + '">' + r.icon + '</div>' +
        '<div class="rune-info"><b>' + r.name + ' <span>Lv.' + lvl + '</span></b>' +
        '<span>' + r.desc + ' +' + Math.round(r.per * lvl * 100) + '%</span>' +
        '<div class="rune-pips">' + pips + '</div></div>';
      var btn = el('button', 'btn ghost rune-buy');
      if (lvl >= max) {
        btn.textContent = '최대';
        btn.disabled = true;
      } else {
        btn.innerHTML = '◈ ' + cost;
        btn.disabled = meta.shards < cost;
        btn.onclick = function () {
          if (UI.on.upgradeRune) {
            var res = UI.on.upgradeRune(r.id);
            if (res && res.ok) {
              audio.play('upgrade');
              UI.renderRunes(UI.on.meta());
            } else {
              audio.play('ui');
            }
          }
        };
      }
      row.appendChild(btn);
      list.appendChild(row);
    });
  };

  /* ======================================================================
   * Codex
   * ====================================================================*/
  UI.openCodex = function () {
    var meta = UI.on.meta ? UI.on.meta() : null;
    if (!meta) return;
    UI.renderCodex(meta);
    show(H.codex);
  };
  UI.closeCodex = function () { hide(H.codex); };

  UI.renderCodex = function (meta) {
    var grid = $('codexGrid');
    grid.innerHTML = '';
    var found = 0;
    CARDS.forEach(function (cd) {
      var m = meta.cards[cd.id];
      if (m) found++;
      var item = el('div', 'codex-item' + (m ? '' : ' locked'));
      item.setAttribute('data-r', cd.rarity);
      var tier = m ? m.tier : 1;
      item.innerHTML =
        '<div class="ci-type">' + ({ skill: '스킬', tower: '포탑', item: '아이템' }[cd.type]) + ' · ' + RARITY[cd.rarity].name + '</div>' +
        '<div class="ci-name">' + (m ? cd.name : '???') + '</div>' +
        '<div class="ci-desc">' + (m ? cd.desc(tier) : '아직 발견하지 못한 카드') + '</div>' +
        (m ? '<div class="ci-tier">발견 ' + m.count + '회 · 최고 T' + m.tier + '</div>' : '');
      grid.appendChild(item);
    });
    $('codexFound').textContent = found;
    $('codexTotal').textContent = CARDS.length;
  };

  UI.showHelp = function () { show(H.help); };

  /* ======================================================================
   * Build menu
   * ====================================================================*/
  UI.openBuild = function (padIndex, run, sx, sy) {
    var pad = run.pads[padIndex];
    if (!pad) return;
    var menu = H.build;
    var body = $('buildBody');
    body.innerHTML = '';
    var types = [
      { id: 'laser', name: '레이저 포탑', ico: '⌖', desc: '고속 단일 광선', card: 'unlock_laser' },
      { id: 'frost', name: '빙결 포탑', ico: '❄', desc: '광역 둔화', card: 'unlock_frost' },
      { id: 'barracks', name: '대포 병영', ico: '⚑', desc: '대포 병사 소환', card: 'unlock_barracks' }
    ];
    if (pad.type) {
      var box = el('div', 'rune-info');
      var name = { laser: '레이저 포탑', frost: '빙결 포탑', barracks: '대포 병영' }[pad.type];
      var dmg = pad.ent && pad.ent.tt !== 'barracks' ? ' · 공격력 ' + Math.round(pad.ent.dmg) : '';
      body.appendChild(el('div', 'build-title', name + ' Lv.' + pad.level + dmg));
      if (pad.level < 3) {
        var up = el('button', 'build-opt');
        up.innerHTML = '<span class="bo-ico">⬆</span><span class="bo-name">업그레이드<small>공격력 · 체력 강화</small></span><span class="bo-cost">◈ ' + CFG.towerUpgradeCost + '</span>';
        up.disabled = run.gold < CFG.towerUpgradeCost;
        up.onclick = function () { if (UI.on.upgradeTower) UI.on.upgradeTower(padIndex); };
        body.appendChild(up);
      } else {
        body.appendChild(el('div', 'build-title', '최대 레벨'));
      }
    } else {
      types.forEach(function (t) {
        var unlocked = (run.cards[t.card] || 0) > 0;
        var cost = CFG.towerBuildCost[t.id];
        var b = el('button', 'build-opt');
        b.innerHTML = '<span class="bo-ico">' + t.ico + '</span><span class="bo-name">' +
          (unlocked ? t.name : '???') + '<small>' + (unlocked ? t.desc : '카드로 해금 필요') + '</small></span>' +
          '<span class="bo-cost">◈ ' + cost + '</span>';
        b.disabled = !unlocked || run.gold < cost;
        b.onclick = function () { if (UI.on.build) UI.on.build(padIndex, t.id); };
        body.appendChild(b);
      });
    }
    menu.classList.remove('hidden');
    var r = H.build.getBoundingClientRect();
    var w = 214, h = menu.offsetHeight || 180;
    var left = U.clamp(sx + 14, 8, window.innerWidth - w - 8);
    var top = U.clamp(sy - h / 2, 8, window.innerHeight - h - 8);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    UI._openPad = padIndex;
  };

  UI.refreshBuild = function (run) {
    if (UI._openPad === undefined || UI._openPad === null) return;
    if (H.build.classList.contains('hidden')) return;
    var pad = run.pads[UI._openPad];
    var last = pad && pad._lastSig;
    var sig = pad ? (pad.type || 'none') + ':' + pad.level + ':' + run.gold : '';
    if (sig === last) return;
    if (pad) pad._lastSig = sig;
    var b = H.build.getBoundingClientRect();
    UI.openBuild(UI._openPad, run, b.left, b.top + b.height / 2);
  };

  UI.closeBuild = function () {
    UI._openPad = null;
    hide(H.build);
  };

  UI.isBuildOpen = function () { return !H.build.classList.contains('hidden'); };

  /* ======================================================================
   * Misc
   * ====================================================================*/
  UI.syncSound = function () { $('btnSound').textContent = '소리: ' + (audio.enabled ? '켜짐' : '꺼짐'); };
  UI.setShards = function (n) { $('titleShards').textContent = n; };


export default UI;
