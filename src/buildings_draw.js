// ---------------------------------------------------------------
// صلاح الدين - building art (isometric, hand-painted look)
// ---------------------------------------------------------------
import { TILE_W, TILE_H, Assets, clamp } from './util.js';
import { diamond, poly, drawFlames } from './sprites.js';
import { Art, drawSpriteAt } from './artsprites.js';

const HW = TILE_W / 2, HH = TILE_H / 2;
const lerp = (a, b, t) => a + (b - a) * t;

const HEIGHTS = { keep: 62, house: 20, farm: 12, woodcutter: 18, quarry: 14, market: 20, barracks: 28, tower: 46, wall: 24, gate: 28, mill: 30, storage: 18, ironmine: 14, pitchworks: 12, blacksmith: 20 };

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r + amt), 0, 255); g = clamp(Math.round(g + amt), 0, 255); b = clamp(Math.round(b + amt), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function shadow(ctx, cx, cy, wT, dT) {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  ctx.save();
  const g = ctx.createRadialGradient(cx + 6, cy + 6, 2, cx + 6, cy + 6, w * 0.62);
  g.addColorStop(0, 'rgba(12,8,4,.38)');
  g.addColorStop(0.65, 'rgba(12,8,4,.18)');
  g.addColorStop(1, 'rgba(12,8,4,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx + 6, cy + 6, w * 0.6, h * 0.72, 0, 0, 6.3);
  ctx.fill();
  ctx.restore();
}

// masonry / tile pattern on an arbitrary quad face
function faceBricks(ctx, aT, bT, aB, bB, rows, base, light, mortar, tileW) {
  poly(ctx, [aT, bT, bB, aB], base);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(aT[0], aT[1]); ctx.lineTo(bT[0], bT[1]); ctx.lineTo(bB[0], bB[1]); ctx.lineTo(aB[0], aB[1]);
  ctx.closePath(); ctx.clip();
  const n = Math.max(2, rows);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x0 = lerp(aT[0], aB[0], t), y0 = lerp(aT[1], aB[1], t);
    const x1 = lerp(bT[0], bB[0], t), y1 = lerp(bT[1], bB[1], t);
    ctx.strokeStyle = mortar; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    // vertical joints, staggered
    const cols = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / (tileW || 16)));
    const off = (i % 2) * 0.5;
    for (let c = 0; c <= cols; c++) {
      const u = (c + off) / cols;
      if (u <= 0 || u >= 1) continue;
      const jx = lerp(x0, x1, u), jy = lerp(y0, y1, u);
      const jt = (i - 1) / n;
      const jx2 = lerp(lerp(aT[0], bT[0], u), lerp(aB[0], bB[0], u), jt);
      const jy2 = lerp(lerp(aT[1], bT[1], u), lerp(aB[1], bB[1], u), jt);
      ctx.beginPath(); ctx.moveTo(jx, jy); ctx.lineTo(jx2, jy2); ctx.stroke();
    }
    // highlight on the row's top edge
    ctx.strokeStyle = light; ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.moveTo(x0, y0 - 1); ctx.lineTo(x1, y1 - 1); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// solid isometric box. cx,cy = centre of the base diamond.
export function isoBox(ctx, cx, cy, wT, dT, height, opt = {}) {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  const cyT = cy, cyB = cy;
  const L = [cx - w / 2, cy], B = [cx, cy + h / 2], R = [cx + w / 2, cy];
  const Lt = [L[0], L[1] - height], Bt = [B[0], B[1] - height], Rt = [R[0], R[1] - height];
  const baseL = opt.left || '#9a8f7c';
  const baseR = opt.right || '#b9ad96';
  // left face (darker)
  faceBricks(ctx, Lt, Bt, L, B, opt.rows || Math.max(2, Math.round(height / 9)), baseL, '#fff2d0', 'rgba(46,36,24,.30)', opt.tileW || 15);
  // right face (lit)
  faceBricks(ctx, Bt, Rt, B, R, opt.rows || Math.max(2, Math.round(height / 9)), baseR, '#fff8e0', 'rgba(46,36,24,.22)', opt.tileW || 15);
  // ambient occlusion at the bottom of the walls
  ctx.save();
  const gOccl = ctx.createLinearGradient(0, cy - height * 0.45, 0, cy + h / 2);
  gOccl.addColorStop(0, 'rgba(30,20,10,0)');
  gOccl.addColorStop(1, 'rgba(30,20,10,.34)');
  poly(ctx, [L, B, Bt, Lt], gOccl);
  poly(ctx, [B, R, Rt, Bt], gOccl);
  ctx.restore();
  // top face
  ctx.save();
  diamond(ctx, cx, cy - height, wT, dT);
  ctx.fillStyle = opt.top || shade(baseR, 16);
  ctx.fill();
  if (Assets.pat.stone && opt.topTex !== false) {
    ctx.globalAlpha = 0.28; ctx.fillStyle = Assets.pat.stone; ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  diamond(ctx, cx, cy - height, wT, dT);
  ctx.strokeStyle = 'rgba(40,30,18,.45)'; ctx.lineWidth = 1; ctx.stroke();
  // top rim light on the two back edges
  ctx.save();
  ctx.strokeStyle = 'rgba(255,244,214,.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - height); ctx.lineTo(cx, cy - height - h / 2); ctx.lineTo(cx + w / 2, cy - height);
  ctx.stroke();
  ctx.restore();
  return { top: cy - height - h / 2, bot: cy + h / 2, left: cx - w / 2, right: cx + w / 2, h, height };
}

// hip roof with a short ridge: reads like a real building, not a tent
export function roof(ctx, cx, cy, wT, dT, baseY, rise, opt = {}) {
  const ov = opt.overhang || 1.08;
  const w = (wT + dT) * HW * ov, h = (wT + dT) * HH * ov;
  const L = [cx - w / 2, cy - baseY], B = [cx, cy + h / 2 - baseY], R = [cx + w / 2, cy - baseY];
  const Tp = [cx, cy - h / 2 - baseY];
  const f1 = opt.ridgeA || 0.3, f2 = opt.ridgeB || 0.7;
  const P1 = [lerp(L[0], R[0], f1), lerp(L[1], R[1], f1) - rise];
  const P2 = [lerp(L[0], R[0], f2), lerp(L[1], R[1], f2) - rise];
  const cL = opt.c1 || '#a75f34', cR = opt.c2 || '#c07a44', cF = opt.c3 || '#b76a3c';
  // left slope
  poly(ctx, [L, B, P1], cL);
  // right slope
  poly(ctx, [B, R, P2], cR);
  // front slope between the two ridge points
  poly(ctx, [B, P2, P1], cF);
  // back slopes (partly visible at the top corners)
  poly(ctx, [L, P1, Tp], shade(cL, -12));
  poly(ctx, [Tp, P2, R], shade(cR, -8));
  // tile rows on the front slope
  const rows = opt.rows || 4;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(P2[0], P2[1]); ctx.lineTo(P1[0], P1[1]); ctx.closePath(); ctx.clip();
  for (let i = 1; i < rows; i++) {
    const t = i / rows;
    ctx.strokeStyle = 'rgba(58,28,12,.20)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lerp(B[0], P1[0], t), lerp(B[1], P1[1], t));
    ctx.lineTo(lerp(B[0], P2[0], t), lerp(B[1], P2[1], t));
    ctx.stroke();
  }
  ctx.restore();
  // ridge cap
  ctx.strokeStyle = 'rgba(255,232,186,.45)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(P1[0], P1[1]); ctx.lineTo(P2[0], P2[1]); ctx.stroke();
  // eave shadow under the roof edge
  ctx.save();
  ctx.globalAlpha = 0.30;
  poly(ctx, [[L[0], L[1]], [B[0], B[1] + 3], [R[0], R[1]], [R[0], R[1] - 3], [B[0], B[1] - 2], [L[0], L[1] - 3]], '#2a1808');
  ctx.restore();
  return P1;
}

function flag(ctx, x, y, t, col = '#c8442f') {
  const w = Math.sin(t * 3) * 2.2;
  ctx.strokeStyle = '#4a3a24'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 24); ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y - 24);
  ctx.quadraticCurveTo(x + 9 + w, y - 22, x + 16 + w, y - 18.5);
  ctx.quadraticCurveTo(x + 9 + w, y - 16, x, y - 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.3)';
  ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.quadraticCurveTo(x + 7 + w, y - 22.5, x + 11 + w, y - 20); ctx.lineTo(x, y - 19); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0b862';
  ctx.beginPath(); ctx.arc(x, y - 25.5, 1.6, 0, 6.3); ctx.fill();
}

function crenels(ctx, cx, cy, wT, dT, y, col = '#d3c7ae', dark = '#a89c84') {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  const n = Math.max(3, Math.round((wT + dT) * 1.5));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    let px, py, edge;
    if (k <= 0.5) { const q = k / 0.5; px = lerp(cx - w / 2, cx, q); py = lerp(cy - y, cy + h / 2 - y, q); edge = 0; }
    else { const q = (k - 0.5) / 0.5; px = lerp(cx, cx + w / 2, q); py = lerp(cy + h / 2 - y, cy - y, q); edge = 1; }
    ctx.fillStyle = edge ? col : dark;
    ctx.fillRect(px - 3.2, py - 7, 6.4, 7.5);
    ctx.fillStyle = 'rgba(255,246,220,.28)';
    ctx.fillRect(px - 3.2, py - 7, 6.4, 1.6);
  }
}

// a prism from any four base points (screen space): the top face plus the
// faces that look at the camera. Castle walls are not axis-aligned boxes.
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// a vertical wall face between two ground points, filled with ashlar courses
function stoneFace(ctx, a, b, h, o = {}) {
  const x0 = Math.min(a[0], b[0]) - 1, x1 = Math.max(a[0], b[0]) + 1;
  const yT = Math.min(a[1], b[1]) - h - 1, yB = Math.max(a[1], b[1]) + 1;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a[0], a[1] + 1); ctx.lineTo(a[0], a[1] - h);
  ctx.lineTo(b[0], b[1] - h); ctx.lineTo(b[0], b[1] + 1);
  ctx.closePath(); ctx.clip();
  const g = ctx.createLinearGradient(0, yT, 0, yB);
  g.addColorStop(0, o.hi || '#d3bf9b');
  g.addColorStop(0.5, o.mid || '#b8a37e');
  g.addColorStop(1, o.lo || '#8f7a58');
  ctx.fillStyle = g; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
  const rowH = o.rowH || 7, bw = o.blockW || 16, seed = o.seed || 1;
  for (let r = 0, y = yB + rowH; y > yT - rowH; r++, y -= rowH) {
    const off = (r % 2) * bw * 0.5;
    for (let x = x0 - bw + off; x < x1 + bw; x += bw) {
      const k = hash2(Math.round(x / bw) + seed * 7.3, r * 1.7 + seed);
      if (k > 0.74) { ctx.fillStyle = 'rgba(124,104,76,.16)'; ctx.fillRect(x, y - rowH, bw, rowH); }
      else if (k < 0.15) { ctx.fillStyle = 'rgba(255,248,226,.14)'; ctx.fillRect(x, y - rowH, bw, rowH); }
    }
    ctx.strokeStyle = 'rgba(104,88,64,.24)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    for (let x = x0 - bw + off; x < x1 + bw; x += bw) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - rowH); ctx.stroke();
    }
  }
  const gb = ctx.createLinearGradient(0, yB - h * 0.34, 0, yB);
  gb.addColorStop(0, 'rgba(58,44,28,0)');
  gb.addColorStop(1, 'rgba(58,44,28,.26)');
  ctx.fillStyle = gb; ctx.fillRect(x0, yB - h, x1 - x0, h);
  ctx.fillStyle = 'rgba(150,112,64,.10)';
  ctx.fillRect(x0, yT, x1 - x0, yB - yT);
  ctx.restore();
}

// a walkway top: flagstones in screen space
function stoneTop(ctx, pts, o = {}) {
  poly(ctx, pts, o.top || '#c2ad87');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.clip();
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cw = 9, ch = 6, seed = o.seed || 0;
  for (let y = y0; y < y1; y += ch) {
    for (let x = x0; x < x1; x += cw) {
      const k = hash2(Math.round(x / cw), Math.round(y / ch) + seed);
      if (k > 0.6) { ctx.fillStyle = 'rgba(120,102,76,' + (0.05 + k * 0.13).toFixed(3) + ')'; ctx.fillRect(x, y, cw, ch); }
      else if (k < 0.2) { ctx.fillStyle = 'rgba(255,250,232,.12)'; ctx.fillRect(x, y, cw, ch); }
    }
  }
  ctx.strokeStyle = 'rgba(104,88,64,.16)'; ctx.lineWidth = 1;
  for (let y = y0; y < y1; y += ch) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(150,112,64,.08)';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}

function prism(ctx, quad, h, top, side, dy = 0, o = {}) {
  const b = quad.map((q) => [q[0], q[1] + dy]);
  const t = quad.map((q) => [q[0], q[1] - h + dy]);
  const cym = (b[0][1] + b[1][1] + b[2][1] + b[3][1]) / 4;
  for (let i = 0; i < 4; i++) {
    const a = b[i], c = b[(i + 1) % 4];
    if ((a[1] + c[1]) / 2 <= cym) continue;      // back-facing edge, hidden
    if (o.stone) stoneFace(ctx, a, c, h, { ...o, seed: (o.seed || 1) + i * 3 });
    else poly(ctx, [a, c, [c[0], c[1] - h], [a[0], a[1] - h]], side);
    ctx.strokeStyle = 'rgba(38,28,16,.20)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], a[1] - h); ctx.stroke();
  }
  if (o.stone) stoneTop(ctx, t, o);
  else poly(ctx, t, top);
  ctx.strokeStyle = 'rgba(255,244,214,.30)'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(t[0][0], t[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(t[i][0], t[i][1]);
  ctx.closePath(); ctx.stroke();
}

export function drawBuilding(ctx, b, time, opt = {}) {
  const s = b.size;
  const cx = b.cx, cy = b.cy;
  const t = b.type;
  const H = HEIGHTS[t] || 20;
  const done = b.done !== false;
  const flash = b.hitFlash || 0;

  if (!opt.icon) shadow(ctx, cx, cy, s, s);

  if (!done) {
    drawConstruction(ctx, b, time, cx, cy);
    if (!opt.icon) drawHpBar(ctx, b, cx, cy, s);
    return;
  }

  switch (t) {
    case 'keep': {
      // a Crusader castle built from the painted set: curtain wall pieces round
      // the yard, a gatehouse on the near-right wall and the keep in the middle
      const S = s, mid = S >> 1;
      const P = (lx, ly) => [cx + (lx - ly) * HW, cy + (lx + ly - S) * HH];
      const piece = (name, lx, ly, tiles, mirror, grow = 1) => {
        const a = Art.sprites && Art.sprites[name];
        if (!a) return false;
        const p = P(lx, ly);
        const w = tiles * TILE_W * grow;
        const sc = w / a.w, dw = a.w * sc, dh = a.h * sc;
        if (!mirror) { ctx.drawImage(a.img, p[0] - dw / 2, p[1] - dh, dw, dh); return true; }
        ctx.save();
        ctx.translate(p[0], p[1]); ctx.scale(-1, 1);
        ctx.drawImage(a.img, -dw / 2, -dh, dw, dh);
        ctx.restore();
        return true;
      };

      // courtyard floor: packed earth, darker than the sand outside the walls
      diamond(ctx, cx, cy, S * 0.98, S * 0.98);
      ctx.fillStyle = '#b3936a'; ctx.fill();
      ctx.save();
      diamond(ctx, cx, cy, S * 0.98, S * 0.98); ctx.clip();
      for (let i = 0; i < 30; i++) {
        const a = i * 2.399, r = 0.12 + (i % 7) * 0.09;
        const px = cx + Math.cos(a) * r * S * HW * 0.55;
        const py = cy + Math.sin(a) * r * S * HH * 0.9;
        ctx.fillStyle = i % 3 ? 'rgba(150,120,78,.30)' : 'rgba(92,70,42,.26)';
        ctx.beginPath(); ctx.ellipse(px, py, 10 + (i % 5) * 4, 4 + (i % 3) * 2, a, 0, 6.3); ctx.fill();
      }
      const sh = ctx.createLinearGradient(cx, cy - S * HH, cx, cy + S * HH);
      sh.addColorStop(0, 'rgba(48,34,20,.26)');
      sh.addColorStop(0.6, 'rgba(48,34,20,.03)');
      sh.addColorStop(1, 'rgba(48,34,20,.14)');
      ctx.fillStyle = sh;
      diamond(ctx, cx, cy, S * 0.98, S * 0.98); ctx.fill();
      ctx.restore();

      // far walls first: the NE run (as drawn) and the NW run (mirrored)
      for (let i = 0; i + 2 <= S; i += 2) piece('w1-wall-intact', i + 2, 0, 2, false);
      for (let j = 0; j + 2 <= S; j += 2) piece('w1-wall-intact', 0, j + 2, 2, true);

      // the keep standing in the middle of the yard
      const kx = mid + 1.5, ky = mid + 1.5;
      piece('10-keep', kx, ky, 3, false, 1.06);

      // stone corner towers, so the two wall runs meet in a real piece of stone
      const cornerTower = (tx, ty) => {
        const c = 0.55, th = 58;             // half width and height of the bastion
        const x0 = tx - c, x1 = tx + c, y0 = ty - c, y1 = ty + c;
        prism(ctx, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], th, null, null, 0,
          { stone: true, seed: 101 + tx * 3 + ty, rowH: 4, blockW: 9, hi: '#bda27a', mid: '#9e855c', lo: '#7c6746', top: '#a98f68' });
        // a merlon at each end of both visible faces
        const m = 0.32;
        for (const f of [0, 1]) {
          const bx = x0 + f * (2 * c - m);
          prism(ctx, [P(bx, y1 - m), P(bx + m, y1 - m), P(bx + m, y1), P(bx, y1)], 8, null, null, -th,
            { stone: true, seed: 131 + f + tx, rowH: 4, blockW: 8, hi: '#bda27a', mid: '#9e855c', lo: '#7c6746', top: '#a98f68' });
          const by = y0 + f * (2 * c - m);
          prism(ctx, [P(x1 - m, by), P(x1, by), P(x1, by + m), P(x1 - m, by + m)], 8, null, null, -th,
            { stone: true, seed: 151 + f + ty, rowH: 4, blockW: 8, hi: '#bda27a', mid: '#9e855c', lo: '#7c6746', top: '#a98f68' });
        }
      };
      // cornerTower(0, 0); cornerTower(S, 0);

      // life in the courtyard: crates, a cart, a fire, sacks and two porters
      {
        const prop = (lx, ly) => P(lx, ly);
        const crate = (lx, ly, w) => {
          const q = prop(lx, ly);
          prism(ctx, [[q[0] - w, q[1]], [q[0], q[1] + w * 0.5], [q[0] + w, q[1]], [q[0], q[1] - w * 0.5]], w * 0.9,
            '#c9a978', '#a8875a');
          ctx.strokeStyle = 'rgba(86,62,36,.55)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(q[0] - w, q[1]); ctx.lineTo(q[0] + w, q[1]); ctx.stroke();
        };
        // a stack of crates by the gate
        crate(mid + 1.4, S - 1.7, 7); crate(mid + 1.9, S - 2.2, 6); crate(mid + 1.0, S - 2.3, 5);
        // sacks and jars along the near-left wall
        for (let i = 0; i < 4; i++) {
          const q = prop(mid - 1.6 + i * 0.55, S - 1.5);
          ctx.fillStyle = i % 2 ? '#b79a6c' : '#a88a5c';
          ctx.beginPath(); ctx.ellipse(q[0], q[1] - 4, 5, 6, 0, 0, 6.3); ctx.fill();
          ctx.strokeStyle = 'rgba(70,50,28,.4)'; ctx.lineWidth = 1; ctx.stroke();
        }
        // a hand cart
        {
          const q = prop(mid + 2.6, S - 3.2);
          ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(q[0] - 12, q[1] - 3); ctx.lineTo(q[0] + 12, q[1] - 9); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(q[0] - 12, q[1] - 3); ctx.lineTo(q[0] + 12, q[1] - 9);
          ctx.stroke();
          ctx.fillStyle = '#8a663c';
          ctx.beginPath(); ctx.ellipse(q[0] - 7, q[1] + 1, 4.5, 4.5, 0, 0, 6.3); ctx.fill();
          ctx.beginPath(); ctx.ellipse(q[0] + 7, q[1] - 4, 4.5, 4.5, 0, 0, 6.3); ctx.fill();
          ctx.fillStyle = '#c2a172';
          ctx.fillRect(q[0] - 11, q[1] - 10, 22, 6);
        }
        // a fire in the middle of the yard with its smoke
        {
          const q = prop(mid - 0.2, S - 2.6);
          ctx.fillStyle = 'rgba(40,26,14,.35)';
          ctx.beginPath(); ctx.ellipse(q[0], q[1], 12, 5, 0, 0, 6.3); ctx.fill();
          for (let i = 0; i < 5; i++) {
            const a = i * 1.26;
            ctx.fillStyle = '#6b4a2a';
            ctx.beginPath();
            ctx.ellipse(q[0] + Math.cos(a) * 7, q[1] + Math.sin(a) * 3, 5, 2.4, a, 0, 6.3);
            ctx.fill();
          }
          drawFlames(ctx, q[0], q[1] - 2, time, { scale: 0.55, spread: 7, tongues: 3 });
        }
        // two porters standing in the yard
        for (const [lx, ly, nm] of [[mid + 2.0, S - 1.3, '08-porter'], [mid - 2.0, S - 2.0, '08-porter']]) {
          const q = prop(lx, ly);
          const a = Art.sprites && Art.sprites[nm];
          if (a) {
            const w = TILE_W * 0.86, sc = w / a.w;
            ctx.drawImage(a.img, q[0] - w / 2, q[1] - a.h * sc, w, a.h * sc);
          }
        }
      }

      // near walls: the SW run, then the SE run with its gatehouse over the middle
      for (let i = 0; i + 2 <= S; i += 2) piece('w1-wall-intact', i + 2, S, 2, false);
      for (let j = 0; j + 2 <= S; j += 2) piece('w1-wall-intact', S, j + 2, 2, true);
      piece('01-castle-gate', S, mid + 2, 4, true, 0.88);
      // cornerTower(0, S); cornerTower(S, S);

      // braziers flanking the gate
      for (const [bx, by] of [[S - 2.2, mid - 0.4], [S - 2.2, mid + 2.6]]) {
        const px = cx + (bx - by) * HW, py = cy + (bx + by - S) * HH;
        const f = 0.6 + Math.sin(time * 7 + bx * 3) * 0.25;
        const g = ctx.createRadialGradient(px, py - 6, 0, px, py - 6, 15);
        g.addColorStop(0, 'rgba(255,180,70,' + (0.5 * f) + ')');
        g.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py - 6, 15, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#ffca5e';
        ctx.beginPath(); ctx.ellipse(px, py - 6, 2.2, 3.4 * f + 1.4, 0, 0, 6.3); ctx.fill();
      }
      break;
    }
    case 'house': {
      isoBox(ctx, cx, cy, s * 0.9, s * 0.9, H, { left: '#c3b394', right: '#dccbaa', top: '#e2d2b2', rows: 3, tileW: 14 });
      roof(ctx, cx, cy, s * 0.9, s * 0.9, H, 15, { c1: '#8f5230', c2: '#ad6a3e', rows: 4 });
      // chimney
      ctx.fillStyle = '#a89c84';
      ctx.fillRect(cx + 7, cy - H - 24, 6, 14);
      ctx.fillStyle = '#8a7f6a';
      ctx.fillRect(cx + 7, cy - H - 26, 6, 3);
      // door + windows
      ctx.fillStyle = '#3b2a18';
      ctx.fillRect(cx - 4, cy - 5, 9, 12);
      ctx.strokeStyle = 'rgba(255,240,210,.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(cx - 4, cy - 5, 9, 12);
      ctx.fillStyle = '#2e2318';
      ctx.fillRect(cx - 14, cy - H + 4, 5, 6);
      ctx.fillRect(cx + 4, cy - H + 3, 5, 6);
      ctx.fillStyle = 'rgba(255,214,130,.35)';
      ctx.fillRect(cx - 14, cy - H + 4, 5, 2);
      break;
    }
    case 'farm': {
      const w = s * HW * 0.98;
      ctx.save();
      diamond(ctx, cx, cy, s * 0.96, s * 0.96);
      ctx.fillStyle = '#7d5f34'; ctx.fill();
      ctx.clip();
      for (let i = -4; i <= 4; i++) {
        ctx.strokeStyle = i % 2 ? 'rgba(96,70,34,.85)' : 'rgba(140,108,56,.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - w, cy + i * 4.6);
        ctx.lineTo(cx + w, cy + i * 4.6);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(214,186,86,.95)';
      for (let i = 0; i < 40; i++) {
        const px = cx + Math.sin(i * 12.9) * w * 0.85;
        const py = cy + Math.cos(i * 7.3) * 13;
        ctx.fillRect(px, py - 4, 1.8, 4);
      }
      ctx.restore();
      // barn
      isoBox(ctx, cx - 12, cy - 10, s * 0.34, s * 0.34, 15, { left: '#b08a5a', right: '#caa274', top: '#d6ae7c', rows: 2, tileW: 12 });
      roof(ctx, cx - 12, cy - 10, s * 0.34, s * 0.34, 15, 8, { c1: '#8e6f2e', c2: '#a8863c', rows: 3 });
      // scarecrow
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx + 15, cy + 5); ctx.lineTo(cx + 15, cy - 15);
      ctx.moveTo(cx + 10, cy - 10); ctx.lineTo(cx + 20, cy - 10); ctx.stroke();
      ctx.fillStyle = '#d8c48a';
      ctx.beginPath(); ctx.arc(cx + 15, cy - 18, 2.8, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#a8845a';
      ctx.beginPath(); ctx.moveTo(cx + 10, cy - 8); ctx.lineTo(cx + 20, cy - 8); ctx.lineTo(cx + 18, cy - 2); ctx.lineTo(cx + 12, cy - 2); ctx.closePath(); ctx.fill();
      break;
    }
    case 'woodcutter': {
      isoBox(ctx, cx, cy, s * 0.68, s * 0.68, H, { left: '#9c7a4e', right: '#b8946a', top: '#c8a478', rows: 3, tileW: 13 });
      roof(ctx, cx, cy, s * 0.68, s * 0.68, H, 10, { c1: '#6f5330', c2: '#8a6a3c', rows: 3 });
      // log pile
      for (let i = 0; i < 3; i++) {
        const lx = cx + 13, ly = cy + 2 - i * 4.2;
        ctx.fillStyle = '#7a5a34';
        ctx.fillRect(lx, ly - 4, 15, 4.2);
        ctx.fillStyle = '#c9a978';
        ctx.beginPath(); ctx.ellipse(lx + 15, ly - 1.9, 1.9, 2.1, 0, 0, 6.3); ctx.fill();
      }
      // stump
      ctx.fillStyle = '#6b4a28';
      ctx.beginPath(); ctx.ellipse(cx - 17, cy + 5, 4.2, 2.6, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#a8794a';
      ctx.beginPath(); ctx.ellipse(cx - 17, cy + 4, 3.4, 1.9, 0, 0, 6.3); ctx.fill();
      break;
    }
    case 'quarry': {
      isoBox(ctx, cx, cy, s * 0.7, s * 0.7, 9, { left: '#8e8a80', right: '#a8a49a', top: '#b6b2a6', rows: 2, tileW: 14 });
      for (let i = 0; i < 4; i++) {
        const px = cx - 13 + (i % 2) * 14, py = cy - 6 - Math.floor(i / 2) * 9;
        ctx.fillStyle = i % 2 ? '#cdc9bc' : '#b4b0a4';
        ctx.fillRect(px, py, 12, 8);
        ctx.strokeStyle = 'rgba(60,54,44,.35)'; ctx.lineWidth = 1; ctx.strokeRect(px, py, 12, 8);
        ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(px, py, 12, 2);
      }
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + 15, cy + 2); ctx.lineTo(cx + 15, cy - 28); ctx.lineTo(cx + 27, cy - 21); ctx.stroke();
      ctx.strokeStyle = '#b8ac90'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx + 27, cy - 21); ctx.lineTo(cx + 27, cy - 8); ctx.stroke();
      ctx.fillStyle = '#9a958a'; ctx.fillRect(cx + 24, cy - 8, 6, 5);
      break;
    }
    case 'market': {
      isoBox(ctx, cx, cy, s * 0.76, s * 0.76, 9, { left: '#b3a184', right: '#cbb99a', top: '#d6c4a4', rows: 2, tileW: 13 });
      for (let i = 0; i < 2; i++) {
        const ax = cx - 13 + i * 22, ay = cy - 12 - i * 3;
        ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(ax - 9, ay + 10); ctx.lineTo(ax - 9, ay - 13);
        ctx.moveTo(ax + 9, ay + 10); ctx.lineTo(ax + 9, ay - 13); ctx.stroke();
        ctx.fillStyle = i ? '#b8462f' : '#2f6b4f';
        ctx.beginPath();
        ctx.moveTo(ax - 12, ay - 12); ctx.lineTo(ax + 12, ay - 12);
        ctx.lineTo(ax + 9, ay - 19); ctx.lineTo(ax - 9, ay - 19); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,250,230,.8)';
        ctx.fillRect(ax - 12, ay - 15.5, 24, 2);
        // wares
        ctx.fillStyle = '#d9a53a';
        ctx.beginPath(); ctx.arc(ax - 4, ay + 6, 3, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#9c4a3a';
        ctx.beginPath(); ctx.arc(ax + 4, ay + 6, 3, 0, 6.3); ctx.fill();
      }
      break;
    }
    case 'mill': {
      // squat tower, a steep thatch cone and four sails turning in the wind
      isoBox(ctx, cx, cy, s * 0.58, s * 0.58, H, { left: '#9c8560', right: '#bda57e', top: '#c9b189', rows: 7, tileW: 12 });
      const gw = (s * 0.58 * 2) * HW * 1.16, gh = (s * 0.58 * 2) * HH * 1.16;
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - gw / 2, cy - H * 0.62); ctx.lineTo(cx, cy - H * 0.62 + gh / 2);
      ctx.lineTo(cx + gw / 2, cy - H * 0.62); ctx.stroke();
      const apexY = cy - H - 22;
      poly(ctx, [[cx - gw / 2 * 0.92, cy - H], [cx, cy - H + gh / 2 * 0.92], [cx, apexY]], '#a8863c');
      poly(ctx, [[cx, cy - H + gh / 2 * 0.92], [cx + gw / 2 * 0.92, cy - H], [cx, apexY]], '#8a6c2c');
      poly(ctx, [[cx - gw / 2 * 0.92, cy - H], [cx, cy - H - gh / 2 * 0.92], [cx, apexY]], '#b8944a');
      poly(ctx, [[cx, cy - H - gh / 2 * 0.92], [cx + gw / 2 * 0.92, cy - H], [cx, apexY]], '#9c7a36');
      ctx.strokeStyle = 'rgba(58,38,16,.32)'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const t2 = i / 4;
        ctx.beginPath();
        ctx.moveTo(cx - gw / 2 * 0.92 * (1 - t2), cy - H - (apexY - (cy - H)) * t2);
        ctx.lineTo(cx + gw / 2 * 0.92 * (1 - t2), cy - H - (apexY - (cy - H)) * t2);
        ctx.stroke();
      }
      const hx = cx, hy = cy - H - 4;
      const a0 = time * 0.9;
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(a0 + k * Math.PI / 2);
        ctx.fillStyle = '#6b4a28';
        ctx.fillRect(0, -2, 36, 4);
        ctx.fillStyle = 'rgba(236,224,198,.92)';
        ctx.fillRect(7, -10, 26, 7.5);
        ctx.strokeStyle = 'rgba(90,70,40,.65)'; ctx.lineWidth = 0.9;
        ctx.strokeRect(7, -10, 26, 7.5);
        for (let i = 1; i < 5; i++) {
          ctx.beginPath(); ctx.moveTo(7 + i * 5.2, -10); ctx.lineTo(7 + i * 5.2, -2.5); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#4a3320';
      ctx.beginPath(); ctx.arc(hx, hy, 4, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#3b2a18';
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 1); ctx.lineTo(cx - 5, cy - 9);
      ctx.quadraticCurveTo(cx, cy - 14, cx + 5, cy - 9);
      ctx.lineTo(cx + 5, cy + 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.4; ctx.stroke();
      break;
    }
    case 'storage': {
      // low storehouse: parapet round the roof, crates stacked on it, grain outside
      isoBox(ctx, cx, cy, s * 0.78, s * 0.78, H, { left: '#9c8560', right: '#bda57e', top: '#c4ad84', rows: 4, tileW: 14 });
      // parapet: a raised rim round the flat roof
      const pw = s * 0.78, ph = 3.2;
      ctx.save();
      diamond(ctx, cx, cy - H - ph, pw * 0.97, pw * 0.97);
      ctx.fillStyle = '#ac9571'; ctx.fill();
      diamond(ctx, cx, cy - H, pw * 0.70, pw * 0.70);
      ctx.fillStyle = '#9b8562'; ctx.fill();
      ctx.restore();
      // merlons on the two front edges
      ctx.fillStyle = '#c7b189';
      for (let i = -2; i <= 2; i++) {
        const mx = cx + i * (pw * HW * 0.30), my = cy - H - ph + Math.abs(i) * (pw * HH * 0.30);
        ctx.fillRect(mx - 2.4, my - 4.4, 4.8, 5);
      }
      // crates and a sack on the roof
      const crate = (x, y, w2) => {
        ctx.fillStyle = '#a8834c'; ctx.fillRect(x, y - w2, w2, w2);
        ctx.strokeStyle = 'rgba(56,38,18,.7)'; ctx.lineWidth = 1; ctx.strokeRect(x, y - w2, w2, w2);
        ctx.strokeStyle = 'rgba(255,236,196,.35)';
        ctx.beginPath(); ctx.moveTo(x, y - w2 * 0.55); ctx.lineTo(x + w2, y - w2 * 0.55); ctx.stroke();
      };
      crate(cx - 14, cy - H - 4, 9);
      crate(cx - 4, cy - H - 2, 7);
      ctx.fillStyle = '#d2b487';
      ctx.beginPath(); ctx.ellipse(cx + 11, cy - H - 2, 6, 4.6, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(90,68,38,.6)'; ctx.lineWidth = 1; ctx.stroke();
      // door with iron bands and a timber awning
      ctx.fillStyle = '#3b2a18'; ctx.fillRect(cx - 7, cy - 13, 14, 13);
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.strokeStyle = '#6b6f76'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 9); ctx.lineTo(cx + 7, cy - 9);
      ctx.moveTo(cx - 7, cy - 4); ctx.lineTo(cx + 7, cy - 4); ctx.stroke();
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 2); ctx.lineTo(cx - 12, cy - 16);
      ctx.moveTo(cx + 12, cy + 2); ctx.lineTo(cx + 12, cy - 16); ctx.stroke();
      poly(ctx, [[cx - 15, cy - 15], [cx + 15, cy - 15], [cx + 13, cy - 21], [cx - 13, cy - 21]], '#8a6c2c');
      ctx.strokeStyle = 'rgba(255,236,196,.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 15, cy - 15); ctx.lineTo(cx + 15, cy - 15); ctx.stroke();
      // sacks of grain against the wall
      const sack = (x, y, r) => {
        ctx.fillStyle = '#cbb08a';
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.84, 0, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(88,66,36,.65)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = 'rgba(255,246,214,.4)';
        ctx.beginPath(); ctx.ellipse(x - r * 0.32, y - r * 0.35, r * 0.45, r * 0.3, 0, 0, 6.3); ctx.fill();
        ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x - r * 0.24, y - r * 0.82); ctx.lineTo(x + r * 0.24, y - r * 0.82); ctx.stroke();
      };
      sack(cx + 16, cy + 4, 6.4); sack(cx + 25, cy + 7, 5); sack(cx - 19, cy + 5, 5.8);
      // a barrel
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.ellipse(cx - 26, cy - 7, 4.6, 5.8, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(50,34,18,.6)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx - 30.5, cy - 8.6); ctx.lineTo(cx - 21.5, cy - 8.6);
      ctx.moveTo(cx - 30.5, cy - 5.2); ctx.lineTo(cx - 21.5, cy - 5.2); ctx.stroke();
      break;
    }
    case 'ironmine': {
      // a mound of the same rock the map is made of, with a timbered adit
      // warm sandstone rubble, the same stone the map's own rocks are cut from
      const rubble = (x, y, sc) => {
        ctx.save(); ctx.translate(x, y);
        ctx.beginPath(); ctx.ellipse(2 * sc, 1 * sc, 12 * sc, 6 * sc, 0, 0, 6.3);
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fill();
        const faces = [
          { p: [[-11 * sc, 0], [-3 * sc, -9 * sc], [4 * sc, -7 * sc], [2 * sc, 1 * sc]], c: '#b38f5a' },
          { p: [[2 * sc, 1 * sc], [4 * sc, -7 * sc], [12 * sc, -3 * sc], [9 * sc, 3 * sc]], c: '#8f6c3a' },
          { p: [[-3 * sc, -9 * sc], [3 * sc, -14 * sc], [9 * sc, -9 * sc], [4 * sc, -7 * sc]], c: '#cbab77' }
        ];
        faces.forEach(function (f) { poly(ctx, f.p, f.c, 'rgba(70,50,26,.35)'); });
        ctx.restore();
      };
      rubble(cx - 15, cy + 3, 0.95);
      rubble(cx - 5, cy + 5, 1.05);
      rubble(cx + 6, cy + 4, 0.9);
      rubble(cx + 15, cy + 2, 0.85);
      rubble(cx - 10, cy - 6, 0.8);
      rubble(cx + 3, cy - 8, 0.75);
      rubble(cx + 21, cy + 7, 0.7);
      // the adit: a dark mouth with a timber portal
      ctx.fillStyle = '#141110';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 6); ctx.lineTo(cx - 8, cy - 5);
      ctx.quadraticCurveTo(cx, cy - 13, cx + 8, cy - 5);
      ctx.lineTo(cx + 8, cy + 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 6); ctx.lineTo(cx - 10, cy - 5);
      ctx.moveTo(cx + 10, cy + 6); ctx.lineTo(cx + 10, cy - 5);
      ctx.moveTo(cx - 12, cy - 5); ctx.lineTo(cx + 12, cy - 5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,196,.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 12, cy - 5.6); ctx.lineTo(cx + 12, cy - 5.6); ctx.stroke();
      // rails running out of the mouth
      ctx.strokeStyle = '#5a5348'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy + 6); ctx.lineTo(cx + 5, cy + 20);
      ctx.moveTo(cx + 4, cy + 6); ctx.lineTo(cx + 12, cy + 20); ctx.stroke();
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const t2 = i / 3;
        ctx.beginPath();
        ctx.moveTo(cx - 3 + t2 * 8, cy + 6 + t2 * 14);
        ctx.lineTo(cx + 4 + t2 * 8, cy + 6 + t2 * 14);
        ctx.stroke();
      }
      // a cart of ore
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(cx + 11, cy + 13, 15, 8);
      ctx.strokeStyle = 'rgba(50,34,18,.75)'; ctx.lineWidth = 1; ctx.strokeRect(cx + 11, cy + 13, 15, 8);
      ctx.fillStyle = '#4a4f57';
      ctx.beginPath(); ctx.moveTo(cx + 12, cy + 13); ctx.lineTo(cx + 17, cy + 8); ctx.lineTo(cx + 22, cy + 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8b939e';
      ctx.beginPath(); ctx.moveTo(cx + 17, cy + 12); ctx.lineTo(cx + 20, cy + 8); ctx.lineTo(cx + 24, cy + 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#33373c';
      [[cx + 15, cy + 22], [cx + 23, cy + 22]].forEach(function (p2) {
        ctx.beginPath(); ctx.arc(p2[0], p2[1], 2.8, 0, 6.3); ctx.fill();
      });
      break;
    }
    case 'pitchworks': {
      // an irregular tar pool with a timber derrick and a bucket on a rope
      const poolPath = (k) => {
        ctx.beginPath();
        ctx.moveTo(cx - 21 * k, cy - 2 * k);
        ctx.quadraticCurveTo(cx - 12 * k, cy - 12 * k, cx + 2 * k, cy - 8 * k);
        ctx.quadraticCurveTo(cx + 18 * k, cy - 5 * k, cx + 20 * k, cy + 3 * k);
        ctx.quadraticCurveTo(cx + 12 * k, cy + 12 * k, cx - 2 * k, cy + 9 * k);
        ctx.quadraticCurveTo(cx - 18 * k, cy + 7 * k, cx - 21 * k, cy - 2 * k);
        ctx.closePath();
      };
      // the dug earth lip, then the tar inside it
      ctx.fillStyle = '#8d7346';
      poolPath(1.16); ctx.fill();
      ctx.strokeStyle = 'rgba(70,52,28,.45)'; ctx.lineWidth = 1; ctx.stroke();
      const pg = ctx.createLinearGradient(cx, cy - 10, cx, cy + 12);
      pg.addColorStop(0, '#3d3128'); pg.addColorStop(0.45, '#0a0807'); pg.addColorStop(1, '#2a201a');
      ctx.fillStyle = pg;
      poolPath(1); ctx.fill();
      ctx.save();
      ctx.globalAlpha = 0.22 + Math.sin(time * 1.3) * 0.05;
      ctx.fillStyle = '#d2c8c4';
      ctx.beginPath(); ctx.ellipse(cx - 5, cy - 3, 9, 3.2, -0.12, 0, 6.3); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy + 11); ctx.lineTo(cx - 4, cy - 30);
      ctx.moveTo(cx + 12, cy + 11); ctx.lineTo(cx + 2, cy - 30);
      ctx.stroke();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 6); ctx.lineTo(cx + 8, cy - 6);
      ctx.moveTo(cx - 6, cy - 18); ctx.lineTo(cx + 5, cy - 18); ctx.stroke();
      ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(cx - 1, cy - 30); ctx.lineTo(cx - 1, cy - 14); ctx.stroke();
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.moveTo(cx - 4, cy - 14); ctx.lineTo(cx + 2, cy - 14); ctx.lineTo(cx + 1, cy - 9); ctx.lineTo(cx - 3, cy - 9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,26,12,.8)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.ellipse(cx + 22, cy - 4, 5, 6.2, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(50,34,18,.6)'; ctx.lineWidth = 1; ctx.stroke();
      break;
    }
    case 'blacksmith': {
      // stone hut, thatch roof, chimney smoking, forge glowing in the front
      isoBox(ctx, cx, cy, s * 0.82, s * 0.82, H, { left: '#9c8560', right: '#bda57e', top: '#c9b189', rows: 4, tileW: 13 });
      roof(ctx, cx, cy, s * 0.82, s * 0.82, H, 13, { c1: '#8a6c2c', c2: '#a8863c', rows: 4 });
      ctx.fillStyle = '#a08a68'; ctx.fillRect(cx + 10, cy - H - 20, 8, 18);
      ctx.fillStyle = '#8a7654'; ctx.fillRect(cx + 10, cy - H - 23, 8, 4);
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const t2 = (time * 0.45 + i * 0.33) % 1;
        ctx.globalAlpha = 0.24 * (1 - t2);
        ctx.fillStyle = '#3a3129';
        ctx.beginPath(); ctx.arc(cx + 14 + Math.sin(time + i) * 3.4, cy - H - 25 - t2 * 24, 3.2 + t2 * 6.5, 0, 6.3); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#241a12';
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy + 1); ctx.lineTo(cx - 13, cy - 11);
      ctx.quadraticCurveTo(cx - 6, cy - 18, cx + 1, cy - 11);
      ctx.lineTo(cx + 1, cy + 1); ctx.closePath(); ctx.fill();
      const fg = ctx.createRadialGradient(cx - 6, cy - 4, 1, cx - 6, cy - 4, 16);
      fg.addColorStop(0, 'rgba(255,186,80,.9)'); fg.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(cx - 6, cy - 4, 16, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.ellipse(cx - 6, cy - 2, 4.4, 2.8, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath(); ctx.ellipse(cx - 6, cy - 2.6, 2, 1.4, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#6b4a28'; ctx.fillRect(cx + 15, cy + 4, 5, 6);
      ctx.fillStyle = '#4a4f57';
      ctx.beginPath();
      ctx.moveTo(cx + 11, cy + 4); ctx.lineTo(cx + 24, cy + 4); ctx.lineTo(cx + 23, cy - 1);
      ctx.lineTo(cx + 28, cy - 2); ctx.lineTo(cx + 23, cy - 4); ctx.lineTo(cx + 12, cy - 4);
      ctx.lineTo(cx + 12, cy - 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b7079'; ctx.fillRect(cx + 13, cy - 5, 9, 1.8);
      ctx.strokeStyle = '#5c4226'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx - 20, cy + 3); ctx.lineTo(cx - 20, cy - 14); ctx.stroke();
      ctx.strokeStyle = '#8b9099'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 23, cy - 13); ctx.lineTo(cx - 23, cy - 4);
      ctx.moveTo(cx - 20, cy - 14); ctx.lineTo(cx - 17, cy - 5); ctx.stroke();
      break;
    }
    case 'barracks': {
      isoBox(ctx, cx, cy, s * 0.9, s * 0.9, H, { left: '#a3967f', right: '#bfb299', top: '#cbbda3', rows: 4, tileW: 14 });
      roof(ctx, cx, cy, s * 0.9, s * 0.9, H, 13, { c1: '#7a3b2a', c2: '#964c34', rows: 4 });
      flag(ctx, cx - 20, cy + 6, time, '#c8442f');
      flag(ctx, cx + 20, cy + 6, time + .8, '#c8442f');
      ctx.fillStyle = '#2b1e12';
      ctx.fillRect(cx - 8, cy - 14, 16, 18);
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 4); ctx.stroke();
      // spear rack
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx + 20 + i * 3, cy + 7); ctx.lineTo(cx + 22 + i * 3, cy - 9); ctx.stroke();
        ctx.fillStyle = '#dfe6ee';
        ctx.beginPath(); ctx.moveTo(cx + 22 + i * 3, cy - 9); ctx.lineTo(cx + 21 + i * 3, cy - 5); ctx.lineTo(cx + 23.4 + i * 3, cy - 5); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'tower': {
      isoBox(ctx, cx, cy, s * 0.62, s * 0.62, H, { left: '#9b9080', right: '#b8ad98', top: '#c7bca6', rows: 8, tileW: 12 });
      crenels(ctx, cx, cy - H, s * 0.62, s * 0.62, 0, '#ded2b8', '#b0a48c');
      ctx.fillStyle = '#241a10';
      ctx.fillRect(cx - 2, cy - H + 8, 3.2, 10);
      ctx.fillRect(cx - 10, cy - H + 18, 3.2, 9);
      ctx.fillRect(cx + 6, cy - H + 16, 3.2, 9);
      flag(ctx, cx, cy - H - 8, time, '#c8442f');
      break;
    }
    case 'wall': {
      isoBox(ctx, cx, cy, s * 0.94, s * 0.94, H, { left: '#9b9080', right: '#b8ad98', top: '#c7bca6', rows: 4, tileW: 13 });
      crenels(ctx, cx, cy - H, s * 0.94, s * 0.94, 0, '#ded2b8', '#b0a48c');
      break;
    }
    case 'gate': {
      isoBox(ctx, cx, cy, s * 0.88, s * 0.88, H, { left: '#9b9080', right: '#b8ad98', top: '#c7bca6', rows: 5, tileW: 13 });
      crenels(ctx, cx, cy - H, s * 0.88, s * 0.88, 0, '#ded2b8', '#b0a48c');
      ctx.fillStyle = '#2b1e12';
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy + 7); ctx.lineTo(cx - 11, cy - 6);
      ctx.quadraticCurveTo(cx, cy - 18, cx + 11, cy - 6);
      ctx.lineTo(cx + 11, cy + 7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 1.6; ctx.stroke();
      break;
    }
  }

  if (t === 'pitchditch') {
    // a hole dug in the ground, not a tile: an irregular lip, an inner shadow,
    // and tar that catches the light
    const burning = (b.burning || 0) > 0;
    const spent = !!b.spent && !burning;
    const j = ((b.id || 1) % 7) * 0.9;              // each ditch is dug a little differently
    const blob = (k, dy) => {
      ctx.beginPath();
      ctx.moveTo(cx - 26 * k, cy + dy);
      ctx.quadraticCurveTo(cx - 21 * k, cy - (8 + Math.sin(j) * 1.6) * k + dy, cx - 5 * k, cy - 11 * k + dy);
      ctx.quadraticCurveTo(cx + 11 * k, cy - (12 + Math.cos(j) * 1.4) * k + dy, cx + 21 * k, cy - 4 * k + dy);
      ctx.quadraticCurveTo(cx + 27 * k, cy + 3 * k + dy, cx + 14 * k, cy + 9 * k + dy);
      ctx.quadraticCurveTo(cx - 2 * k, cy + (13 + Math.sin(j * 1.7) * 1.2) * k + dy, cx - 14 * k, cy + 8 * k + dy);
      ctx.quadraticCurveTo(cx - 24 * k, cy + 6 * k + dy, cx - 26 * k, cy + dy);
      ctx.closePath();
    };
    // the earth thrown up round the lip, soft-edged so it melts into the sand
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#96794a';
    blob(1.16, 0.5); ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#7d6238';
    blob(1.06, 1.2); ctx.fill();
    ctx.restore();
    // the hole itself: dark at the back wall, tar at the bottom
    const wall = ctx.createLinearGradient(cx, cy - 11, cx, cy + 9);
    wall.addColorStop(0, '#201812'); wall.addColorStop(0.55, '#3a2c22'); wall.addColorStop(1, '#584231');
    ctx.fillStyle = wall;
    blob(0.98, 0.6); ctx.fill();
    // tar
    const tar = ctx.createLinearGradient(cx, cy - 7, cx, cy + 8);
    if (spent) { tar.addColorStop(0, '#2c2320'); tar.addColorStop(1, '#0d0b0a'); }
    else { tar.addColorStop(0, '#241b16'); tar.addColorStop(0.45, '#070605'); tar.addColorStop(1, '#1b1410'); }
    ctx.fillStyle = tar;
    blob(0.84, 1.6); ctx.fill();
    // inner shadow just under the back lip, so the pit reads as sunken
    ctx.save();
    blob(0.84, 1.6); ctx.clip();
    const sh = ctx.createLinearGradient(cx, cy - 8, cx, cy + 3);
    sh.addColorStop(0, 'rgba(0,0,0,.72)');
    sh.addColorStop(0.55, 'rgba(0,0,0,.22)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(cx - 30, cy - 12, 60, 26);
    // and a lit edge along the far side of the tar, where the sky reflects
    ctx.strokeStyle = 'rgba(226,214,200,.18)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 1); ctx.quadraticCurveTo(cx - 4, cy - 7, cx + 12, cy - 3);
    ctx.stroke();
    ctx.restore();
    if (!spent) {
      // glossy sheen: the tar is still wet and mirrors the sky
      ctx.save();
      blob(0.84, 1.6); ctx.clip();
      ctx.globalAlpha = 0.26 + Math.sin(time * 1.3 + j) * 0.05;
      const gloss = ctx.createLinearGradient(cx - 16, cy - 2, cx + 10, cy + 6);
      gloss.addColorStop(0, 'rgba(226,232,238,.75)');
      gloss.addColorStop(1, 'rgba(226,232,238,0)');
      ctx.fillStyle = gloss;
      ctx.beginPath(); ctx.ellipse(cx - 5, cy + 1, 13, 3.4, -0.08, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#e8eef4';
      ctx.beginPath(); ctx.ellipse(cx + 8, cy + 4, 7, 2.2, 0.06, 0, 6.3); ctx.fill();
      ctx.restore();
    } else {
      // dried out: a matte, cracked crust
      ctx.save();
      blob(0.84, 1.6); ctx.clip();
      ctx.strokeStyle = 'rgba(126,110,94,.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 4, cy + 3); ctx.lineTo(cx + 5, cy - 1); ctx.lineTo(cx + 15, cy + 3);
      ctx.stroke();
      ctx.restore();
    }
    if (burning) {
      // the tar is boiling, not just burning on top of a tile
      ctx.save();
      blob(0.84, 1.6); ctx.clip();
      for (let i = 0; i < 5; i++) {
        const bt = Math.sin(time * 3.1 + i * 1.9) * 0.5 + 0.5;
        const bx2 = cx - 16 + i * 8;
        const by2 = cy + 1 + Math.sin(i * 2.3) * 2.5;
        const rg = ctx.createRadialGradient(bx2, by2, 0.5, bx2, by2, 4.4 + bt * 1.6);
        rg.addColorStop(0, 'rgba(255,214,120,.95)');
        rg.addColorStop(0.5, 'rgba(226,104,30,.7)');
        rg.addColorStop(1, 'rgba(180,60,20,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(bx2, by2, 4.4 + bt * 1.6, 0, 6.3); ctx.fill();
      }
      ctx.restore();
      drawFlames(ctx, cx, cy + 4, time, { scale: 0.62, spread: 1.15, tongues: 6 });
    }
  }

  if (flash > 0) {
    ctx.save();
    ctx.globalAlpha = flash * 0.4;
    ctx.fillStyle = '#ff5a3c';
    diamond(ctx, cx, cy - H * 0.5, s, s);
    ctx.fill();
    ctx.restore();
  }
  if (!opt.icon) drawHpBar(ctx, b, cx, cy, s);
}

function drawConstruction(ctx, b, time, cx, cy) {
  const s = b.size, p = b.progress || 0;
  const H = (HEIGHTS[b.type] || 20) * (0.2 + p * 0.8);
  isoBox(ctx, cx, cy, s * 0.94, s * 0.94, 5, { left: '#8a8072', right: '#a09580', top: '#ab9f88', rows: 1, tileW: 14 });
  if (p > 0.2) {
    isoBox(ctx, cx, cy, s * 0.78, s * 0.78, H, { left: '#948a79', right: '#b0a591', top: '#bdb29b', rows: 3 });
  }
  ctx.strokeStyle = '#9a7442'; ctx.lineWidth = 2;
  const w = (s + s) * HW * 0.44, h = (s + s) * HH * 0.44;
  for (const [sx, sy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * w, cy + sy * h);
    ctx.lineTo(cx + sx * w, cy + sy * h - H - 14);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(154,116,66,.75)'; ctx.lineWidth = 1.4;
  for (let i = 1; i <= 2; i++) {
    const yy = cy - (H + 14) * (i / 3);
    ctx.beginPath(); ctx.moveTo(cx - w, yy + h * 0.2); ctx.lineTo(cx + w, yy - h * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + w, yy + h * 0.2); ctx.lineTo(cx - w, yy - h * 0.2); ctx.stroke();
  }
  // progress badge
  ctx.fillStyle = 'rgba(10,8,6,.7)';
  ctx.fillRect(cx - 20, cy - H - 32, 40, 7);
  ctx.fillStyle = '#e0b862';
  ctx.fillRect(cx - 19, cy - H - 31, 38 * p, 5);
}

export function drawHpBar(ctx, b, cx, cy, s) {
  if (b.hp >= b.maxHp - 0.5) return;
  const w = 34, h = 4;
  const y = cy - (HEIGHTS[b.type] || 20) - 18;
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = b.side === 0 ? '#7fbf5a' : '#d0553f';
  ctx.fillRect(cx - w / 2, y, w * clamp(b.hp / b.maxHp, 0, 1), h);
}

export function footprint(ctx, cx, cy, size, color, alpha = 0.35) {
  ctx.save();
  ctx.globalAlpha = alpha;
  diamond(ctx, cx, cy, size, size);
  ctx.fillStyle = color; ctx.fill();
  ctx.globalAlpha = Math.min(1, alpha + 0.45);
  diamond(ctx, cx, cy, size, size);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

export function selectionRing(ctx, cx, cy, r, color = '#e0b862', t = 0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.5, 0, 0, 6.3);
  ctx.stroke();
  ctx.globalAlpha = 0.35 + Math.sin(t * 4) * 0.15;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 1.18, r * 0.6, 0, 0, 6.3);
  ctx.stroke();
  ctx.restore();
}
