// ---------------------------------------------------------------
// صلاح الدين - HUD: resources, build bar, selection panel, toasts
// ---------------------------------------------------------------
import { BUILDINGS, UNITS, TRAINABLE } from './game.js';
import { fmt, clamp, isoToScreen } from './util.js';
import { drawBuilding } from './buildings_draw.js';
import { Art, buildingSpriteName } from './artsprites.js';

// Vector stand-in icons for the buildings that have no sprite art yet. Drawn,
// not emoji, so they stay crisp and sit in the gold-on-wood palette.
const GOLD = '#e0b862', GOLD_D = '#a87c1e', STONE = '#c9c2b4', STONE_D = '#8d8478', WOOD = '#7a4f27';
function stoneRect(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, STONE); g.addColorStop(1, STONE_D);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(40,28,14,.75)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
}
const GLYPHS = {
  storage(ctx) {
    const g = ctx.createLinearGradient(-40, -10, 40, 20);
    g.addColorStop(0, '#b07a3c'); g.addColorStop(.5, '#8a5a2a'); g.addColorStop(1, '#5c3a18');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-6, -26); ctx.quadraticCurveTo(-30, 0, -6, 26);
    ctx.lineTo(6, 26); ctx.quadraticCurveTo(30, 0, 6, -26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,10,.8)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = GOLD_D; ctx.lineWidth = 3;
    [-14, 0, 14].forEach(function (y) { ctx.beginPath(); ctx.moveTo(-19, y); ctx.lineTo(19, y); ctx.stroke(); });
    ctx.fillStyle = '#d8c49a';
    [[-34, 18], [34, 18]].forEach(function (p) {
      ctx.beginPath(); ctx.ellipse(p[0], p[1], 15, 12, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,18,.7)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p[0] - 5, p[1] - 11); ctx.lineTo(p[0], p[1] - 16); ctx.lineTo(p[0] + 5, p[1] - 11); ctx.stroke();
    });
  },
  blacksmith(ctx) {
    ctx.fillStyle = '#3b2a18';
    ctx.beginPath(); ctx.ellipse(0, 26, 34, 8, 0, 0, 6.3); ctx.fill();
    const g = ctx.createLinearGradient(0, -12, 0, 24);
    g.addColorStop(0, '#6f737a'); g.addColorStop(1, '#33383d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-30, -6); ctx.lineTo(20, -6); ctx.lineTo(30, -2); ctx.lineTo(22, 4);
    ctx.lineTo(10, 6); ctx.lineTo(8, 14); ctx.lineTo(18, 22); ctx.lineTo(-14, 22);
    ctx.lineTo(-4, 14); ctx.lineTo(-6, 6); ctx.lineTo(-30, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,8,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = WOOD; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(18, -30); ctx.lineTo(34, -6); ctx.stroke();
    ctx.fillStyle = '#8b9099'; ctx.fillRect(6, -40, 26, 15);
    ctx.strokeStyle = 'rgba(20,14,8,.8)'; ctx.lineWidth = 2; ctx.strokeRect(6, -40, 26, 15);
    ctx.fillStyle = '#f0a53c';
    [[-24, -22], [-14, -30], [2, -34]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 2.6, 0, 6.3); ctx.fill(); });
  },
  quarry(ctx) {
    stoneRect(ctx, -34, 4, 30, 24); stoneRect(ctx, 2, 8, 26, 20); stoneRect(ctx, -14, -6, 24, 18);
    ctx.strokeStyle = WOOD; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-2, 34); ctx.lineTo(22, -28); ctx.stroke();
    ctx.strokeStyle = '#b9bec6'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(4, -30); ctx.quadraticCurveTo(24, -40, 42, -22); ctx.stroke();
  },
  ironmine(ctx) {
    stoneRect(ctx, -30, 2, 26, 22); stoneRect(ctx, 4, 6, 24, 18); stoneRect(ctx, -12, -8, 22, 16);
    ctx.fillStyle = '#4a4f57';
    ctx.beginPath(); ctx.moveTo(-20, 8); ctx.lineTo(-8, 2); ctx.lineTo(-2, 12); ctx.lineTo(-14, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8b939e';
    ctx.beginPath(); ctx.moveTo(10, 12); ctx.lineTo(20, 8); ctx.lineTo(24, 16); ctx.lineTo(14, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = WOOD; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(6, 34); ctx.lineTo(26, -22); ctx.stroke();
    ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(12, -26); ctx.quadraticCurveTo(30, -34, 44, -18); ctx.stroke();
  },
  pitchditch(ctx) {
    // the dug rim, then the sunken trench with tar in it and a flame on top
    ctx.fillStyle = '#b9975c';
    ctx.beginPath(); ctx.ellipse(0, 14, 44, 18, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(70,52,28,.75)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#3b3028';
    ctx.beginPath();
    ctx.moveTo(-34, 10); ctx.lineTo(0, -8); ctx.lineTo(34, 10);
    ctx.lineTo(34, 16); ctx.lineTo(0, -2); ctx.lineTo(-34, 16);
    ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, -6, 0, 26);
    g.addColorStop(0, '#2a2420'); g.addColorStop(.55, '#0c0a09'); g.addColorStop(1, '#1c1613');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(32, 10); ctx.lineTo(0, 26); ctx.lineTo(-32, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(150,150,160,.30)';
    ctx.beginPath(); ctx.ellipse(-8, 8, 12, 4.5, -0.2, 0, 6.3); ctx.fill();
    const fl = (h, col, w) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w, 4);
      ctx.quadraticCurveTo(-w * 0.5, 4 - h * 0.6, 1, 4 - h);
      ctx.quadraticCurveTo(w * 0.6, 4 - h * 0.55, w, 4);
      ctx.closePath(); ctx.fill();
    };
    fl(40, '#e2681e', 11);
    fl(26, '#f5a52c', 7.5);
    fl(15, '#ffe08a', 4.5);
    ctx.fillStyle = '#f0a53c';
    [[-20, -12], [18, -18], [6, -30]].forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 2.2, 0, 6.3); ctx.fill(); });
  },
  pitchworks(ctx) {
    const g = ctx.createLinearGradient(0, -4, 0, 30);
    g.addColorStop(0, '#2a2622'); g.addColorStop(1, '#0d0b0a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 16, 34, 15, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(120,140,150,.22)';
    ctx.beginPath(); ctx.ellipse(-8, 12, 12, 5, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = WOOD; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-20, 12); ctx.lineTo(-6, -30); ctx.lineTo(8, -30); ctx.lineTo(22, 12); ctx.stroke();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, -30); ctx.lineTo(8, -30); ctx.stroke();
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(1, -30); ctx.lineTo(1, -8); ctx.stroke();
    ctx.fillStyle = '#e8a33a';
    ctx.beginPath(); ctx.arc(1, -6, 4, 0, 6.3); ctx.fill();
  },
  market(ctx) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-32, -24); ctx.lineTo(32, -24); ctx.stroke();
    [-32, 32].forEach(function (x) {
      ctx.beginPath(); ctx.moveTo(x, -24); ctx.lineTo(x - 10, 2); ctx.lineTo(x + 10, 2); ctx.closePath();
      ctx.fillStyle = 'rgba(224,184,98,.35)'; ctx.fill(); ctx.stroke();
    });
    ctx.fillStyle = GOLD_D; ctx.fillRect(-16, 30, 32, 6);
  },
  tower(ctx) {
    stoneRect(ctx, -20, -20, 40, 48);
    [-20, -6, 8, 22].forEach(function (x) { stoneRect(ctx, x, -32, 12, 12); });
    ctx.fillStyle = 'rgba(20,14,8,.75)'; ctx.fillRect(-7, 4, 14, 24);
    ctx.fillStyle = GOLD_D; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(6, -32); ctx.lineTo(-6, -32); ctx.closePath(); ctx.fill();
  },
  mill(ctx) {
    // a windmill: stone tower, four sails
    stoneRect(ctx, -14, -18, 28, 44);
    ctx.fillStyle = 'rgba(20,14,8,.8)'; ctx.fillRect(-6, 8, 12, 18);
    ctx.save();
    ctx.translate(0, -20);
    ctx.rotate(Math.PI / 8);
    ctx.strokeStyle = WOOD; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
      ctx.fillStyle = 'rgba(232,207,158,.9)';
      ctx.fillRect(-1, -34, 13, 20);
      ctx.strokeStyle = 'rgba(40,24,10,.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-1, -34, 13, 20);
      ctx.strokeStyle = WOOD; ctx.lineWidth = 5;
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = GOLD_D; ctx.beginPath(); ctx.arc(0, -20, 4, 0, 6.3); ctx.fill();
  },
  drill(ctx) {
    // crossed spears over a target
    ctx.fillStyle = '#d8c49a';
    ctx.beginPath(); ctx.arc(0, 2, 26, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,18,.8)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#c2543f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 2, 18, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 2, 9, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = '#c2543f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 20); ctx.moveTo(-16, 2); ctx.lineTo(16, 2); ctx.stroke();
    ctx.strokeStyle = WOOD; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-34, 34); ctx.lineTo(-12, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(34, 34); ctx.lineTo(12, 6); ctx.stroke();
    ctx.fillStyle = '#b9bec6';
    [[-34, 34], [34, 34]].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 4, p[1] - 9); ctx.lineTo(p[0] - 4, p[1] - 9); ctx.closePath(); ctx.fill();
    });
  },
  woodcutter(ctx) {
    const g = ctx.createLinearGradient(-30, 0, 30, 20);
    g.addColorStop(0, '#a8763c'); g.addColorStop(1, '#5c3a18');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 20, 32, 14, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,10,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 20, 16, 7, 0, 0, 6.3); ctx.stroke();
    ctx.strokeStyle = WOOD; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(4, 16); ctx.lineTo(22, -30); ctx.stroke();
    ctx.fillStyle = '#b9bec6';
    ctx.beginPath(); ctx.moveTo(10, -26); ctx.quadraticCurveTo(34, -34, 34, -12);
    ctx.quadraticCurveTo(24, -14, 14, -14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,8,.8)'; ctx.lineWidth = 2; ctx.stroke();
  }
};

// Four tabs, four silhouettes that never get confused at 22px: a domed house,
// a wheat sheaf over a coin, crossed blades, and a crenellated wall. Filled
// shapes only, one accent cut-out each, so they stay crisp on the wood panel.
const SVG_HOME = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <path d="M12 2.6c-3.5 0-5.8 2.4-5.8 5.5V21.4h11.6V8.1c0-3.1-2.3-5.5-5.8-5.5z" fill="currentColor"/>
  <path d="M12 21.4v-4.5a1.95 1.95 0 0 1 3.9 0v4.5z" fill="#2a1d10" opacity=".62"/>
  <path d="M8.7 9.3h1.5v1.9H8.7zM13.8 9.3h1.5v1.9h-1.5z" fill="#2a1d10" opacity=".5"/>
  <path d="M12 1.2l.7 1.4h-1.4z" fill="currentColor"/></svg>`;
const SVG_ECO = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <circle cx="12" cy="14.6" r="6.6" fill="currentColor" opacity=".26"/>
  <path d="M12 22.2V7.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M12 8.4c-2.9 0-4.7 1.8-4.7 4 2.9.4 4.7-1.4 4.7-4z" fill="currentColor"/>
  <path d="M12 8.4c2.9 0 4.7 1.8 4.7 4-2.9.4-4.7-1.4-4.7-4z" fill="currentColor"/>
  <path d="M12 12.6c-2.9 0-4.7 1.8-4.7 4 2.9.4 4.7-1.4 4.7-4z" fill="currentColor"/>
  <path d="M12 12.6c2.9 0 4.7 1.8 4.7 4-2.9.4-4.7-1.4-4.7-4z" fill="currentColor"/>
  <path d="M12 3.2c-1.9 0-3.2 1.2-3.2 2.9 1.9.3 3.2-1 3.2-2.9z" fill="currentColor" opacity=".9"/>
  <path d="M12 3.2c1.9 0 3.2 1.2 3.2 2.9-1.9.3-3.2-1-3.2-2.9z" fill="currentColor" opacity=".75"/></svg>`;
const SVG_MIL = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <path d="M4.2 3.1l3.6.5 8.4 8.4-2.9 2.9L5 6.7z" fill="currentColor"/>
  <path d="M19.8 3.1l-.5 3.6-8.4 8.4-2.9-2.9L16.4 4z" fill="currentColor" opacity=".72"/>
  <path d="M6.3 17.1l2.8 2.8-2.4 1.1-1.5-1.5z" fill="currentColor" opacity=".92"/>
  <path d="M17.7 17.1l-2.8 2.8 2.4 1.1 1.5-1.5z" fill="currentColor" opacity=".92"/>
  <circle cx="12" cy="13.2" r="1.7" fill="#2a1d10" opacity=".45"/></svg>`;
const SVG_DEF = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <path d="M2.6 6.4h3.5v2.7h2.6V6.4h3.4v2.7h2.6V6.4h3.4v2.7h2.7V21.6H2.6z" fill="currentColor"/>
  <path d="M10.2 12.4h3.6v4.4h-3.6z" fill="#2a1d10" opacity=".62"/>
  <path d="M5 12.4h2.6v2.3H5zM16.4 12.4h2.6v2.3h-2.6z" fill="#2a1d10" opacity=".45"/></svg>`;
const TABS = [
  { id: 'home', label: 'سكن', icon: SVG_HOME },
  { id: 'eco', label: 'اقتصاد', icon: SVG_ECO },
  { id: 'mil', label: 'عسكري', icon: SVG_MIL },
  { id: 'def', label: 'دفاع', icon: SVG_DEF }
];
const HOTKEYS = { house: '1', farm: '2', woodcutter: '3', quarry: '4', market: '5', storage: '6', mill: '7', barracks: '1', blacksmith: '2', drill: '3', tower: '1', wall: '2', gate: '3', pitchditch: '4' };

export class UI {
  constructor(game, renderer) {
    this.game = game;
    this.r = renderer;
    this.tab = 'eco';
    this.selected = null;   // {kind:'building'|'unit', building, units:[]}
    this.placing = null;    // {type, gx, gy}
    this.moveMarker = null;
    this.el = {
      topbar: document.getElementById('topbar'),
      res: {
        wood: document.querySelector('#res-wood b'), stone: document.querySelector('#res-stone b'),
        food: document.querySelector('#res-food b'), gold: document.querySelector('#res-gold b'),
        iron: document.querySelector('#res-iron b'), pitch: document.querySelector('#res-pitch b'),
        pop: document.querySelector('#res-pop b')
      },
      tabs: document.getElementById('tabs'),
      items: document.getElementById('items'),
      sel: document.getElementById('selpanel'),
      toasts: document.getElementById('toasts'),
      minimap: document.getElementById('minimap'),
      speed: document.getElementById('btn-speed'),
      pause: document.getElementById('btn-pause'),
      menu: document.getElementById('btn-menu')
    };
    this.mm = this.el.minimap.getContext('2d');
    this.cards = {};
    this.buildTabs();
    this.setTab('eco');
    this.closeTray();          // start folded: the pill alone, like the reference
    this.lastRefresh = 0;
    this.hintsShown = {};
  }

  // ---------------- build bar ----------------
  buildTabs() {
    this.el.tabs.innerHTML = '';
    for (const t of TABS) {
      const b = document.createElement('button');
      b.className = 'tab' + (t.id === this.tab ? ' on' : '');
      b.innerHTML = `<span class="ti">${t.icon}</span><span class="tl">${t.label}</span>`;
      b.onclick = () => this.setTab(t.id);
      this.el.tabs.appendChild(b);
    }
  }

  setTab(id) {
    // pressing the open category again folds the tray away
    if (this.tab === id && this.trayOpen) { this.closeTray(); return; }
    this.trayOpen = true;
    const tray = document.getElementById('buildtray');
    if (tray) tray.classList.remove('gone');
    const hint = document.getElementById('buildhint');
    if (hint) hint.classList.add('gone');
    this.tab = id;
    [...this.el.tabs.children].forEach((c, i) => c.classList.toggle('on', TABS[i].id === id));
    this.el.items.innerHTML = '';
    this.cards = {};
    const list = Object.keys(BUILDINGS).filter(k => BUILDINGS[k].cat === id);
    for (const type of list) {
      const def = BUILDINGS[type];
      const card = document.createElement('div');
      card.className = 'bcard';
      const cv = document.createElement('canvas');
      cv.width = 168; cv.height = 124;
      card.appendChild(cv);
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = def.name; card.appendChild(nm);
      const cost = document.createElement('div'); cost.className = 'cost'; card.appendChild(cost);
      const hk = document.createElement('div'); hk.className = 'hk'; hk.textContent = HOTKEYS[type] || ''; card.appendChild(hk);
      card.onclick = () => this.startPlacing(type);
      this.el.items.appendChild(card);
      this.cards[type] = { card, cv, cost, def };
      this.drawIcon(cv, type);
    }
    this.refreshCosts();
    // if the row overflows, fade its edges so the cut is deliberate, not a bug
    requestAnimationFrame(() => {
      const it = this.el.items;
      if (it) it.classList.toggle('scroll', it.scrollWidth > it.clientWidth + 4);
    });
  }

  drawIcon(cv, type) {
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    // real sprite thumbnail when the art set covers this building
    const fake = { type, side: 0, hp: BUILDINGS[type].hp, maxHp: BUILDINGS[type].hp };
    const sname = buildingSpriteName(fake);
    const art = sname && Art.sprites[sname];
    if (art) {
      const sc = Math.min((cv.width * 0.96) / art.w, (cv.height * 0.96) / art.h);
      const dw = art.w * sc, dh = art.h * sc;
      ctx.drawImage(art.img, (cv.width - dw) / 2, cv.height - dh - 1, dw, dh);
      return;
    }
    // no art for this building yet: a drawn icon, not an emoji and not a grey box
    if (GLYPHS[type]) {
      ctx.save();
      ctx.translate(cv.width / 2, cv.height / 2);
      const k = Math.min(cv.width, cv.height) / 100;
      ctx.scale(k, k);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      GLYPHS[type](ctx);
      ctx.restore();
      return;
    }
    const size = BUILDINGS[type].size;
    const scale = type === 'wall' ? 1.5 : type === 'keep' ? 0.62 : 1.0;
    ctx.save();
    ctx.translate(cv.width / 2, cv.height * 0.66);
    ctx.scale(scale, scale);
    const b = { type, size, gx: 0, gy: 0, cx: 0, cy: 0, done: true, hp: 1, maxHp: 1, side: 0, hitFlash: 0 };
    drawBuilding(ctx, b, 0, { icon: true });
    ctx.restore();
  }

  refreshCosts() {
    const res = this.game.sides[this.game.mySide].res;
    for (const type in this.cards) {
      const c = this.cards[type];
      const cost = c.def.cost || {};
      const keys = Object.keys(cost);
      const can = this.game.canAfford(this.game.mySide, cost);
      c.cost.innerHTML = keys.length
        ? keys.map(k => `<i class="${res[k] < cost[k] ? 'lack' : ''}">${cost[k]} ${labelOf(k)}</i>`).join('')
        : '<i>مجانًا</i>';
      c.card.classList.toggle('dim', !can);
      c.card.classList.toggle('sel', this.placing && this.placing.type === type);
    }
  }

  startPlacing(type) {
    if (this.placing && this.placing.type === type) { this.placing = null; this.refreshCosts(); return; }
    const def = BUILDINGS[type];
    if (!this.game.canAfford(this.game.mySide, def.cost)) { this.toast('الموارد مش مكفية لـ' + def.name, 'bad'); return; }
    this.placing = { type, gx: 0, gy: 0 };
    this.refreshCosts();
    this.toast('اختار مكان ' + def.name, '');
  }

  cancelPlacing() {
    this.placing = null;
    this.refreshCosts();
  }

  closeTray() {
    this.trayOpen = false;
    const tray = document.getElementById('buildtray');
    if (tray) tray.classList.add('gone');
    const hint = document.getElementById('buildhint');
    if (hint) hint.classList.remove('gone');
    this.placing = null;
    this.refreshCosts();
  }

  // ---------------- selection ----------------
  select(hit) {
    this.game.units.forEach(u => u.selected = false);
    if (!hit || hit.kind === 'ground') { this.selected = null; this.el.sel.classList.add('hidden'); return; }
    if (hit.kind === 'building') {
      this.selected = { kind: 'building', building: hit.building };
      this.el.sel.classList.remove('hidden');
      this.renderSel();
      return;
    }
    if (hit.kind === 'unit') {
      const u = hit.unit;
      const group = this.game.units.filter(x => x.side === u.side && x.type === u.type &&
        Math.hypot(x.x - u.x, x.y - u.y) < 3.2);
      group.forEach(g => g.selected = true);
      this.selected = { kind: 'unit', units: group };
      this.el.sel.classList.remove('hidden');
      this.renderSel();
    }
  }

  selectNone() {
    this.game.units.forEach(u => u.selected = false);
    this.selected = null;
    this.el.sel.classList.add('hidden');
  }

  renderSel() {
    const s = this.selected;
    const el = this.el.sel;
    if (!s) { el.classList.add('hidden'); return; }
    if (s.kind === 'building') {
      const b = s.building;
      const def = BUILDINGS[b.type];
      const mine = b.side === this.game.mySide;
      let html = `<h3><canvas class="selico" width="96" height="66" style="width:48px;height:33px;vertical-align:middle"></canvas>${def.name}${mine ? '' : ' <span style="color:#e06a5a;font-size:11px">عدو</span>'}</h3>`;
      html += `<div class="hpbar ${mine ? '' : 'enemy'}"><i style="width:${clamp(b.hp / b.maxHp * 100, 0, 100)}%"></i></div>`;
      if (b.type !== 'pitchditch') html += `<div class="row"><span>${def.desc || ''}</span></div>`;
      if (def.jobs) html += `<div class="row"><span>العمال</span><b>${b.workers.length}/${def.jobs}</b></div>`;
      if (mine && b.type === 'barracks' && b.done) {
        html += `<div class="acts">`;
        // the knight is held back until its sprite sheet exists: no art, no unit
        for (const t of TRAINABLE) {
          const d = UNITS[t];
          const costTxt = Object.keys(d.cost).map(k => d.cost[k] + ' ' + labelOf(k)).join(' · ');
          html += `<button data-train="${t}">${d.name}<small>${costTxt}</small></button>`;
        }
        html += `</div>`;
        html += `<div class="row"><span>أسلحة في المخزن</span><b>${Math.floor(this.game.sides[b.side].arms || 0)}</b></div>`;
        if (b.queue.length) {
          const q = b.queue[0];
          html += `<div class="q">بيتدرب: ${UNITS[q.type].name} — ${Math.round((1 - q.t / q.total) * 100)}% ${b.queue.length > 1 ? `(+${b.queue.length - 1})` : ''}</div>`;
        }
      }
      if (mine && b.type === 'blacksmith' && b.done) {
        const sd = this.game.sides[b.side];
        html += `<div class="row"><span>بيصهر</span><b>حديد + خشب → سلاح</b></div>`;
        html += `<div class="row"><span>أسلحة جاهزة</span><b>${Math.floor(sd.arms || 0)}</b></div>`;
        html += `<div class="row"><span>الحديد في المخزن</span><b>${Math.floor(sd.res.iron || 0)}</b></div>`;
      }
      let ditchBtn = '';
      if (mine && b.type === 'pitchditch') {
        const dd = BUILDINGS.pitchditch;
        const state = b.burning > 0 ? `ولعان — فاضل ${Math.ceil(b.burning)} ثانية` : (b.spent ? 'ناشف، محتاج قار' : 'مليان قار وجاهز');
        html += `<div class="row"><span>الحالة</span><b>${state}</b></div>`;
        if (b.burning > 0) ditchBtn = `<button disabled>الخندق ولعان</button>`;
        else if (b.spent) ditchBtn = `<button data-ditch="1">عبّي القار<small>${dd.refill} قار</small></button>`;
        else ditchBtn = `<button data-ditch="1">ولّع القار<small>${dd.burnDmg} ضرر/ث</small></button>`;
      }
      const demBtn = mine && b.type !== 'keep'
        ? (ditchBtn
          ? `<button data-demolish="1" style="flex:1 1 46%">اهدم الخندق</button>`
          : `<button data-demolish="1" style="flex:1 1 100%">اهدم المبنى (بترجع نص الموارد)</button>`)
        : '';
      if (ditchBtn || demBtn) html += `<div class="acts">${ditchBtn}${demBtn}</div>`;
      el.innerHTML = html;
      const ic = el.querySelector('.selico');
      if (ic) this.drawIcon(ic, b.type);
      el.querySelectorAll('[data-train]').forEach(btn => {
        btn.onclick = () => {
          const r = this.game.trainUnit(b, btn.dataset.train);
          if (!r.ok) this.toast(r.why, 'bad');
          this.renderSel();
        };
      });
      const di = el.querySelector('[data-ditch]');
      if (di) di.onclick = () => {
        const r = this.game.igniteDitch(b);
        if (!r.ok) this.toast(r.why, 'bad');
        else if (!r.pending) this.toast(r.filled ? 'الخندق اتملى قار' : 'القار ولع!', 'good');
        this.renderSel();
      };
      const dm = el.querySelector('[data-demolish]');
      if (dm) dm.onclick = () => { this.game.demolish(b); this.selectNone(); };
      return;
    }
    if (s.kind === 'unit') {
      const u = s.units[0];
      const def = UNITS[u.type];
      let html = `<h3>${def.name} ×${s.units.length}</h3>`;
      html += `<div class="hpbar ${u.side === this.game.mySide ? '' : 'enemy'}"><i style="width:${clamp(u.hp / u.maxHp * 100, 0, 100)}%"></i></div>`;
      html += `<div class="row"><span>الصحة</span><b>${Math.round(u.hp)}/${u.maxHp}</b></div>`;
      html += `<div class="row"><span>الضرر</span><b>${Math.round(def.dmg * (u.armed ? 1.3 : 1))}</b></div>`;
      if (u.armed) html += `<div class="row"><span>السلاح</span><b>حديدة محَدّدة (+٣٠٪)</b></div>`;
      if (u.job) html += `<div class="row"><span>شغال في</span><b>${BUILDINGS[u.job.building.type].name}</b></div>`;
      if (u.buildTarget) html += `<div class="row"><span>بيبني</span><b>${BUILDINGS[u.buildTarget.type].name}</b></div>`;
      if (u.side === this.game.mySide) html += `<div class="q">دوس على الأرض يتحرك، ودوس على عدو يهجم</div>`;
      el.innerHTML = html;
    }
  }

  // ---------------- toasts ----------------
  toast(msg, kind = '') {
    // the same line twice is noise: five ditches in a row is still one message
    const shown = this.el.toasts.children;
    for (let i = 0; i < shown.length; i++) if (shown[i].textContent === msg) return;
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = msg;
    this.el.toasts.appendChild(d);
    setTimeout(() => { d.style.transition = 'opacity .4s'; d.style.opacity = '0'; }, 2400);
    setTimeout(() => d.remove(), 2900);
    while (this.el.toasts.children.length > 2) this.el.toasts.firstChild.remove();
  }

  hint(key, msg) {
    // a hint is a nudge, not furniture: it retires by itself so it never sits on
    // the castle while the player is looking at it
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => {
      const h = document.getElementById('buildhint');
      if (h) h.classList.add('gone');
    }, 6500);
    if (this.hintsShown[key]) return;
    this.hintsShown[key] = true;
    this.toast(msg);
  }

  // ---------------- per frame ----------------
  refresh(dt, time) {
    const g = this.game;
    const res = g.sides[g.mySide].res;
    this.el.res.wood.textContent = fmt(res.wood);
    this.el.res.stone.textContent = fmt(res.stone);
    this.el.res.food.textContent = fmt(res.food);
    this.el.res.gold.textContent = fmt(res.gold);
    this.el.res.iron.textContent = fmt(res.iron || 0);
    this.el.res.pitch.textContent = fmt(res.pitch || 0);
    this.el.res.pop.textContent = `${g.popUsed(g.mySide)}/${g.sides[g.mySide].popCap}`;
    this.refreshCosts();
    if (this.selected && this.selected.kind === 'building') this.renderSel();
    if (this.moveMarker) { this.moveMarker.t -= dt * 1.6; if (this.moveMarker.t <= 0) this.moveMarker = null; }
    // match the backing store to the pixels actually on screen, so the map is
    // not drawn at one size and then resampled to another (which is what made
    // it look washed out on a phone)
    // the bottom bar sits over the canvas: tell the camera, so the scene centres in
    // the part of the screen the player can actually see
    const bar = document.getElementById('buildbar');
    if (bar) {
      const bh = bar.getBoundingClientRect().height;
      const topEl = document.getElementById('topbar');
      const th = topEl ? topEl.getBoundingClientRect().height : 0;
      this.r.bandTop = th + 6;
      this.r.bandBottom = window.innerHeight - bh - 6;
      this.r.shiftY = window.innerHeight / 2 - (this.r.bandTop + this.r.bandBottom) / 2;
      if (!this.r.userZoomed) this.r.fitCastle(document.body.classList.contains('playing') ? 0 : 0.04);
      const hint = document.getElementById('buildhint');
      if (hint) hint.style.bottom = Math.round(bh + 14) + 'px';
    }
    const mmc = this.el.minimap;
    const px = Math.max(96, Math.round((mmc.clientWidth || 104) * Math.min(window.devicePixelRatio || 1, 2)));
    if (mmc.width !== px) { mmc.width = px; mmc.height = px; }
    this.r.drawMinimap(this.mm, mmc.width, time);
  }
}

function labelOf(k) {
  return { wood: 'خشب', stone: 'حجر', food: 'أكل', gold: 'ذهب', iron: 'حديد', pitch: 'قار', arms: 'سلاح' }[k] || k;
}
