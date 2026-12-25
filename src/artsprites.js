// ---------------------------------------------------------------
// صلاح الدين - production sprite layer (19 RGBA assets, iso 2:1)
// Swap the files in assets/sprites + atlas.json and nothing else
// in the game has to change.
// ---------------------------------------------------------------
import { TILE_W, TILE_H, loadImage } from './util.js';

const HW = TILE_W / 2, HH = TILE_H / 2;

export const Art = {
  sprites: {},   // name -> {img, w, h, base}
  atlas: null,
  loaded: false,
  async load() {
    let atlas = null;
    try {
      const r = await fetch('assets/sprites/atlas.json');
      atlas = await r.json();
    } catch (e) { this.loaded = true; return; }
    this.atlas = atlas;
    const names = Object.keys(atlas);
    await Promise.all(names.map(async (n) => {
      try {
        const img = await loadImage(`assets/sprites/${n}.webp`);
        this.sprites[n] = { img, w: atlas[n].w, h: atlas[n].h, base: atlas[n].base };
      } catch (e) { /* missing asset: procedural art stays */ }
    }));
    this.loaded = true;
  },
  has(name) { return !!this.sprites[name]; }
};

// building type -> sprite name, per side (side 1 = European faction art)
const BUILDING_ART = {
  0: { keep: '10-keep', gate: '01-castle-gate', barracks: '02-barracks', farm: '03-farm-saqiya', house: '04-villager-house', woodcutter: '04-villager-house', wall: 'w1-wall-intact' },
  1: { keep: 'eu1-gatehouse', gate: 'eu1-gatehouse', barracks: 'eu2-barracks', house: 'eu3-house', woodcutter: 'eu3-house', wall: 'eu4-wall-v2' }
};
// how wide the sprite's base is drawn relative to the footprint width
const WIDTH_MULT = {
  keep: 0.86, gate: 1.0, barracks: 0.93, farm: 1.0, house: 1.0, woodcutter: 1.0, wall: 1.0, tower: 1.0, quarry: 1.0, market: 1.0
};

export function buildingSpriteName(b) {
  const set = BUILDING_ART[b.side] || BUILDING_ART[0];
  let name = set[b.type];
  if (!name) return null;
  if (b.type === 'wall') {
    const frac = b.hp / b.maxHp;
    if (frac < 0.2) name = 'w4-wall-rubble';
    else if (frac < 0.45) name = 'w3-wall-breached';
    else if (frac < 0.75) name = 'w2-wall-cracked';
    else name = b.side === 1 ? 'eu4-wall-v2' : 'w1-wall-intact';
  }
  if (b.type === 'gate' && b.hp / b.maxHp < 0.6) name = 'w5-gate-damaged';
  return Art.has(name) ? name : null;
}

// draw a sprite with its base bottom-centre on the footprint's front vertex
export function drawSpriteAt(ctx, name, cx, footBottomY, targetW, alpha = 1) {
  const a = Art.sprites[name];
  if (!a) return false;
  const sc = targetW / a.w;
  const dw = a.w * sc, dh = a.h * sc;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(a.img, cx - dw / 2, footBottomY - dh, dw, dh);
  if (alpha !== 1) ctx.globalAlpha = 1;
  return true;
}

// building sprite, returns false when there is no art for this type
export function drawBuildingSprite(ctx, b, time) {
  const name = buildingSpriteName(b);
  if (!name) return false;
  const size = b.size;
  const cx = b.cx, cy = b.cy;
  const footBottomY = cy + size * HH;
  const targetW = size * TILE_W * (WIDTH_MULT[b.type] || 1);
  // damage tint
  const frac = b.hp / b.maxHp;
  if (frac < 0.99) {
    ctx.save();
    ctx.globalAlpha = 0.10 + (1 - frac) * 0.22;
    ctx.globalCompositeOperation = 'multiply';
    drawSpriteAt(ctx, name, cx, footBottomY, targetW);
    ctx.restore();
  }
  drawSpriteAt(ctx, name, cx, footBottomY, targetW);
  if (b.hitFlash > 0) {
    ctx.save();
    ctx.globalAlpha = b.hitFlash * 0.35;
    ctx.globalCompositeOperation = 'lighter';
    drawSpriteAt(ctx, name, cx, footBottomY, targetW);
    ctx.restore();
  }
  return true;
}

// scenery sprites for tree / rock / bush tiles
export function drawNatureSprite(ctx, kind, cx, cy, variant, time) {
  let name = null, mult = 1;
  if (kind === 'tree') { name = variant > 0.45 ? 'sc1-palm' : 'sc2-young-palms'; mult = 1.15; }
  else if (kind === 'rock') { name = variant > 0.5 ? 'sc3-rock-cluster' : 'sc4-boulder'; mult = 1.0; }
  else if (kind === 'bush') { name = 'sc5-dry-shrub'; mult = 0.9; }
  if (!name || !Art.has(name)) return false;
  // gentle wind sway on palms
  const sway = kind === 'tree' ? Math.sin(time * 1.2 + variant * 6) * 0.012 : 0;
  ctx.save();
  if (sway) {
    ctx.translate(cx, cy + HH);
    ctx.rotate(sway);
    ctx.translate(-cx, -(cy + HH));
  }
  drawSpriteAt(ctx, name, cx, cy + HH, TILE_W * mult);
  ctx.restore();
  return true;
}

export function drawUnitSprite(ctx, u, time) {
  // villager art exists but has no directions yet, so animated procedural
  // units stay until the 8-direction sheet lands.
  return false;
}


// ---------------- villager walk sheet (8 directions x 6 frames) ----------------
export const Villager = {
  img: null, cell: 96, cols: 6, rows: 8, ready: false,
  // row order in the sheet: front, frontleft, left, backleft, back, backright, right, frontright
  rowForScreenDir: [6, 7, 0, 1, 2, 3, 4, 5], // E, SE, S, SW, W, NW, N, NE
  async load() {
    try {
      this.img = await loadImage('assets/sprites/villager-walk.png');
      this.ready = true;
    } catch (e) { this.ready = false; }
  }
};

export function drawVillager(ctx, u, time) {
  if (!Villager.ready || !u.sx) return false;
  // facing: convert the tile-space heading to the on-screen heading
  const dx = Math.cos(u.dir || 0), dy = Math.sin(u.dir || 0);
  const sxv = (dx - dy) * HW, syv = (dx + dy) * HH;
  const ang = Math.atan2(syv, sxv);
  let idx = Math.round(ang / (Math.PI / 4));
  idx = ((idx % 8) + 8) % 8;
  const row = Villager.rowForScreenDir[idx];
  const moving = u.state === 'move' || u.state === 'wander' || u.state === 'job' || u.state === 'build' || u.state === 'buildwork';
  const col = moving ? Math.floor(u.anim * 0.55) % Villager.cols : 0;
  const cell = Villager.cell;
  const targetH = 46;                       // world px per cell
  const scale = targetH / cell;
  const dw = cell * scale, dh = cell * scale;
  const gx = u.sx, gy = u.sy;               // ground point
  const ax = cell / 2, ay = cell - 6;       // anchor inside the cell
  ctx.drawImage(Villager.img, col * cell, row * cell, cell, cell,
    gx - ax * scale, gy - ay * scale, dw, dh);
  return true;
}


// standing poses for units whose 8-direction sheets have not landed yet
const UNIT_ART = { spearman: '06-spearman', archer: '07-archer', knight: '06-spearman' };
const PEASANT_ART = ['08-porter', '09-villager-woman', '05-villager'];

export function drawUnitIdleArt(ctx, u, time) {
  const name = u.type === 'peasant'
    ? PEASANT_ART[u.id % PEASANT_ART.length]
    : UNIT_ART[u.type];
  if (!name || !Art.has(name)) return false;
  const a = Art.sprites[name];
  const targetH = u.type === 'peasant' ? 46 : 54;
  const sc = targetH / a.h;
  const dw = a.w * sc, dh = a.h * sc;
  ctx.drawImage(a.img, u.sx - dw / 2, u.sy - dh * 0.94, dw, dh);
  return true;
}


// ---------------- generic 8-direction unit sheets ----------------
export const Sheets = {
  spearmanWalk: null, spearmanAttack: null, archerWalk: null, archerAttack: null,
  async load() {
    try { this.spearmanWalk = await loadImage('assets/sprites/spearman-walk.png'); } catch (e) { }
    try { this.spearmanAttack = await loadImage('assets/sprites/spearman-attack.png'); } catch (e) { }
    try { this.archerWalk = await loadImage('assets/sprites/archer-walk.png'); } catch (e) { }
    try { this.archerAttack = await loadImage('assets/sprites/archer-attack.png'); } catch (e) { }
  }
};

function screenRow(u) {
  const dx = Math.cos(u.dir || 0), dy = Math.sin(u.dir || 0);
  const sxv = (dx - dy) * HW, syv = (dx + dy) * HH;
  let idx = Math.round(Math.atan2(syv, sxv) / (Math.PI / 4));
  idx = ((idx % 8) + 8) % 8;
  return Villager.rowForScreenDir[idx];
}

function drawSheetCell(ctx, img, row, col, cols, u, targetH) {
  const cell = 96;
  const sc = targetH / cell;
  const dw = cell * sc, dh = cell * sc;
  ctx.drawImage(img, col * cell, row * cell, cell, cell,
    u.sx - (cell / 2) * sc, u.sy - (cell - 6) * sc, dw, dh);
}

// walk 6 + attack 4 for the archer, same player as the spearman
export function drawArcher(ctx, u, time) {
  const moving = u.state === 'move' || u.state === 'wander' || u.state === 'attack' || u.state === 'job' || u.state === 'build';
  const row = screenRow(u);
  if (u.atkAnim > 0 && Sheets.archerAttack) {
    const col = Math.min(3, Math.floor(u.atkAnim * 4));
    drawSheetCell(ctx, Sheets.archerAttack, row, col, 4, u, 56);
    return true;
  }
  if (Sheets.archerWalk) {
    const col = moving ? Math.floor(u.anim * 0.55) % 6 : 0;
    drawSheetCell(ctx, Sheets.archerWalk, row, col, 6, u, 56);
    return true;
  }
  return false;
}

// walk + one-shot attack for the spearman
export function drawSpearman(ctx, u, time) {
  const moving = u.state === 'move' || u.state === 'wander' || u.state === 'attack' || u.state === 'job' || u.state === 'build';
  const row = screenRow(u);
  if (u.atkAnim > 0 && Sheets.spearmanAttack) {
    const col = Math.min(3, Math.floor(u.atkAnim * 4));
    drawSheetCell(ctx, Sheets.spearmanAttack, row, col, 4, u, 58);
    return true;
  }
  if (Sheets.spearmanWalk) {
    const col = moving ? Math.floor(u.anim * 0.55) % 6 : 0;
    drawSheetCell(ctx, Sheets.spearmanWalk, row, col, 6, u, 58);
    return true;
  }
  return false;
}
