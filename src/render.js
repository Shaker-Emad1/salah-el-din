// ---------------------------------------------------------------
// صلاح الدين - renderer: camera, cached terrain chunks, depth
// sorted entities, effects, minimap.
// ---------------------------------------------------------------
import { TILE_W, TILE_H, HW, HH, isoToScreen, screenToIso, Assets, clamp, fbm } from './util.js';
import { T, BUILDINGS, UNITS } from './game.js';
import { drawTree, drawRock, drawBush, drawUnit, drawDecor } from './sprites.js';
import { drawBuilding, footprint, selectionRing, drawHpBar } from './buildings_draw.js';
import { Art, drawBuildingSprite, drawNatureSprite, drawVillager, drawUnitIdleArt, drawSpearman, drawArcher } from './artsprites.js';

const CH = 8; // tiles per terrain chunk

// land biome ramp: pale sand -> dark sand -> gravel desert -> dry valley -> river green
// measured against the reference render: ground #f0bd7c, light #f9c383, shade #a8805c
const BIO_STOPS = [
  [255, 205, 148], [248, 192, 130], [242, 184, 122], [228, 170, 114], [160, 168, 112]
];
const BIO_LUT = (() => {
  const out = [];
  for (let k = 0; k <= 40; k++) {
    const t = (k / 40) * (BIO_STOPS.length - 1);
    const i0 = Math.min(BIO_STOPS.length - 1, Math.floor(t)), i1 = Math.min(BIO_STOPS.length - 1, i0 + 1);
    const f = t - i0;
    const c0 = BIO_STOPS[i0], c1 = BIO_STOPS[i1];
    out.push('rgb(' + Math.round(c0[0] + (c1[0] - c0[0]) * f) + ',' +
      Math.round(c0[1] + (c1[1] - c0[1]) * f) + ',' +
      Math.round(c0[2] + (c1[2] - c0[2]) * f) + ')');
  }
  return out;
})();

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.game = game;
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.tracks = this.makeTracks();
    this.quality = 'mid';                       // low | mid | high
    this.dpr = this.targetDpr();
    this.chunks = new Map();
    this.lastTV = -1;
    this.w = 0; this.h = 0;
    this.resize();
    this.centerOn(9, 45);
  }

  // worn cart tracks: a handful of wandering paths, fixed by the map seed
  makeTracks() {
    const out = [];
    let seed = 987654321;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let n = 0; n < 6; n++) {
      let x = 6 + rnd() * (this.game.w - 12), y = 6 + rnd() * (this.game.h - 12);
      let ang = rnd() * 6.28;
      const pts = [];
      for (let k = 0; k < 34; k++) {
        ang += (rnd() - 0.5) * 0.5;
        x += Math.cos(ang) * 1.4; y += Math.sin(ang) * 1.4;
        if (!this.game.inBounds(Math.round(x), Math.round(y))) break;
        if (this.game.terrainAt(Math.round(x), Math.round(y)) === T.WATER) { ang += 1.4; continue; }
        pts.push([x, y]);
      }
      if (pts.length > 8) out.push(pts);
    }
    return out;
  }

  targetDpr() {
    const cap = this.quality === 'high' ? 2 : this.quality === 'low' ? 1 : 1.5;
    return Math.min(cap, window.devicePixelRatio || 1);
  }
  setQuality(q) {
    this.quality = q;
    this.resize();
    this.shiftY = 0;         // half the height of the bottom bar, in CSS px
    this.clampCam();
    if (this.game && this.game.terrainVersion !== undefined) this.lastTV = -1;
  }
  resize() {
    const c = this.canvas;
    const w = window.innerWidth, h = window.innerHeight;
    this.dpr = this.targetDpr();
    c.width = Math.floor(w * this.dpr);
    c.height = Math.floor(h * this.dpr);
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    this.w = w; this.h = h;
    this.baseZoom = clamp(Math.min(w / 700, h / 320), 0.55, 2.2);
    if (!this.userZoomed) this.cam.zoom = this.baseZoom;
    if (this.bandBottom) this.bandBottom = h;
  }

  // frame my whole castle inside the playable band (between the two bars),
  // so the keep tower is never cut by the resource bar and nothing spills off
  // the sides. Called whenever the bars are measured or the window resizes.
  fitCastle(lift) {
    const side = this.game.mySide === undefined ? 0 : this.game.mySide;
    const bs = (this.game.buildings || []).filter(b => b.side === side);
    if (!bs.length) return;
    // frame the castle itself: the keep, its walls and the courtyard. Distant
    // farms and huts may fall outside the frame; the fortress must not shrink
    // every time the village grows.
    const keep = bs.find(b => b.type === 'keep') || bs[0];
    const kcx = keep.gx + (keep.size || 1) / 2, kcy = keep.gy + (keep.size || 1) / 2;
    // the fortress is the keep building itself (a 5x5 footprint that draws its
    // own curtain wall, gatehouse and yard), so frame that and leave the village out
    const core = [keep];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const b of core) {
      const s = b.size || 1;
      for (const [gx, gy] of [[b.gx, b.gy], [b.gx + s, b.gy], [b.gx, b.gy + s], [b.gx + s, b.gy + s]]) {
        const p = isoToScreen(gx, gy);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    minY -= 8;                                    // a little air over the tower finial                                   // headroom for the keep tower above the far corner
    const top = this.bandTop || 0;
    const bot = this.bandBottom || this.h;
    const availH = Math.max(140, bot - top);
    const m = 4;
    const z = Math.min((this.w - m * 2) / Math.max(1, maxX - minX),
                       (availH - 52) / Math.max(1, maxY - minY));   // clear air under the resource bar and over the build bar
    // frame close: the reference look is a big gate and towers with the wall
    // running off the edges, not the whole fortress shrunk into the band
    this.cam.zoom = clamp(z * 1.95, 0.35, 4.0);
    this.cam.x = (minX + maxX) / 2;
    this.cam.y = (minY + maxY) / 2 - (lift || 0) * availH / this.cam.zoom;
    this.cam.y -= 34 / this.cam.zoom;   // keep the tower's finial clear of the resource bar
    this.shiftY = this.h / 2 - (top + bot) / 2;
    this.clampCam();
  }

  centerOn(gx, gy) {
    const p = isoToScreen(gx, gy);
    this.cam.x = p.x; this.cam.y = p.y;
  }

  clampCam() {
    // the map's iso corners: the left/right extremes come from the far corners,
    // the top/bottom extremes from the near and far corner of the diamond
    const left = isoToScreen(0, this.game.h), right = isoToScreen(this.game.w, 0);
    const top = isoToScreen(0, 0), bottom = isoToScreen(this.game.w, this.game.h);
    const pad = 140;
    this.cam.x = clamp(this.cam.x, left.x - pad, right.x + pad);
    this.cam.y = clamp(this.cam.y, top.y - pad, bottom.y + pad);
  }

  worldToScreen(gx, gy) {
    const p = isoToScreen(gx, gy);
    const z = this.cam.zoom;
    return { x: (p.x - this.cam.x) * z + this.w / 2, y: (p.y - this.cam.y) * z + this.h / 2 };
  }
  screenToWorld(px, py) {
    const z = this.cam.zoom;
    const wx = (px - this.w / 2) / z + this.cam.x;
    const wy = (py - (this.h / 2 - this.shiftY)) / z + this.cam.y;
    return screenToIso(wx, wy);
  }

  // ---------------- terrain ----------------
  // a W x H canvas holding the biome colour of every tile; drawn once per map
  // the biome field, filled so water carries the nearest land value, cached per map
  bioField() {
    const game = this.game;
    if (!game.bioT) return null;
    if (this._bioF && this._bioFor === game.bioT) return this._bioF;
    const W = game.w, H = game.h, N = W * H;
    const fill = (src) => {
      const F = new Float32Array(src);
      const mask = new Uint8Array(N);
      for (let i = 0; i < N; i++) mask[i] = src[i] >= 0 ? 1 : 0;
      for (let pass = 0; pass < 40; pass++) {
        let changed = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (mask[i]) continue;
          let s = 0, n = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const X = x + dx, Y = y + dy;
            if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
            const j = Y * W + X;
            if (!mask[j]) continue;
            s += F[j]; n++;
          }
          if (n) { F[i] = s / n; mask[i] = 2; changed++; }
        }
        if (!changed) break;
        for (let i = 0; i < N; i++) if (mask[i] === 2) mask[i] = 1;
      }
      return F;
    };
    const land = new Uint8Array(N);
    for (let i = 0; i < N; i++) land[i] = game.bioT[i] >= 0 ? 1 : 0;
    this._bioF = { W, H, F: fill(game.bioT), G: fill(game.bioG), land };
    this._bioFor = game.bioT;
    return this._bioF;
  }

  chunkCanvas(cx, cy, tv) {
    const S = Math.min(1.5, this.dpr);         // bake at device pixels
    const key = cx + ',' + cy + ',' + S;
    const cached = this.chunks.get(key);
    if (cached && cached.tv === tv) return cached;
    const tiles = CH;
    const ox = cx * tiles, oy = cy * tiles;
    const wpx = (tiles + tiles) * HW + TILE_W;
    const hpx = (tiles + tiles) * HH + TILE_H;
    const c = cached ? cached.canvas : document.createElement('canvas');
    c.width = Math.ceil(wpx * S); c.height = Math.ceil(hpx * S);
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const origin = isoToScreen(ox, oy);
    const offX = -origin.x + tiles * HW;
    const offY = -origin.y;
    const game = this.game;

    g.save();
    // ---- ground: one continuous texture that runs past the map edge ----
    const tex = (Assets.tileCanvas && (Assets.tileCanvas.dirt || Assets.tileCanvas.grass));
    if (tex) {
      const tw = tex.width, th = tex.height;
      const sx = -(((offX * S) % tw) + tw) % tw;
      const sy = -(((offY * S) % th) + th) % th;
      for (let y = sy; y < c.height; y += th) {
        for (let x = sx; x < c.width; x += tw) g.drawImage(tex, x, y);
      }
    } else {
      g.fillStyle = '#a08a5e';
      g.fillRect(0, 0, c.width, c.height);
    }

    // ---- tiles: water, rock base and per-tile tint ----
    g.setTransform(S, 0, 0, S, offX * S, offY * S);
    const diamondPath = (px, py) => {
      g.beginPath();
      g.moveTo(px, py - HH);
      g.lineTo(px + HW, py);
      g.lineTo(px, py + HH);
      g.lineTo(px - HW, py);
      g.closePath();
    };
    for (let y = oy; y < oy + tiles; y++) {
      for (let x = ox; x < ox + tiles; x++) {
        if (!game.inBounds(x, y)) continue;
        const i = game.idx(x, y);
        const t = game.terrain[i];
        const p = isoToScreen(x + 0.5, y + 0.5);
        const v = game.variant[i];
        if (t === T.WATER) {
          continue;
        } else if (t === T.ROCK) {
          g.save(); diamondPath(p.x, p.y);
          g.fillStyle = '#8f8878'; g.fill(); g.restore();
        }
      }
    }

    const blob = (px, py, r, col, alpha) => {
      const gr = g.createRadialGradient(px, py, r * 0.15, px, py, r);
      gr.addColorStop(0, col); gr.addColorStop(0.62, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha; g.fillStyle = gr;
      g.beginPath(); g.arc(px, py, r, 0, 6.3); g.fill(); g.globalAlpha = 1;
    };
    // shoreline
    for (let y = oy; y < oy + tiles; y++) {
      for (let x = ox; x < ox + tiles; x++) {
        if (!game.inBounds(x, y)) continue;
        const t = game.terrain[game.idx(x, y)];
        if (t === T.WATER) continue;
        let nearWater = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (game.terrainAt(x + dx, y + dy) === T.WATER) { nearWater = true; break; }
        }
        if (!nearWater) continue;
        const p = isoToScreen(x + 0.5, y + 0.5);
        // wet sand: a darker, cooler band right where the land meets the water
        blob(p.x, p.y, 26, 'rgba(126,100,66,.55)', 0.34);
      }
    }
    // ---- ground variety: dunes, gravel, cracks and old cart tracks ----
    const hash = (x, y) => {
      let h = (x * 374761393 + y * 668265263) | 0;
      h = (h ^ (h >> 13)) * 1274126177 | 0;
      return ((h ^ (h >> 16)) >>> 0) / 4294967295;
    };
    for (let gy2 = Math.floor(oy / 7) * 7; gy2 < oy + tiles; gy2 += 7) {
      for (let gx2 = Math.floor(ox / 7) * 7; gx2 < ox + tiles; gx2 += 7) {
        const h = hash(gx2 + 11, gy2 + 29);
        const px = gx2 + hash(gx2, gy2 + 5) * 6, py = gy2 + hash(gx2 + 3, gy2) * 6;
        if (!game.inBounds(Math.round(px), Math.round(py))) continue;
        if (game.terrainAt(Math.round(px), Math.round(py)) === T.WATER) continue;
        const q = isoToScreen(px, py);
        blob(q.x, q.y, 150 + h * 70, h > 0.5 ? 'rgba(248,228,182,.50)' : 'rgba(92,70,36,.50)', 0.06 + h * 0.05);
      }
    }
    for (let y = oy; y < oy + tiles; y++) {
      for (let x = ox; x < ox + tiles; x++) {
        if (!game.inBounds(x, y)) continue;
        const i2 = game.idx(x, y);
        if (game.terrain[i2] === T.WATER) continue;
        const h = hash(x, y);
        const p = isoToScreen(x + 0.5, y + 0.5);
        if (h < 0.16) {
          for (let k = 0; k < 4; k++) {
            const hx = hash(x * 3 + k, y * 7 - k), hy = hash(x * 5 - k, y * 3 + k);
            g.fillStyle = k % 2 ? 'rgba(116,98,66,.42)' : 'rgba(242,230,200,.44)';
            g.beginPath();
            g.arc(p.x + (hx - 0.5) * HW * 1.4, p.y + (hy - 0.5) * HH * 1.4, 1.1 + hx * 1.5, 0, 6.3);
            g.fill();
          }
        }
        if (h > 0.93) {
          g.strokeStyle = 'rgba(88,70,42,.34)'; g.lineWidth = 1.1;
          g.beginPath();
          let cx2 = p.x - 8, cy2 = p.y + (hash(x, y + 1) - 0.5) * 10;
          g.moveTo(cx2, cy2);
          for (let k = 0; k < 3; k++) {
            cx2 += 6; cy2 += (hash(x + k, y + 2) - 0.5) * 7;
            g.lineTo(cx2, cy2);
          }
          g.stroke();
        }
      }
    }
    for (const tr of this.tracks) {
      for (let k = 1; k < tr.length; k++) {
        const a = isoToScreen(tr[k - 1][0], tr[k - 1][1]);
        const b = isoToScreen(tr[k][0], tr[k][1]);
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len * 5, ny = dx / len * 5;
        g.strokeStyle = 'rgba(82,62,34,.22)'; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(a.x + nx, a.y + ny); g.lineTo(b.x + nx, b.y + ny); g.stroke();
        g.beginPath(); g.moveTo(a.x - nx, a.y - ny); g.lineTo(b.x - nx, b.y - ny); g.stroke();
      }
    }

    // dry scrub detail
    for (let y = oy; y < oy + tiles; y++) {
      for (let x = ox; x < ox + tiles; x++) {
        if (!game.inBounds(x, y)) continue;
        const v = game.variant[game.idx(x, y)];
        if (v < 0.78) continue;
        const p = isoToScreen(x + 0.5, y + 0.5);
        g.strokeStyle = 'rgba(120,112,70,.4)'; g.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const gx2 = p.x + Math.sin(x * 7 + k * 3) * 16;
          const gy2 = p.y + Math.cos(y * 5 + k * 2) * 7;
          g.beginPath(); g.moveTo(gx2, gy2); g.lineTo(gx2 + 1, gy2 - 3); g.stroke();
        }
      }
    }

    // the river simply ends at the map edge: an extended mouth read as a stray
    // teal parallelogram floating in the desert, so it is gone.
    // soft edge shading so the eye stays on the playable map
    g.restore();

    const entry = { canvas: c, tv, ox, oy, wpx, hpx };
    this.chunks.set(key, entry);
    return entry;
  }

  // trace the water region's boundary and round off every tile corner
  waterOutline(tv) {
    if (this._wOutline && this._wOutlineTv === tv) return this._wOutline;
    const game = this.game, W = game.w, H = game.h;
    const isWater = (x, y) => x >= 0 && y >= 0 && x < W && y < H && game.terrain[y * W + x] === T.WATER;
    const edges = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!isWater(x, y)) continue;
        const A = isoToScreen(x + 0.5, y), B = isoToScreen(x + 1, y + 0.5);
        const C = isoToScreen(x + 0.5, y + 1), D = isoToScreen(x, y + 0.5);
        if (!isWater(x + 1, y)) edges.push([A, B]);
        if (!isWater(x, y + 1)) edges.push([B, C]);
        if (!isWater(x - 1, y)) edges.push([C, D]);
        if (!isWater(x, y - 1)) edges.push([D, A]);
      }
    }
    const key = (p) => Math.round(p.x * 4) + ',' + Math.round(p.y * 4);
    const byStart = new Map();
    for (const e of edges) {
      const k = key(e[0]);
      if (!byStart.has(k)) byStart.set(k, []);
      byStart.get(k).push(e);
    }
    const used = new Set();
    const loops = [];
    for (const e of edges) {
      if (used.has(e)) continue;
      const loop = [];
      let cur = e;
      while (cur && !used.has(cur)) {
        used.add(cur);
        loop.push(cur[0]);
        const nxt = (byStart.get(key(cur[1])) || []).find(c => !used.has(c));
        cur = nxt;
      }
      if (loop.length > 2) loops.push(loop);
    }
    const smooth = (pts, iters) => {
      let p = pts;
      for (let k = 0; k < iters; k++) {
        const out = [];
        for (let i = 0; i < p.length; i++) {
          const a = p[i], b = p[(i + 1) % p.length];
          out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
          out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
        }
        p = out;
      }
      return p;
    };
    this._wOutline = loops.map(l => smooth(l, 2));
    this._wOutlineTv = tv;
    return this._wOutline;
  }

  // One continuous screen-space biome field, drawn over the baked terrain chunks.
  // Baking it per chunk made chunk-shaped tone steps, because each chunk was
  // minified with its own sampling phase. Screen space has no chunk borders at all.
  // dirt roads between the kingdoms, stroked as one smooth polyline in world
  // space so the edges are clean instead of a tile staircase
  drawRoads(ctx) {
    const game = this.game;
    if (!game.roads || !game.roads.length) return;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const path = (pts, off) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = isoToScreen(pts[i][0], pts[i][1]);
        let nx = 0, ny = 0;
        if (i < pts.length - 1) {
          const q = isoToScreen(pts[i + 1][0], pts[i + 1][1]);
          const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
          nx = -dy / l; ny = dx / l;
        }
        const x = p.x + nx * off, y = p.y + ny * off;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    };
    const rnd = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
    for (const pts of game.roads) {
      // soft shoulder, then the worn core: the track is a path, not a motorway
      ctx.strokeStyle = 'rgba(150,120,82,.20)'; ctx.lineWidth = 24; path(pts, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(170,139,96,.34)'; ctx.lineWidth = 11; path(pts, 0); ctx.stroke();
      // two wheel ruts, a little uneven so the track never reads as a vector stroke
      ctx.strokeStyle = 'rgba(96,74,48,.30)'; ctx.lineWidth = 2.4;
      for (const side of [-3.1, 3.1]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = isoToScreen(pts[i][0], pts[i][1]);
          let nx = 0, ny = 0;
          if (i < pts.length - 1) {
            const q = isoToScreen(pts[i + 1][0], pts[i + 1][1]);
            const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
            nx = -dy / l; ny = dx / l;
          }
          const wob = (rnd(i + side * 7) - 0.5) * 1.4;
          const x = p.x + nx * (side + wob), y = p.y + ny * (side + wob);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // gravel kicked to both sides
      ctx.fillStyle = 'rgba(92,72,46,.42)';
      for (let i = 0; i < pts.length - 1; i++) {
        const p = isoToScreen(pts[i][0], pts[i][1]);
        const q = isoToScreen(pts[i + 1][0], pts[i + 1][1]);
        const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
        const nx = -dy / l, ny = dx / l;
        for (let g2 = 0; g2 < 2; g2++) {
          const t = rnd(i * 3 + g2);
          if (t > 0.62) continue;
          const side = (g2 ? 1 : -1) * (5.2 + rnd(i + g2 * 11) * 4.5);
          const x = p.x + nx * side + (rnd(i * 5 + g2) - 0.5) * l * 0.5;
          const y = p.y + ny * side + (rnd(i * 7 + g2) - 0.5) * l * 0.5;
          const r = 0.9 + rnd(i + g2 * 3) * 1.5;
          ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  drawBiome(ctx) {
    const bf = this.bioField();
    if (!bf) return;
    const z = this.cam.zoom * this.dpr;
    const cw = this.canvas.width, chh = this.canvas.height;
    const OSD = 4;                                  // device px per sample
    const ow = Math.max(1, Math.ceil(cw / OSD)), oh = Math.max(1, Math.ceil(chh / OSD));
    const key = this.cam.x.toFixed(1) + ',' + this.cam.y.toFixed(1) + ',' + z + ',' + cw + ',' + chh;
    if (this._bioKey !== key || !this._bioOv) {
      if (!this._bioOv || this._bioOv.width < ow || this._bioOv.height < oh) {
        this._bioOv = document.createElement('canvas');
        this._bioOv.width = Math.max(ow, 512); this._bioOv.height = Math.max(oh, 512);
      }
      const og = this._bioOv.getContext('2d');
      const oimg = og.createImageData(ow, oh);
      const od = oimg.data;
      // four real regions with a crisp but noisy border, not a soft wash
      // the four ground bands, measured off the reference render:
      // lit sand #f9c383 / body #f0bd7c / gravel #ce9e6e / shade #a8805c
      const bands = [[255, 238, 172], [255, 230, 164], [255, 212, 150], [232, 180, 126]];
      const WET = [126, 96, 60];
      const W = bf.W, H = bf.H, F = bf.F, G = bf.G, LAND = bf.land;
      const at = (A, x, y) => {
        x = x < 0 ? 0 : x >= W ? W - 1 : x;
        y = y < 0 ? 0 : y >= H ? H - 1 : y;
        return A[y * W + x];
      };
      const camX = this.cam.x, camY = this.cam.y;
      // a fixed random table, indexed by world cell: the ground grain is locked to the
      // map, so it never swims while the camera pans and costs one array read per sample
      let tbl = this._grainTbl;
      if (!tbl) {
        tbl = this._grainTbl = new Float32Array(65536);
        let sd = 20261226 >>> 0;
        for (let i = 0; i < 65536; i++) {
          sd ^= sd << 13; sd >>>= 0; sd ^= sd >>> 17; sd ^= sd << 5; sd >>>= 0;
          tbl[i] = sd / 4294967296;
        }
      }
      const gr = (ix, iy) => tbl[((iy & 255) << 8) | (ix & 255)];
      let qPrev = -1;
      for (let py = 0; py < oh; py++) {
        qPrev = -1;
        const sy = (py + 0.5) * OSD;
        const wy = (sy - chh / 2) / z + camY;
        for (let px = 0; px < ow; px++) {
          const sx = (px + 0.5) * OSD;
          const wx = (sx - cw / 2) / z + camX;
          const tx = (wx / HW + wy / HH) / 2 - 0.5;
          const ty = (wy / HH - wx / HW) / 2 - 0.5;
          const x0 = Math.floor(tx), y0 = Math.floor(ty);
          const fx = tx - x0, fy = ty - y0;
          const o = (py * ow + px) * 4;
          const m = (at(LAND, x0, y0) * (1 - fx) + at(LAND, x0 + 1, y0) * fx) * (1 - fy) +
                    (at(LAND, x0, y0 + 1) * (1 - fx) + at(LAND, x0 + 1, y0 + 1) * fx) * fy;
          if (m <= 0.004) { od[o + 3] = 0; continue; }
          const bt = (at(F, x0, y0) * (1 - fx) + at(F, x0 + 1, y0) * fx) * (1 - fy) +
                     (at(F, x0, y0 + 1) * (1 - fx) + at(F, x0 + 1, y0 + 1) * fx) * fy;
          const gv = Math.max(0, Math.min(1,
            (at(G, x0, y0) * (1 - fx) + at(G, x0 + 1, y0) * fx) * (1 - fy) +
            (at(G, x0, y0 + 1) * (1 - fx) + at(G, x0 + 1, y0 + 1) * fx) * fy));
          const NB = bands.length - 1;
          const gx = Math.floor(wx / 3.1), gy = Math.floor(wy / 3.1);
          const px2 = Math.floor(wx / 2.3), py2 = Math.floor(wy / 2.3);
          // no gradient between regions: the band value is nudged per pixel by a
          // world-locked random, so the seam between two regions breaks into a ragged
          // 2-3px dither along the real contour instead of a soft wash
          const qRaw = Math.max(0, Math.min(1, bt / 3.6)) * NB;
          // the dither only needs to be as wide as the local slope: a shallow slope
          // would otherwise smear the seam over dozens of pixels
          const slope = qPrev < 0 ? 0.02 : Math.abs(qRaw - qPrev);
          qPrev = qRaw;
          const q = qRaw + (gr(px2, py2) - 0.5) * Math.max(0.004, Math.min(0.05, slope * 1.4));
          const k = Math.max(0, Math.min(NB - 1, Math.floor(q)));
          const fr = q - k;
          const inBorder = fr < 0.5 ? fr < 0.08 : fr > 0.92;
          const c0 = bands[k];
          let r0 = c0[0], g0 = c0[1], b0 = c0[2];

          // ---- per-region ground detail, drawn into the same field ----
          let dr = 0;
          if (k === 0) {                              // light sand: wind ripples
            const w2 = gr(gx >> 1, gy >> 1);
            const rip = Math.sin((wy * 0.86 + wx * 0.30) * 0.62 + w2 * 3.4);
            dr = (rip > 0.55 ? 6 : rip < -0.45 ? -7 : 0) + (gr(gx, gy) - 0.5) * 14;
            if (gr(gx >> 1, gy >> 1) > 0.94) dr -= 12;   // same grit as the darker sand
          } else if (k === 1) {                       // mid sand: grit
            dr = (gr(gx, gy) - 0.5) * 15;
            if (gr(gx >> 1, gy >> 1) > 0.93) dr -= 8;
          } else if (k === 2) {
            // ground tone only: the stone pieces themselves are drawn as shapes in
            // drawGroundDetail, where they stay crisp at any zoom
            dr = (gr(gx, gy) - 0.5) * 15;
            if (gr(gx >> 1, gy >> 1) > 0.90) dr -= 8;
          } else {                                    // dark: heavy grit
            dr = (gr(gx, gy) - 0.5) * 14;
            if (gr(gx >> 1, gy >> 1) > 0.88) dr -= 9;
          }
          if (inBorder && gr(gx, gy) > 0.88) dr -= 11;  // a few loose stones on the seam
          r0 += dr; g0 += dr * 0.92; b0 += dr * 0.80;


          od[o] = r0 + (WET[0] - r0) * gv;
          od[o + 1] = g0 + (WET[1] - g0) * gv;
          od[o + 2] = b0 + (WET[2] - b0) * gv;
          od[o + 3] = Math.round(255 * Math.min(1, m));
        }
      }
      og.putImageData(oimg, 0, 0);
      this._bioKey = key;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.97;
    ctx.drawImage(this._bioOv, 0, 0, ow, oh, 0, 0, ow * OSD, oh * OSD);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawTerrain(ctx) {
    const game = this.game;
    const tv = game.terrainVersion || 0;
    if (tv !== this.lastTV) { this.chunks.clear(); this.lastTV = tv; }
    const z = this.cam.zoom;
    const vw = this.w / z, vh = this.h / z;
    const wx = this.cam.x - vw / 2, wy = this.cam.y - vh / 2;
    const nCh = Math.ceil(game.w / CH);
    if (this.chunks.size > 12) {
      for (const [k, e] of this.chunks) {
        const ox2 = isoToScreen(e.ox, e.oy);
        const dx2 = ox2.x - CH * HW;
        if (dx2 + e.wpx < wx - 900 || dx2 > wx + vw + 900 || ox2.y + e.hpx < wy - 900 || ox2.y > wy + vh + 900) this.chunks.delete(k);
      }
    }
    for (let cy = -1; cy <= nCh; cy++) {
      for (let cx = -1; cx <= nCh; cx++) {
        const origin = isoToScreen(cx * CH, cy * CH);
        const dx = origin.x - CH * HW;
        const dy = origin.y;
        const wpx = (CH + CH) * HW + TILE_W;
        const hpx = (CH + CH) * HH + TILE_H;
        // cull BEFORE building anything
        if (dx + wpx < wx - 40 || dx > wx + vw + 40) continue;
        if (dy + hpx < wy - 40 || dy > wy + vh + 40) continue;
        const entry = this.chunkCanvas(cx, cy, tv);
        ctx.drawImage(entry.canvas, dx, dy, entry.wpx, entry.hpx);
        if (this.debug) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,0,0,.9)'; ctx.lineWidth = 2 / this.cam.zoom;
          ctx.strokeRect(dx, dy, entry.wpx, entry.hpx);
          ctx.fillStyle = 'rgba(255,0,0,.9)';
          ctx.font = `${11 / this.cam.zoom}px sans-serif`;
          ctx.fillText(`chunk ${cx},${cy}`, dx + 8, dy + 16);
          ctx.restore();
        }
      }
    }
    this.drawBiome(ctx);
    this.drawGroundDetail(ctx);
    this.drawRoads(ctx);
    this.drawWater(ctx);
  }


  // readable ground detail at play zoom: the biome field decides the colour, this
  // decides the material - wind ripples in the open sand, grit on the dark ground,
  // cracks and pebbles in the rock. Density is set in screen space, so it stays a
  // scatter and never lines up into a grid.
  drawGroundDetail(ctx) {
    const game = this.game;
    const bt = game.bioT;
    if (!bt) return;
    const z = this.cam.zoom;
    if (z < 0.38) return;
    const cell = 46 / z;
    const vw = this.w / z, vh = this.h / z;
    const cx0 = Math.floor((this.cam.x - vw / 2) / cell) - 1, cx1 = Math.ceil((this.cam.x + vw / 2) / cell) + 1;
    const cy0 = Math.floor((this.cam.y - vh / 2) / cell) - 1, cy1 = Math.ceil((this.cam.y + vh / 2) / cell) + 1;
    if ((cx1 - cx0) * (cy1 - cy0) > 3000) return;
    const hash = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
    ctx.save();
    ctx.lineCap = 'round';
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const r0 = hash(cx, cy, 1), r1 = hash(cx, cy, 2), r2 = hash(cx, cy, 3), r3 = hash(cx, cy, 4), r4 = hash(cx, cy, 5);
        const sx = (cx + 0.1 + r0 * 0.8) * cell, sy = (cy + 0.1 + r1 * 0.8) * cell;
        const iso = screenToIso(sx, sy);
        const tx = Math.floor(iso.x), ty = Math.floor(iso.y);
        if (tx < 1 || ty < 1 || tx >= game.w - 1 || ty >= game.h - 1) continue;
        const band = bt[ty * game.w + tx];
        if (!(band >= 0)) continue;
        // the same mapping the colour field uses, so the material always matches the
        // region it sits on (bt runs 0..5, the field packs it into three bands)
        const b = Math.min(2, Math.floor(Math.max(0, Math.min(1, band / 3.6)) * 3));

        if (b === 0) {
          // wind ripples come in patches, at their own angle and length: whole stretches
          // of open sand carry none, which is what keeps it from reading as cloth
          const patch = hash(Math.floor(sx / 190), Math.floor(sy / 190), 31);
          if (patch > 0.34) {
            const nR = 1 + Math.floor(r4 * 2);
            for (let i = 0; i < nR; i++) {
              const ang = (hash(cx + i * 3, cy + i, 32) - 0.5) * 1.5 + (r3 - 0.5) * 0.8;
              const L = cell * (0.22 + hash(cx, cy + i * 5, 33) * 0.72);
              const bx = sx + (hash(cx + i, cy, 34) - 0.5) * cell * 0.7;
              const by = sy + (hash(cx, cy + i, 35) - 0.5) * cell * 0.7;
              const amp = cell * (0.02 + hash(i, cx, cy) * 0.05);
              const ca = Math.cos(ang), sa = Math.sin(ang);
              for (const [col, wd, off] of [['rgba(255,252,238,.19)', 1.8, 0], ['rgba(140,112,74,.15)', 1.7, 2.0]]) {
                ctx.strokeStyle = col; ctx.lineWidth = wd;
                ctx.beginPath();
                for (let k = 0; k <= 5; k++) {
                  const t = k / 5;
                  const u = L * t, w2 = Math.sin(t * 5.4 + r3 * 6.28 + i) * amp + off;
                  const px = bx + ca * u - sa * w2, py = by + sa * u + ca * w2;
                  if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.stroke();
              }
            }
          }
        }
        if (b === 0 || b === 1) {
          // loose grit: clusters with open ground between them. Half the density it
          // used to carry - the eye reads even spacing as a grid, and sparse clusters
          // read as ground.
          const cl = hash(Math.floor(sx / 150) + 2, Math.floor(sy / 150), 41);
          if (cl > 0.42) {
            const nS = 1 + Math.floor(r2 * 3);
            const cxr = sx + (r3 - 0.5) * cell * 0.5, cyr = sy + (r4 - 0.5) * cell * 0.5;
            for (let i = 0; i < nS; i++) {
              const a1 = hash(cx * 3 + i, cy, 6), a2 = hash(cx, cy * 5 + i, 7);
              const r = 1.0 + Math.pow(hash(i, cx + cy, 8), 3.0) * 8.0;
              const px = cxr + (a1 - 0.5) * cell * 0.34, py = cyr + (a2 - 0.5) * cell * 0.34;
              const dark = hash(i, cx * 2, cy) > 0.7;
              ctx.fillStyle = dark ? 'rgba(126,102,74,.20)' : 'rgba(150,124,90,.15)';
              ctx.beginPath(); ctx.arc(px, py, r, 0, 6.3); ctx.fill();
              ctx.fillStyle = dark ? 'rgba(226,210,182,.10)' : 'rgba(240,226,196,.17)';
              ctx.beginPath(); ctx.arc(px - r * 0.28, py - r * 0.38, r * 0.62, 0, 6.3); ctx.fill();
            }
          }
          if (hash(cx, cy, 42) > 0.93) {
            const px = sx + (hash(cx, cy, 43) - 0.5) * cell, py = sy + (hash(cx, cy, 44) - 0.5) * cell;
            const r = 2 + hash(cx, cy, 45) * 5;
            ctx.fillStyle = 'rgba(150,124,90,.15)';
            ctx.beginPath(); ctx.arc(px, py, r, 0, 6.3); ctx.fill();
            ctx.fillStyle = 'rgba(240,226,196,.16)';
            ctx.beginPath(); ctx.arc(px - r * 0.28, py - r * 0.38, r * 0.6, 0, 6.3); ctx.fill();
          }
        } else if (b === 2) {
          // cut stone: outcrops, not a scatter. A low-frequency mask leaves whole
          // stretches of ground bare, and where stone does surface it comes in tight
          // groups of mixed size, shape and tone - some pale, some dark, some almost
          // buried in the dust. Six equal hexagons on a lattice is what made the old
          // version read as the map's own grid.
          const patch = hash(Math.floor(sx / 210) + 7, Math.floor(sy / 210), 51);
          if (patch > 0.44) {
            const nP = 1 + Math.floor(r2 * 2);
            const gx2 = sx + (hash(cx, cy, 52) - 0.5) * cell * 0.55;
            const gy2 = sy + (hash(cx, cy, 53) - 0.5) * cell * 0.55;
            for (let i = 0; i < nP; i++) {
              const hx = hash(cx * 5 + i, cy * 3, 21), hy = hash(cx + i * 9, cy * 7, 22);
              const bx2 = gx2 + (hx - 0.5) * cell * 0.58, by2 = gy2 + (hy - 0.5) * cell * 0.58;
              const sz = hash(i * 3 + cx, cy + i, 23);
              // mostly gravel, the odd proper boulder
              const rr = sz > 0.93 ? 8 + sz * 11 : 1.8 + Math.pow(sz, 3.0) * 7.5;
              const kind = hash(cx + i * 17, cy + i * 5, 25);
              const verts = kind < 0.30 ? 4 : kind < 0.58 ? 5 : kind < 0.78 ? 6 : kind < 0.92 ? 7 : 8;
              const rot = hash(cx + i, cy * 3, 26) * 6.28;
              const flat = 0.42 + hash(cx, cy + i, 27) * 0.42;
              const tone = hash(cx * 2 + i, cy * 2, 28);
              // dust colours, not grey: a stone lying in this sand picks up the sand
              const body = tone > 0.78 ? 'rgba(178,162,132,.55)'
                : tone > 0.40 ? 'rgba(130,113,88,.62)'
                  : 'rgba(84,72,54,.72)';
              const buried = tone < 0.20;
              const pts = [];
              for (let k = 0; k < verts; k++) {
                const a2 = rot + (k / verts) * 6.2832;
                const rad = rr * (0.62 + hash(cx + k, cy + i, 24) * 0.66);
                pts.push([bx2 + Math.cos(a2) * rad, by2 + Math.sin(a2) * rad * flat]);
              }
              // contact shadow only under the pieces that actually stand up
              if (rr > 7 && !buried) {
                ctx.fillStyle = 'rgba(52,42,28,.20)';
                ctx.beginPath();
                ctx.ellipse(bx2 + rr * 0.10, by2 + rr * 0.34, rr * 0.95, rr * 0.40, 0, 0, 6.3);
                ctx.fill();
              }
              ctx.beginPath();
              for (let k = 0; k < pts.length; k++) {
                if (k === 0) ctx.moveTo(pts[k][0], pts[k][1]); else ctx.lineTo(pts[k][0], pts[k][1]);
              }
              ctx.closePath();
              ctx.globalAlpha = buried ? 0.45 : 1;
              ctx.fillStyle = body; ctx.fill();
              if (!buried) {
                ctx.strokeStyle = 'rgba(48,40,28,.24)'; ctx.lineWidth = 1.0; ctx.stroke();
                // lit top edge, from the shape's own top point so it never reads as a cap
                let top = pts[0];
                for (const q of pts) if (q[1] < top[1]) top = q;
                ctx.beginPath();
                ctx.moveTo(bx2 - rr * 0.55, by2 - rr * flat * 0.18);
                ctx.quadraticCurveTo(top[0], top[1] - rr * 0.06, bx2 + rr * 0.55, by2 - rr * flat * 0.18);
                ctx.strokeStyle = 'rgba(238,228,204,.18)'; ctx.lineWidth = 1.2; ctx.stroke();
              }
              ctx.globalAlpha = 1;
            }
          }
        } else {
          // dark ground: coarse gravel
          const n = 2 + Math.floor(r2 * 3);
          for (let i = 0; i < n; i++) {
            const a1 = hash(cx + i * 11, cy, 12), a2 = hash(cx, cy * 7 + i, 13);
            const px = sx + (a1 - 0.5) * cell * 0.9, py = sy + (a2 - 0.5) * cell * 0.9;
            const r = 1.2 + hash(i, cx + 3, cy) * 1.9;
            ctx.fillStyle = 'rgba(46,38,26,.30)';
            ctx.beginPath(); ctx.arc(px, py, r, 0, 6.3); ctx.fill();
            ctx.fillStyle = 'rgba(226,216,196,.12)';
            ctx.beginPath(); ctx.arc(px - r * 0.3, py - r * 0.4, r * 0.55, 0, 6.3); ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }

  // the river is composited through a blurred alpha mask: the tile staircase is
  // blurred away as a shape, so the shoreline is a smooth curve everywhere with no
  // polygon tracing to get wrong
  drawWater(ctx) {
    const game = this.game;
    if (!game.waterCount) return;
    const z = this.cam.zoom * this.dpr;
    const cw = this.canvas.width, ch = this.canvas.height;
    const ox = cw / 2 - this.cam.x * z, oy = ch / 2 - this.cam.y * z;
    const hw = HW * z * 1.12, hh = HH * z * 1.12;
    const tiles = [];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let y = 0; y < game.h; y++) {
      for (let x = 0; x < game.w; x++) {
        if (game.terrain[y * game.w + x] !== T.WATER) continue;
        const p = isoToScreen(x + 0.5, y + 0.5);
        const sx = p.x * z + ox, sy = p.y * z + oy;
        if (sx < -100 || sx > cw + 100 || sy < -100 || sy > ch + 100) continue;
        tiles.push(sx, sy);
        if (sx - hw < x0) x0 = sx - hw;
        if (sx + hw > x1) x1 = sx + hw;
        if (sy - hh < y0) y0 = sy - hh;
        if (sy + hh > y1) y1 = sy + hh;
      }
    }
    if (!tiles.length) return;
    const pad = 34;
    x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad));
    x1 = Math.min(cw, Math.ceil(x1 + pad)); y1 = Math.min(ch, Math.ceil(y1 + pad));
    const w = x1 - x0, h = y1 - y0;
    if (w < 8 || h < 8) return;

    const layer = (key) => {
      let c = this[key];
      if (!c) c = this[key] = document.createElement('canvas');
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const g2 = c.getContext('2d');
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.globalCompositeOperation = 'source-over';
      g2.globalAlpha = 1;
      g2.clearRect(0, 0, w, h);
      return g2;
    };

    // 1. the region as a mask, drawn small and scaled back up: the interpolation turns
    // the tile staircase into a continuous shoreline instead of a chain of diamonds
    const SS = 10;
    const sw = Math.max(2, Math.ceil(w / SS)), sh = Math.max(2, Math.ceil(h / SS));
    const small = this._wms || (this._wms = document.createElement('canvas'));
    if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
    const sm = small.getContext('2d');
    sm.setTransform(1, 0, 0, 1, 0, 0);
    sm.clearRect(0, 0, sw, sh);
    sm.fillStyle = '#fff';
    for (let i = 0; i < tiles.length; i += 2) {
      const sx = (tiles[i] - x0) / SS, sy = (tiles[i + 1] - y0) / SS;
      sm.beginPath();
      sm.moveTo(sx, sy - hh / SS); sm.lineTo(sx + hw / SS, sy);
      sm.lineTo(sx, sy + hh / SS); sm.lineTo(sx - hw / SS, sy);
      sm.closePath(); sm.fill();
    }
    const mg = layer('_wm');
    mg.imageSmoothingEnabled = true;
    mg.imageSmoothingQuality = 'high';
    mg.drawImage(small, 0, 0, sw, sh, 0, 0, sw * SS, sh * SS);
    const mask = this._wm;

    // 2. two blurs of it: a tight one for the water edge, a wide one for the wet sand
    // blur radius scales with zoom but is clamped in screen pixels, so the bank stays
    // a bank when you zoom in instead of becoming fog
    const dpr = this.dpr;
    // the radius follows the tile's size on screen: at a far zoom a diamond step is
    // almost a whole tile wide, so a fixed 3px would leave the staircase visible,
    // while at a close zoom it must not turn into fog
    // round the tile staircase: blur wide enough to round the corners, then saturate
    // the alpha ramp by drawing the layer onto itself a few times. The half-alpha
    // contour stays where the real bank is, so the edge gets round without getting foggy.
    const tileScreen = HW * 2 * z;
    // a hard shore: only enough blur to round the diamond corners, then the alpha
    // ramp is saturated by drawing the layer onto itself, which pulls the visible
    // edge down to a few pixels instead of a fog bank
    const roundBlur = Math.min(26, Math.max(2.5, tileScreen * 0.17));
    const sBlur = Math.min(34, Math.max(4, tileScreen * 0.30));
    const bg = layer('_wb');
    bg.filter = `blur(${roundBlur.toFixed(1)}px)`; bg.drawImage(mask, 0, 0);
    bg.filter = 'none';
    for (let i = 0; i < 4; i++) bg.drawImage(this._wb, 0, 0);
    const sg = layer('_ws'); sg.filter = `blur(${sBlur.toFixed(1)}px)`; sg.drawImage(mask, 0, 0);
    sg.filter = 'none';

    // a hard limit a quarter of a tile past the real water edge: the soft edge can
    // never reach far enough to put a unit standing on the bank inside the water
    // it is blurred as well, with a softer radius than the water edge, so the cut it
    // makes is a soft edge and never a diamond staircase of its own


    // 3. damp rim: a dark band just outside the water, so the shore never picks up
    // the pale colour of whatever region happens to sit beside it
    const rim = layer('_wsa');
    rim.fillStyle = 'rgba(96,74,48,.85)'; rim.fillRect(0, 0, w, h);
    rim.globalCompositeOperation = 'destination-in';
    rim.drawImage(this._ws, 0, 0);
    rim.globalCompositeOperation = 'destination-out';
    rim.drawImage(this._wb, 0, 0);
    rim.globalCompositeOperation = 'source-over';

    // 4. water: depth gradient, a broken foam line on the shore, one slow swell.
    // Built pixel by pixel from a distance field instead of a tiled texture, so there
    // is no repeat to see and the middle of a lake reads deeper than its edge.
    const wg = layer('_ww');
    const SS2 = 2;
    const qw = Math.max(2, Math.ceil(w / SS2)), qh = Math.max(2, Math.ceil(h / SS2));
    const wimg = wg.createImageData(qw, qh);
    const wd = wimg.data;
    const mdata = bg.getImageData(0, 0, w, h).data;
    // distance to the nearest shore, flooded in from the mask edge, in device px
    const dist = new Float32Array(qw * qh);
    const big = 999;
    for (let i = 0; i < qw * qh; i++) dist[i] = big;
    for (let y = 0; y < qh; y++) {
      for (let x = 0; x < qw; x++) {
        const mx = Math.min(w - 1, x * SS2), my = Math.min(h - 1, y * SS2);
        if (mdata[(my * w + mx) * 4 + 3] < 90) dist[y * qw + x] = 0;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < qh; y++) {
        for (let x = 0; x < qw; x++) {
          const i = y * qw + x;
          if (dist[i] === 0) continue;
          let d = dist[i];
          if (x > 0 && dist[i - 1] + SS2 < d) d = dist[i - 1] + SS2;
          if (x < qw - 1 && dist[i + 1] + SS2 < d) d = dist[i + 1] + SS2;
          if (y > 0 && dist[i - qw] + SS2 < d) d = dist[i - qw] + SS2;
          if (y < qh - 1 && dist[i + qw] + SS2 < d) d = dist[i + qw] + SS2;
          dist[i] = d;
        }
      }
      for (let y = qh - 1; y >= 0; y--) {
        for (let x = qw - 1; x >= 0; x--) {
          const i = y * qw + x;
          if (dist[i] === 0) continue;
          let d = dist[i];
          if (x > 0 && dist[i - 1] + SS2 < d) d = dist[i - 1] + SS2;
          if (x < qw - 1 && dist[i + 1] + SS2 < d) d = dist[i + 1] + SS2;
          if (y > 0 && dist[i - qw] + SS2 < d) d = dist[i - qw] + SS2;
          if (y < qh - 1 && dist[i + qw] + SS2 < d) d = dist[i + qw] + SS2;
          dist[i] = d;
        }
      }
    }
    let tbl = this._grainTbl;
    if (!tbl) {
      tbl = this._grainTbl = new Float32Array(65536);
      let sd = 20261226 >>> 0;
      for (let i = 0; i < 65536; i++) {
        sd ^= sd << 13; sd >>>= 0; sd ^= sd >>> 17; sd ^= sd << 5; sd >>>= 0;
        tbl[i] = sd / 4294967296;
      }
    }
    const gr = (ix, iy) => tbl[((iy & 255) << 8) | (ix & 255)];
    const tt0 = this._t || 0;
    const DEEP = [15, 44, 57], SHAL = [104, 166, 158], FOAM = [244, 234, 210];
    for (let y = 0; y < qh; y++) {
      for (let x = 0; x < qw; x++) {
        const i = y * qw + x;
        const mx = Math.min(w - 1, x * SS2), my = Math.min(h - 1, y * SS2);
        const a = mdata[(my * w + mx) * 4 + 3];
        const o = i * 4;
        if (a < 8) { wd[o + 3] = 0; continue; }
        const d = dist[i];
        const t = Math.max(0, Math.min(1, d / 150));
        const k = t * t * (3 - 2 * t);
        const wx2 = (x0 + mx - ox) / z, wy2 = (y0 + my - oy) / z;
        // one slow swell crossing the body, plus a little grain
        const swell = Math.sin(wy2 * 0.055 + wx2 * 0.028 + tt0 * 0.35) * 7;
        const gr2 = (gr(Math.floor(wx2 / 5), Math.floor(wy2 / 5)) - 0.5) * 9;
        let r = DEEP[0] + (SHAL[0] - DEEP[0]) * k + swell + gr2;
        let g2c = DEEP[1] + (SHAL[1] - DEEP[1]) * k + swell + gr2;
        let b2c = DEEP[2] + (SHAL[2] - DEEP[2]) * k + swell * 0.7 + gr2;
        // foam: width, strength and continuity all vary along the shore, and the outer
        // edge fades out, so it never becomes an outline drawn round the water
        const fw = 3 + 9 * gr(Math.floor(wx2 / 34), Math.floor(wy2 / 34));
        if (d < fw) {
          // a soft crest a little inside the bank, fading out both ways, so the line
          // never ends on a hard cut
          const fade = Math.max(0, 1 - Math.abs(d - fw * 0.45) / (fw * 0.62));
          const patch = gr(Math.floor(wx2 / 96) + 7, Math.floor(wy2 / 96));
          const spk = gr(Math.floor(wx2 / 3.4), Math.floor(wy2 / 3.4));
          const amt = 0.5 * fade * fade * (patch > 0.52 ? 1 : 0.05) * (spk > 0.44 ? 1 : 0.3);
          r += (FOAM[0] - r) * amt; g2c += (FOAM[1] - g2c) * amt; b2c += (FOAM[2] - b2c) * amt;
        }
        wd[o] = r; wd[o + 1] = g2c; wd[o + 2] = b2c;
        wd[o + 3] = Math.min(255, a * 1.15);
      }
    }
    wg.putImageData(wimg, 0, 0);
    wg.imageSmoothingEnabled = true;
    const ww2 = layer('_wwd');
    ww2.drawImage(this._ww, 0, 0, qw, qh, 0, 0, w, h);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this._wsa, x0, y0);
    ctx.drawImage(this._wwd, x0, y0);
    ctx.restore();
  }

  // ---------------- main draw ----------------
  draw(time, ui) {
    this._t = time;
    const ctx = this.ctx, game = this.game;
    const z = this.cam.zoom * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1a1710';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(z, 0, 0, z,
      this.canvas.width / 2 - this.cam.x * z,
      this.canvas.height / 2 - this.cam.y * z - this.shiftY * this.dpr);

    this.drawTerrain(ctx);

    // warm low sun over the ground: sunlit sand from the upper left, a deeper
    // warm shade toward the lower right, so the flat sand gains depth without
    // costing a single draw call
    {
      const g = ctx.createLinearGradient(0, 0, this.canvas.width * 0.85, this.canvas.height * 1.1);
      g.addColorStop(0, 'rgba(255,226,168,0.12)');
      g.addColorStop(0.45, 'rgba(255,208,142,0.03)');
      g.addColorStop(1, 'rgba(150,96,48,0.05)');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.restore();
    }

    // world-space draw list
    const list = [];
    const vw = this.w / this.cam.zoom, vh = this.h / this.cam.zoom;
    const vx0 = this.cam.x - vw / 2 - 120, vx1 = this.cam.x + vw / 2 + 120;
    const vy0 = this.cam.y - vh / 2 - 160, vy1 = this.cam.y + vh / 2 + 160;
    const vis = (p) => p.x > vx0 && p.x < vx1 && p.y > vy0 && p.y < vy1;

    // nature on tiles
    for (let y = 0; y < game.h; y++) {
      for (let x = 0; x < game.w; x++) {
        const i = game.idx(x, y);
        const t = game.terrain[i];
        if (t !== T.TREE && t !== T.ROCK && t !== T.BUSH) continue;
        const p = isoToScreen(x + 0.5, y + 0.5);
        if (!vis(p)) continue;
        list.push({ d: x + y + 0.5, kind: 'nature', t, x: p.x, y: p.y, v: game.variant[i], i });
      }
    }
    // buildings
    for (const b of game.buildings) {
      const p = isoToScreen(b.gx + b.size / 2, b.gy + b.size / 2);
      if (!vis(p)) continue;
      b.cx = p.x; b.cy = p.y;
      list.push({ d: b.gx + b.gy + b.size * 1.05, kind: 'building', b, x: p.x, y: p.y });
    }
    // units
    for (const u of game.units) {
      const p = isoToScreen(u.x, u.y);
      if (!vis(p)) continue;
      u.sx = p.x; u.sy = p.y;
      list.push({ d: u.x + u.y, kind: 'unit', u, x: p.x, y: p.y });
    }
    // decor
    for (const d of game.decor) {
      const p = isoToScreen(d.x, d.y);
      if (!vis(p)) continue;
      d.sx = p.x; d.sy = p.y;
      list.push({ d: d.x + d.y + 0.2, kind: 'decor', d, x: p.x, y: p.y });
    }
    list.sort((a, b) => a.d - b.d);

    // ground decals before entities
    if (ui && ui.placing) {
      const g = ui.placing;
      const size = BUILDINGS[g.type].size;
      const ok = game.footprintFree(g.type, g.gx, g.gy) && game.canAfford(0, BUILDINGS[g.type].cost);
      const p = isoToScreen(g.gx + size / 2, g.gy + size / 2);
      footprint(ctx, p.x, p.y, size, ok ? '#8fc46a' : '#e06a5a', 0.32);
      if (g.type !== 'wall') {
        drawBuilding(ctx, { type: g.type, size, gx: g.gx, gy: g.gy, cx: p.x, cy: p.y, done: true, hp: 1, maxHp: 1, side: 0 }, time, { icon: true });
      }
      ctx.save(); ctx.globalAlpha = 0.5;
      drawBuilding(ctx, { type: g.type, size, gx: g.gx, gy: g.gy, cx: p.x, cy: p.y, done: true, hp: 1, maxHp: 1, side: 0 }, time, { icon: true });
      ctx.restore();
    }
    // selection footprint for buildings
    if (ui && ui.selected && ui.selected.building) {
      const b = ui.selected.building;
      const p = isoToScreen(b.gx + b.size / 2, b.gy + b.size / 2);
      footprint(ctx, p.x, p.y, b.size, b.side === this.game.mySide ? '#e0b862' : '#e06a5a', 0.22);
    }
    // move-order marker
    if (ui && ui.moveMarker && ui.moveMarker.t > 0) {
      const m = ui.moveMarker;
      const p = isoToScreen(m.gx + 0.5, m.gy + 0.5);
      ctx.save();
      ctx.globalAlpha = clamp(m.t, 0, 1) * 0.9;
      ctx.strokeStyle = '#e0b862'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 14 * (1.4 - m.t * 0.4), 7 * (1.4 - m.t * 0.4), 0, 0, 6.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 10); ctx.lineTo(p.x, p.y + 2); ctx.stroke();
      ctx.restore();
    }

    for (const it of list) {
      if (it.kind === 'nature') {
        const sway = time * 1.1 + it.v * 6;
        const kind = it.t === T.TREE ? 'tree' : it.t === T.ROCK ? 'rock' : 'bush';
        if (!drawNatureSprite(ctx, kind, it.x, it.y, it.v, time)) {
          if (it.t === T.TREE) drawTree(ctx, it.x, it.y, it.v, sway);
          else if (it.t === T.ROCK) drawRock(ctx, it.x, it.y, it.v);
          else drawBush(ctx, it.x, it.y, it.v);
        }
      } else if (it.kind === 'building') {
        if (!it.b.done) drawBuilding(ctx, it.b, time);
        else if (it.b.type === 'keep') drawBuilding(ctx, it.b, time);   // the castle is drawn, not a sprite
        else if (!drawBuildingSprite(ctx, it.b, time)) drawBuilding(ctx, it.b, time);
        else if (it.b.hp < it.b.maxHp) drawHpBar(ctx, it.b, it.x, it.y, it.b.size);
      } else if (it.kind === 'unit') {
        const u = it.u;
        if (u.selected) selectionRing(ctx, it.x, it.y, 9, '#e0b862', time);
        const moving = u.state === 'move' || u.state === 'wander' || u.state === 'job' || u.state === 'build' || u.state === 'buildwork';
        if (u.type === 'peasant') {
          if (!drawVillager(ctx, u, time)) drawUnit(ctx, u, time);
        } else if (u.type === 'archer' && drawArcher(ctx, u, time)) {
          /* 8-direction walk + one-shot attack sheet */
        } else if (u.type === 'spearman' && drawSpearman(ctx, u, time)) {
          /* 8-direction walk + one-shot attack sheet */
        } else if (!moving && drawUnitIdleArt(ctx, u, time)) {
          /* standing pose from the art set */
        } else {
          drawUnit(ctx, u, time);
        }
        if (u.hp < u.maxHp) {
          const w = 16;
          ctx.fillStyle = 'rgba(0,0,0,.55)';
          ctx.fillRect(it.x - w / 2, it.y - 26, w, 3);
          ctx.fillStyle = (game.sides[u.side] || game.sides[0]).col;
          ctx.fillRect(it.x - w / 2, it.y - 26, w * clamp(u.hp / u.maxHp, 0, 1), 3);
        }
      } else if (it.kind === 'decor') {
        drawDecor(ctx, it.d, time);
      }
    }

    // projectiles
    for (const p of game.projectiles) {
      const s = isoToScreen(p.x, p.y);
      const sy = s.y - 12 - (p.z || 0) * 22;
      ctx.save();
      ctx.translate(s.x, sy);
      const ang = Math.atan2((p.ty - p.sy) * HH, (p.tx - p.sx) * HW);
      ctx.rotate(ang);
      // trail first, so a player can see where the shot came from and went
      ctx.strokeStyle = 'rgba(240,228,190,.30)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-6, 0); ctx.stroke();
      ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.strokeStyle = '#f4e8c2'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.fillStyle = '#3a2c18';
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3, -3); ctx.lineTo(3, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e6e6e6';
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(4, -2); ctx.lineTo(4, 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // particles
    for (const p of game.particles) {
      const s = isoToScreen(p.x, p.y);
      const a = clamp(p.life / p.max, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * (p.type === 'dust' ? 0.55 : 0.8);
      ctx.fillStyle = p.type === 'blood' ? '#8a2a1e' : '#cbb894';
      const r = (p.big ? 7 : 3) * (1.4 - a * 0.4);
      ctx.beginPath(); ctx.arc(s.x, s.y - 6 - (p.z || 0) * 12, r, 0, 6.3); ctx.fill();
      ctx.restore();
    }

    // floating text
    ctx.textAlign = 'center';
    for (const f of game.floats) {
      const s = isoToScreen(f.x, f.y);
      const a = clamp(f.life / 1.4, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = 'bold 13px Cairo, sans-serif';
      ctx.fillStyle = f.kind === 'wood' ? '#e0b878' : f.kind === 'stone' ? '#dcdcdc' : f.kind === 'gold' ? '#ffd76a' : '#b9e08a';
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3;
      ctx.strokeText(f.text, s.x, s.y - 24 - f.t * 22);
      ctx.fillText(f.text, s.x, s.y - 24 - f.t * 22);
      ctx.restore();
    }

    // warm sun from one side plus a soft vignette: screen space, so the light
    // stays put while the camera pans
    {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const CW = this.canvas.width, CH = this.canvas.height;
      if (!this._sun || this._sunW !== CW || this._sunH !== CH) {
        const g = ctx.createLinearGradient(CW, 0, CW * 0.2, CH);
        g.addColorStop(0, 'rgba(255,216,148,.15)');
        g.addColorStop(.45, 'rgba(255,196,120,.05)');
        g.addColorStop(1, 'rgba(56,28,8,.12)');
        const v = ctx.createRadialGradient(CW / 2, CH * 0.44, Math.min(CW, CH) * 0.30, CW / 2, CH * 0.44, Math.max(CW, CH) * 0.74);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(10,6,2,.36)');
        this._sun = g; this._vig = v; this._sunW = CW; this._sunH = CH;
      }
      ctx.fillStyle = this._sun; ctx.fillRect(0, 0, CW, CH);
      ctx.fillStyle = this._vig; ctx.fillRect(0, 0, CW, CH);
      ctx.setTransform(z, 0, 0, z,
        this.canvas.width / 2 - this.cam.x * z,
        this.canvas.height / 2 - this.cam.y * z - this.shiftY * this.dpr);
    }

    // smoke from houses
    for (const b of game.buildings) {
      if (!b.done) continue;
      if (b.type !== 'house' && b.type !== 'keep' && b.type !== 'barracks') continue;
      const p = isoToScreen(b.gx + b.size / 2, b.gy + b.size / 2);
      if (!vis(p)) continue;
      const n = 3;
      for (let i = 0; i < n; i++) {
        const ph = (time * 0.35 + i / n + b.id * 0.13) % 1;
        const yy = p.y - 34 - ph * 46;
        const xx = p.x + 8 + Math.sin(ph * 5 + b.id) * 8 + ph * 10;
        ctx.globalAlpha = (1 - ph) * 0.24;
        ctx.fillStyle = '#e6e0d4';
        ctx.beginPath(); ctx.arc(xx, yy, 4 + ph * 9, 0, 6.3); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // vignette / grade
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // vignette: warm and shallow. A cold, heavy vignette was dragging the sand
    // down to mud; the reference is bright to the corners.
    const g2 = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.55, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.92);
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(1, 'rgba(96,54,20,.05)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, this.w, this.h);
    // sunlight: warm at both ends, no cold blue in the shade
    const g3 = ctx.createLinearGradient(0, 0, this.w, this.h);
    g3.addColorStop(0, 'rgba(255,224,164,.14)');
    g3.addColorStop(0.55, 'rgba(255,205,130,.05)');
    g3.addColorStop(1, 'rgba(150,96,44,.03)');
    ctx.fillStyle = g3;
    ctx.fillRect(0, 0, this.w, this.h);
    // final grade: lift the sand to the reference gold (#f0bd7c) without
    // clipping the sandstone walls
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#ffd3a2';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#e2b378';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  // ---------------- minimap ----------------
  // The terrain plate is baked once into an offscreen canvas at one pixel per
  // tile and only refreshed now and then. Drawing 20k tiles straight into the
  // HUD canvas every frame was both slow on a phone and the reason the map read
  // as a washed-out smear: the browser resampled it every frame.
  _minimapPlate() {
    const game = this.game;
    const w = game.w, h = game.h;
    let c = this._mmPlate;
    if (!c) { c = this._mmPlate = document.createElement('canvas'); }
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this._mmAge = 999; }
    if (this._mmAge !== undefined && this._mmAge < 24) { this._mmAge++; return c; }
    this._mmAge = 0;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const d = img.data;
    // the same four region colours the ground itself is painted with, so the map
    // shows the world the player is standing in instead of an invented green
    const BANDS = [[246, 231, 196], [203, 167, 113], [147, 127, 101], [86, 70, 52]];
    const WET = [126, 96, 60];
    const WATER = [44, 92, 110];
    const bf = this.bioField();
    const FALLBACK = {
      [T.GRASS]: [203, 167, 113], [T.DIRT]: [147, 127, 101], [T.SAND]: [246, 231, 196],
      [T.WATER]: WATER, [T.TREE]: [44, 68, 36], [T.ROCK]: [112, 104, 94], [T.BUSH]: [96, 106, 54]
    };
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        let r, gg, b;
        if (bf && !bf.land[i]) {
          r = WATER[0]; gg = WATER[1]; b = WATER[2];
        } else if (bf) {
          const k = Math.max(0, Math.min(3, Math.floor(Math.min(1, Math.max(0, bf.F[i] / 3.6)) * 3)));
          const c0 = BANDS[k];
          const wet = Math.max(0, Math.min(1, (bf.G[i] - 0.45) / 0.4));
          r = c0[0] + (WET[0] - c0[0]) * wet;
          gg = c0[1] + (WET[1] - c0[1]) * wet;
          b = c0[2] + (WET[2] - c0[2]) * wet;
        } else {
          const c0 = FALLBACK[game.terrain[i]] || BANDS[1];
          r = c0[0]; gg = c0[1]; b = c0[2];
        }
        // features read as softer marks in the ground colour, not as bright pixels
        const t = game.terrain[i];
        if (bf && bf.land[i]) {
          if (t === T.TREE) { r = r * 0.34 + 40; gg = gg * 0.34 + 62; b = b * 0.34 + 32; }
          else if (t === T.BUSH) { r = r * 0.60 + 30; gg = gg * 0.60 + 40; b = b * 0.60 + 16; }
          else if (t === T.ROCK) { r = r * 0.55 + 52; gg = gg * 0.55 + 48; b = b * 0.55 + 44; }
        }
        d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  drawMinimap(mctx, size, time) {
    const game = this.game;
    const s = size / game.w;
    mctx.clearRect(0, 0, size, size);
    const plate = this._minimapPlate();
    mctx.imageSmoothingEnabled = false;
    mctx.drawImage(plate, 0, 0, game.w * s, game.h * s);
    mctx.imageSmoothingEnabled = true;

    // buildings: keeps get a filled, outlined marker with a pennant so the five
    // kingdoms are unmistakable at 100px; everything else is a small tick
    for (const b of game.buildings) {
      const side = game.sides[b.side] || game.sides[0];
      const col = side.col;
      if (b.type === 'keep') {
        const cx = (b.gx + b.size / 2) * s, cy = (b.gy + b.size / 2) * s;
        const mine = b.side === this.game.mySide;
        const r2 = Math.max(4.2, b.size * s * 0.58);
        mctx.beginPath();
        mctx.arc(cx, cy, r2 + 1.8, 0, Math.PI * 2);
        mctx.fillStyle = 'rgba(24,15,8,.92)';
        mctx.fill();
        mctx.beginPath();
        mctx.arc(cx, cy, r2, 0, Math.PI * 2);
        mctx.fillStyle = col;
        mctx.fill();
        mctx.lineWidth = mine ? 1.8 : 1.2;
        mctx.strokeStyle = mine ? 'rgba(255,214,92,1)' : 'rgba(255,250,238,.92)';
        mctx.stroke();
        // the player's own seat gets a pennant so it never gets lost
        if (mine) {
          mctx.fillStyle = 'rgba(255,250,238,.95)';
          mctx.fillRect(cx - 0.7, cy - r2 - 5, 1.4, 5.4);
          mctx.fillStyle = 'rgba(255,214,92,1)';
          mctx.fillRect(cx + 0.7, cy - r2 - 5, 4.2, 3);
        }
      } else {
        mctx.fillStyle = col;
        mctx.fillRect(b.gx * s, b.gy * s, Math.max(1.5, b.size * s - 0.5), Math.max(1.5, b.size * s - 0.5));
      }
    }
    // the player's own men
    mctx.fillStyle = 'rgba(255,255,244,.9)';
    for (const u of game.units) {
      if (u.side !== this.game.mySide || u.dead) continue;
      mctx.fillRect(u.x * s - 0.8, u.y * s - 0.8, 1.6, 1.6);
    }
    // viewport
    const z = this.cam.zoom;
    const vw = this.w / z, vh = this.h / z;
    const tl = screenToIso(this.cam.x - vw / 2, this.cam.y - vh / 2);
    const br = screenToIso(this.cam.x + vw / 2, this.cam.y + vh / 2);
    const rx = tl.x * s, ry = tl.y * s, rw = (br.x - tl.x) * s, rh = (br.y - tl.y) * s;
    mctx.beginPath();
    mctx.rect(rx, ry, rw, rh);
    mctx.strokeStyle = 'rgba(24,15,8,.55)';
    mctx.lineWidth = 3;
    mctx.stroke();
    mctx.strokeStyle = 'rgba(255,246,214,.98)';
    mctx.lineWidth = 1.5;
    mctx.stroke();
  }
}
