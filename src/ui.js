// ---------------------------------------------------------------
// صلاح الدين - HUD: resources, build bar, selection panel, toasts
// ---------------------------------------------------------------
import { BUILDINGS, UNITS, TRAINABLE } from './game.js';
import { fmt, clamp, isoToScreen } from './util.js';
import { drawBuilding } from './buildings_draw.js';
import { Art, buildingSpriteName } from './artsprites.js';

const SVG_ECO = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
  <path d="M12 22V9" stroke="currentColor" stroke-width="1.6" fill="none"/>
  <path d="M12 9c-4 0-6 2.4-6 5.2 3.6.6 6-1.6 6-5.2z" fill="currentColor"/>
  <path d="M12 9c4 0 6 2.4 6 5.2-3.6.6-6-1.6-6-5.2z" fill="currentColor" opacity=".8"/>
  <path d="M12 4c-2.6 0-4 1.7-4 3.6 2.4.4 4-1.1 4-3.6z" fill="currentColor" opacity=".9"/>
  <path d="M12 4c2.6 0 4 1.7 4 3.6-2.4.4-4-1.1-4-3.6z" fill="currentColor" opacity=".7"/></svg>`;
const SVG_MIL = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
  <path d="M4 3l4.5 1.6L19 15.1l-3.9 3.9L4.6 8.5 3 4z" fill="currentColor"/>
  <path d="M20 3l-4.5 1.6L5 15.1l3.9 3.9L19.4 8.5 21 4z" fill="currentColor" opacity=".72"/>
  <path d="M3 21l4-1.2-2.8-2.8z" fill="currentColor" opacity=".85"/>
  <path d="M21 21l-4-1.2 2.8-2.8z" fill="currentColor" opacity=".85"/></svg>`;
const TABS = [
  { id: 'eco', label: 'اقتصاد', icon: SVG_ECO },
  { id: 'mil', label: 'جيش', icon: SVG_MIL }
];
const HOTKEYS = { house: '1', farm: '2', woodcutter: '3', quarry: '4', market: '5', barracks: '6', tower: '7', wall: '8', gate: '9' };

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
      cv.width = 128; cv.height = 88;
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
    // no art for this building yet: a readable glyph, never a grey placeholder shape
    const glyph = { quarry: '⛏️', market: '⚖️', tower: '🗼', woodcutter: '🪓' }[type];
    if (glyph) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '36px system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.fillStyle = 'rgba(224,184,98,.95)';
      ctx.fillText(glyph, cv.width / 2, cv.height * 0.45);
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
    const res = this.game.sides[0].res;
    for (const type in this.cards) {
      const c = this.cards[type];
      const cost = c.def.cost || {};
      const keys = Object.keys(cost);
      const can = this.game.canAfford(0, cost);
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
    if (!this.game.canAfford(0, def.cost)) { this.toast('الموارد مش مكفية لـ' + def.name, 'bad'); return; }
    this.placing = { type, gx: 0, gy: 0 };
    this.refreshCosts();
    this.toast('اختار مكان ' + def.name, '');
  }

  cancelPlacing() {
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
      const mine = b.side === 0;
      let html = `<h3><canvas class="selico" width="96" height="66" style="width:48px;height:33px;vertical-align:middle"></canvas>${def.name}${mine ? '' : ' <span style="color:#e06a5a;font-size:11px">عدو</span>'}</h3>`;
      html += `<div class="hpbar ${mine ? '' : 'enemy'}"><i style="width:${clamp(b.hp / b.maxHp * 100, 0, 100)}%"></i></div>`;
      html += `<div class="row"><span>${def.desc || ''}</span></div>`;
      if (!b.done) html += `<div class="row"><span>البناء خلص</span><b>${Math.round(b.progress * 100)}%</b></div>`;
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
        if (b.queue.length) {
          const q = b.queue[0];
          html += `<div class="q">بيتدرب: ${UNITS[q.type].name} — ${Math.round((1 - q.t / q.total) * 100)}% ${b.queue.length > 1 ? `(+${b.queue.length - 1})` : ''}</div>`;
        }
      }
      if (mine && b.type !== 'keep') html += `<div class="acts"><button data-demolish="1" style="flex:1 1 100%">اهدم المبنى (بترجع نص الموارد)</button></div>`;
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
      const dm = el.querySelector('[data-demolish]');
      if (dm) dm.onclick = () => { this.game.demolish(b); this.selectNone(); };
      return;
    }
    if (s.kind === 'unit') {
      const u = s.units[0];
      const def = UNITS[u.type];
      let html = `<h3>${def.name} ×${s.units.length}</h3>`;
      html += `<div class="hpbar ${u.side === 0 ? '' : 'enemy'}"><i style="width:${clamp(u.hp / u.maxHp * 100, 0, 100)}%"></i></div>`;
      html += `<div class="row"><span>الصحة</span><b>${Math.round(u.hp)}/${u.maxHp}</b></div>`;
      html += `<div class="row"><span>الضرر</span><b>${def.dmg}</b></div>`;
      if (u.job) html += `<div class="row"><span>شغال في</span><b>${BUILDINGS[u.job.building.type].name}</b></div>`;
      if (u.buildTarget) html += `<div class="row"><span>بيبني</span><b>${BUILDINGS[u.buildTarget.type].name}</b></div>`;
      if (u.side === 0) html += `<div class="q">دوس على الأرض يتحرك، ودوس على عدو يهجم</div>`;
      el.innerHTML = html;
    }
  }

  // ---------------- toasts ----------------
  toast(msg, kind = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = msg;
    this.el.toasts.appendChild(d);
    setTimeout(() => { d.style.transition = 'opacity .4s'; d.style.opacity = '0'; }, 2400);
    setTimeout(() => d.remove(), 2900);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  hint(key, msg) {
    if (this.hintsShown[key]) return;
    this.hintsShown[key] = true;
    this.toast(msg);
  }

  // ---------------- per frame ----------------
  refresh(dt, time) {
    const g = this.game;
    const res = g.sides[0].res;
    this.el.res.wood.textContent = fmt(res.wood);
    this.el.res.stone.textContent = fmt(res.stone);
    this.el.res.food.textContent = fmt(res.food);
    this.el.res.gold.textContent = fmt(res.gold);
    this.el.res.pop.textContent = `${g.popUsed(0)}/${g.sides[0].popCap}`;
    this.refreshCosts();
    if (this.selected && this.selected.kind === 'building') this.renderSel();
    if (this.moveMarker) { this.moveMarker.t -= dt * 1.6; if (this.moveMarker.t <= 0) this.moveMarker = null; }
    this.r.drawMinimap(this.mm, this.el.minimap.width, time);
  }
}

function labelOf(k) {
  return { wood: 'خشب', stone: 'حجر', food: 'أكل', gold: 'ذهب' }[k] || k;
}
