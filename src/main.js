// ---------------------------------------------------------------
// صلاح الدين - bootstrap, input, main loop
// ---------------------------------------------------------------
import { Assets, clamp, isoToScreen, screenToIso, TILE_W } from './util.js';
import { Art, Villager, Sheets } from './artsprites.js';
import { Game, BUILDINGS, UNITS } from './game.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { unlock as unlockAudio, play as playSfx, setMuted, isMuted, setMusic, isMusic } from './audio.js';
import { Net } from './net.js';

const errbox = document.getElementById('errbox');
function showErr(msg) {
  errbox.style.display = 'block';
  errbox.textContent = String(msg).slice(0, 800);
}
window.addEventListener('error', (e) => showErr((e.error && e.error.stack) || e.message));
window.addEventListener('unhandledrejection', (e) => showErr((e.reason && (e.reason.stack || e.reason.message)) || e.reason));

const canvas = document.getElementById('game');
let game, renderer, ui, net = null;
let running = false;
let last = 0;
let time = 0;
let paused = false;

async function boot() {
  try { await Assets.load(); } catch (e) { }
  try { await Art.load(); } catch (e) { }
  try { await Villager.load(); } catch (e) { }
  try { await Sheets.load(); } catch (e) { }
  const ctx = canvas.getContext('2d');
  try { Assets.makePatterns(ctx); } catch (e) { }
  game = new Game({ seed: 20261225 });
  renderer = new Renderer(canvas, game);
  ui = new UI(game, renderer);
  window.__game = game; window.__ui = ui; window.__r = renderer;
  window.__audio = { unlock: unlockAudio, play: playSfx, setMuted, isMuted };
  game.onSfx = (name, x, y) => playSfx(name, x, y, renderer.cam.x, renderer.cam.y, renderer.cam.zoom);
  if (location.search.includes('dbg')) renderer.debug = true;
  game.onEvent = (type, data) => {
    const mySide = () => game.mySide;
    if (type === 'built' && data.building.side === mySide()) { const d = BUILDINGS[data.building.type]; ui.toast(d.name + (d.fem ? ' جاهزة' : ' جاهز'), 'good'); }
    if (type === 'trained' && data.unit.side === mySide()) ui.toast(UNITS[data.unit.type].name + ' جاهز', 'good');
    if (type === 'wave') { ui.toast('جيش العدو جاي عليك!', 'bad'); playSfx('alarm'); }
    if (type === 'rival') { const nm = (game.sides[data.side] || {}).name || 'ملك'; ui.toast(nm + ' بيهجم على مملكة تانية', 'warn'); }
    if (type === 'over') endGame(data.result);
    if (type === 'destroyed') { const b = data.building; playSfx('rumble', b.gx + b.size / 2, b.gy + b.size / 2); }
    if (type === 'destroyed' && data.building.side === mySide()) { const d = BUILDINGS[data.building.type]; ui.toast(d.name + (d.fem ? ' اتهدت' : ' اتهد'), 'bad'); }
    if (type === 'placed') { const b = data.building; if (b.side === mySide()) playSfx('build', b.gx, b.gy); }
    if (type === 'trained' && data.unit.side === mySide()) playSfx('ready');
    if (type === 'built' && data.building.side === mySide()) playSfx('build', data.building.gx, data.building.gy);
  };
  bindInput();
  const q = new URLSearchParams(location.search);
  if (q.has('auto')) {
    document.getElementById('start').classList.add('gone');
    document.body.classList.add('playing');
    running = true;
    const warm = Math.min(600, parseFloat(q.get('warm') || '0'));
    for (let i = 0; i < warm * 20; i++) game.update(0.05);
    if (q.has('place')) {
      // debug: drop a few buildings so screenshots show the village
      const spots = [[13, 36], [17, 40], [20, 36], [12, 34], [16, 46]];
      const types = ['farm', 'house', 'quarry', 'woodcutter', 'house'];
      spots.forEach((s, i) => { const r = game.placeBuilding(types[i], s[0], s[1], 0); if (r.ok) { r.building.progress = 1; r.building.done = true; } });
      game.recalcPop();
      for (let i = 0; i < 60; i++) game.update(0.05);
    }
    const kp = game.buildings.find(b => b.side === 0 && b.type === 'keep');
    renderer.centerOn(kp ? kp.gx + kp.size * 0.64 : 9, kp ? kp.gy + kp.size * 0.64 : 45);
  }
  requestAnimationFrame(loop);
  // paint the HUD once straight away, so the start screen already shows the
  // real economy and a drawn minimap instead of zeros and an empty box
  setTimeout(() => { try { ui.refresh(0, 0); } catch (e) { } }, 120);
}

function endGame(result) {
  const el = document.getElementById('start');
  document.getElementById('start-hint').textContent = result === 'win'
    ? 'حصن العدو وقع في إيدك.'
    : 'حصنك وقع. جرّب تاني بجيش أقوى وبيوت أكتر.';
  const h1 = el.querySelector('h1');
  h1.textContent = result === 'win' ? 'انتصار!' : 'خسارة';
  el.querySelector('.sub').textContent = result === 'win' ? 'المملكة كلها بقت لك' : 'حصنك وقع، جرّب تاني بجيش أقوى';
  el.querySelector('#btn-play').textContent = 'العب تاني';
  el.classList.remove('gone');
  el.querySelector('#btn-play').onclick = () => {
    game.reset();
    ui.selectNone();
    ui.placing = null;
    el.classList.add('gone');
    document.body.classList.add('playing');
    const kp0 = game.buildings.find(b => b.side === game.mySide && b.type === 'keep');
    renderer.centerOn(kp0 ? kp0.gx + 1 : 9, kp0 ? kp0.gy + 2 : 45);
  };
}

// ---------------- input ----------------
function bindInput() {
  let dragging = false, moved = 0;
  let lastX = 0, lastY = 0, downX = 0, downY = 0;
  const pointers = new Map();
  let pinchDist = 0;

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pos(e));
    if (pointers.size === 1) {
      dragging = true; moved = 0;
      const p = pos(e); lastX = p.x; lastY = p.y; downX = p.x; downY = p.y;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!running) return;
    const p = pos(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    // placement ghost follows the pointer
    if (ui.placing) {
      const w = renderer.screenToWorld(p.x, p.y);
      const size = BUILDINGS[ui.placing.type].size;
      ui.placing.gx = clamp(Math.round(w.x - size / 2), 0, game.w - size);
      ui.placing.gy = clamp(Math.round(w.y - size / 2), 0, game.h - size);
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) {
        renderer.cam.zoom = clamp(renderer.cam.zoom * (d / pinchDist), 0.34, 1.9); renderer.userZoomed = true;
        renderer.clampCam();
      }
      pinchDist = d;
      return;
    }
    if (!dragging) return;
    const dx = p.x - lastX, dy = p.y - lastY;
    moved += Math.abs(dx) + Math.abs(dy);
    lastX = p.x; lastY = p.y;
    if (moved > 6) {
      renderer.cam.x -= dx / renderer.cam.zoom;
      renderer.cam.y -= dy / renderer.cam.zoom;
      renderer.clampCam();
    }
  });

  const up = (e) => {
    if (!running) return;
    const p = pos(e);
    const wasTap = dragging && moved < 10 && pointers.size === 1;
    pointers.delete(e.pointerId);
    dragging = pointers.size > 0;
    pinchDist = 0;
    if (!wasTap) return;
    handleTap(p.x, p.y);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); dragging = pointers.size > 0; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    renderer.cam.zoom = clamp(renderer.cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.34, 1.9); renderer.userZoomed = true;
    renderer.clampCam();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (!running) return;
    const k = e.key;
    if (k === 'Escape') { ui.cancelPlacing(); ui.selectNone(); }
    if (k === ' ') { togglePause(); e.preventDefault(); }
    const map = { '1': 'house', '2': 'farm', '3': 'woodcutter', '4': 'quarry', '5': 'market', '6': 'barracks', '7': 'tower', '8': 'wall', '9': 'gate' };
    if (map[k]) ui.startPlacing(map[k]);
    const pan = 60 / renderer.cam.zoom;
    if (k === 'ArrowLeft' || k === 'a') renderer.cam.x -= pan;
    if (k === 'ArrowRight' || k === 'd') renderer.cam.x += pan;
    if (k === 'ArrowUp' || k === 'w') renderer.cam.y -= pan;
    if (k === 'ArrowDown' || k === 's') renderer.cam.y += pan;
    renderer.clampCam();
  });

  document.getElementById('btn-speed').onclick = () => {
    const steps = [1, 2, 3];
    const i = steps.indexOf(game.speed);
    game.speed = steps[(i + 1) % steps.length];
    document.getElementById('btn-speed').textContent = game.speed === 1 ? '١×' : game.speed === 2 ? '٢×' : '٣×';
  };
  document.getElementById('btn-pause').onclick = togglePause;
  document.getElementById('btn-menu').onclick = () => {
    ui.toast('اسحب الخريطة تحركها، و ⏸ توقف اللعب', '');
  };

  // minimap navigation
  const mm = document.getElementById('minimap');
  let mmDown = false;
  const mmMove = (e) => {
    const r = mm.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * game.w;
    const y = (e.clientY - r.top) / r.height * game.h;
    renderer.centerOn(x, y);
    renderer.clampCam();
  };
  mm.addEventListener('pointerdown', (e) => { mmDown = true; mm.setPointerCapture(e.pointerId); mmMove(e); });
  mm.addEventListener('pointermove', (e) => { if (mmDown) mmMove(e); });
  mm.addEventListener('pointerup', () => { mmDown = false; });
}

function togglePause() {
  paused = !paused;
  document.getElementById('btn-pause').textContent = paused ? '▶' : '⏸';
  ui.toast(paused ? 'اللعبة واقفة' : 'يلا نكمل', '');
}

function handleTap(px, py) {
  const w = renderer.screenToWorld(px, py);
  // placing a building
  if (ui.placing) {
    const size = BUILDINGS[ui.placing.type].size;
    const gx = clamp(Math.round(w.x - size / 2), 0, game.w - size);
    const gy = clamp(Math.round(w.y - size / 2), 0, game.h - size);
    const r = game.placeBuilding(ui.placing.type, gx, gy, game.mySide);
    if (!r.ok) { ui.toast(r.why, 'bad'); return; }
    if (r.pending) { if (!isTouchLike) ui.cancelPlacing(); ui.toast('بيبني عند صاحبك...', 'good'); return; }
    if (!isTouchLike) ui.cancelPlacing();
    ui.select({ kind: 'building', building: r.building });
    ui.hint('build', 'الفلاحين هيبدأوا يبنوا. ابني بيوت أكتر عشان السكان يزيدوا');
    return;
  }
  const hit = game.pick(w.x, w.y);
  // move / attack order with a selection
  if (ui.selected && ui.selected.kind === 'unit' && ui.selected.units.length) {
    const mine = ui.selected.units[0].side === game.mySide;
    if (hit.kind === 'ground') {
      if (mine) {
        game.orderUnits(ui.selected.units, w.x, w.y);
        ui.moveMarker = { gx: Math.floor(w.x), gy: Math.floor(w.y), t: 1 };
      }
      return;
    }
    if (hit.kind === 'unit' && hit.unit.side !== ui.selected.units[0].side && mine) {
      game.attackTarget(ui.selected.units, hit.unit);
      return;
    }
    if (hit.kind === 'building' && hit.building.side !== ui.selected.units[0].side && mine) {
      game.attackTarget(ui.selected.units, hit.building);
      return;
    }
  }
  if (hit.kind === 'ground') { ui.selectNone(); return; }
  ui.select(hit);
  if (hit.kind === 'unit' && hit.unit.side === game.mySide && hit.unit.type === 'peasant') {
    ui.hint('peasant', 'الفلاح بيروح لوحده على أقرب مبنى محتاج عامل');
  }
}

const isTouchLike = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

// ---------------- loop ----------------
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  time += dt;
  if (running && !paused) {
    if (net && net.role === 'client') net.tick(dt);
    else { game.update(dt); if (net) net.tick(dt); }
  } else if (game) game.updateFx(dt);
  if (renderer && ui) {
    renderer.draw(time, ui);
    if (running) ui.refresh(dt, time);
  }
}

// ---------------- start ----------------
// ---------------- save game ----------------
const SAVE_KEY = 'salah.save';
function readSave() {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function writeSave() {
  if (!running || game.over) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.saveState())); } catch (e) { }
}
function refreshContinue() {
  const b = document.getElementById('btn-continue');
  if (!b) return;
  const st = readSave();
  b.disabled = !st;
  const hint = document.getElementById('start-hint');
  if (st && hint) {
    const m = Math.floor((st.time || 0) / 60), sec = Math.floor((st.time || 0) % 60);
    hint.textContent = 'فيه لعبة محفوظة: مرّ عليها ' + m + ':' + String(sec).padStart(2, '0') + ' · اضغط متابعة';
  }
}
function enterGame(firstToast) {
  goFullscreen();
  document.getElementById('start').classList.add('gone');
  document.body.classList.add('playing');
  running = true;
  const kp0 = game.buildings.find(b => b.side === game.mySide && b.type === 'keep');
  renderer.centerOn(kp0 ? kp0.gx + kp0.size * 0.64 : 9, kp0 ? kp0.gy + kp0.size * 0.64 : 45);
  if (firstToast) ui.toast('خمس ممالك على الخريطة. ابني، جهّز جيشك، واهدم حصونهم', 'good');
}
document.getElementById('btn-play').onclick = () => {
  unlockAudio();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
  game.reset();
  enterGame(true);
};
document.getElementById('btn-continue').onclick = () => {
  unlockAudio();
  const st = readSave();
  if (!st || !game.loadState(st)) { ui.toast('مفيش لعبة محفوظة', 'bad'); return; }
  enterGame(false);
  ui.toast('رجعت للعبة المحفوظة', 'good');
};
refreshContinue();
setInterval(writeSave, 5000);
window.addEventListener('beforeunload', writeSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });

// ---------------- settings ----------------
const SETTINGS_KEY = 'salah.settings';
const settings = Object.assign({ quality: 'mid' }, (() => {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) { return {}; }
})());
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { }
}
function paintSettings() {
  const swS = document.getElementById('sw-sound');
  const swM = document.getElementById('sw-music');
  if (swS) swS.classList.toggle('on', !isMuted());
  if (swM) swM.classList.toggle('on', isMusic());
  document.querySelectorAll('#seg-quality button').forEach((b) => {
    b.classList.toggle('on', b.dataset.q === settings.quality);
  });
}
if (renderer) renderer.setQuality(settings.quality);
{
  const el = document.getElementById('btn-settings');
  const card = document.getElementById('settings');
  if (el && card) el.onclick = () => { paintSettings(); card.classList.remove('gone'); };
  const back = document.getElementById('btn-settings-back');
  if (back && card) back.onclick = () => card.classList.add('gone');
  const swS = document.getElementById('sw-sound');
  if (swS) swS.onclick = () => { unlockAudio(); setMuted(!isMuted()); paintSettings(); paintSoundBtn(); };
  const swM = document.getElementById('sw-music');
  if (swM) swM.onclick = () => { unlockAudio(); setMusic(!isMusic()); paintSettings(); };
  document.querySelectorAll('#seg-quality button').forEach((b) => {
    b.onclick = () => {
      settings.quality = b.dataset.q;
      saveSettings();
      if (renderer) renderer.setQuality(settings.quality);
      paintSettings();
    };
  });
}

// ---------------- PWA: offline cache + fullscreen ----------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
}

// ---------------- online ----------------
function startOnline(role) {
  unlockAudio();
  game.reset();
  ui.selectNone();
  ui.placing = null;
  net = new Net(game, role);
  window.__net = net;
  const statusEl = document.getElementById('net-status');
  const bigEl = document.getElementById('net-bigcode');
  net.onStatus = (text, kind) => { statusEl.textContent = text; statusEl.className = 'net-status ' + (kind || ''); };
  net.onDeny = (why) => ui.toast(why, 'bad');
  net.onClosed = () => ui.toast('الاتصال اتقطع. لازم تبدأ من الأول', 'bad');
  net.onEnd = (result) => endGame(result);
  net.onReady = () => {
    document.getElementById('online').classList.add('gone');
    document.getElementById('start').classList.add('gone');
    document.body.classList.add('playing');
    running = true;
    const kp = game.buildings.find(b => b.side === game.mySide && b.type === 'keep');
    renderer.centerOn(kp ? kp.gx + kp.size * 0.64 : 9, kp ? kp.gy + kp.size * 0.64 : 45);
    ui.toast(role === 'host' ? 'متصل! بيتك تحت وصاحبك ملك الشمال' : 'متصل! انت ملك الشمال', 'good');
  };
  if (role === 'host') { net.host(); bigEl.textContent = net.code; }
  else { net.join(document.getElementById('net-code').value); bigEl.textContent = ''; }
}

const onlineEl = document.getElementById('online');
document.getElementById('btn-online').onclick = () => {
  onlineEl.classList.remove('gone');
  document.getElementById('net-status').textContent = 'استضف أو اكتب كود صاحبك.';
  document.getElementById('net-status').className = 'net-status';
  document.getElementById('net-bigcode').textContent = '';
};
document.getElementById('btn-net-back').onclick = () => {
  if (net) { net.close(); net = null; }
  onlineEl.classList.add('gone');
};
document.getElementById('btn-host').onclick = () => { unlockAudio(); startOnline('host'); };
document.getElementById('btn-join').onclick = () => { unlockAudio(); startOnline('client'); };
document.getElementById('net-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { unlockAudio(); startOnline('client'); } });

// sound toggle: the audio context is unlocked by the first tap on the start button
function paintSoundBtn() {
  const b = document.getElementById('btn-sound');
  if (!b) return;
  b.classList.toggle('mute', isMuted());
}
const soundBtn = document.getElementById('btn-sound');
if (soundBtn) {
  paintSoundBtn();
  soundBtn.onclick = (e) => {
    e.stopPropagation();
    unlockAudio();
    setMuted(!isMuted());
    paintSoundBtn();
    if (!isMuted()) playSfx('coin');
  };
}

window.addEventListener('resize', () => {
  if (renderer) { renderer.resize(); renderer.clampCam(); }
});

boot();
