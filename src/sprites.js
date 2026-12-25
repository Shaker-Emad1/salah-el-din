// ---------------------------------------------------------------
// صلاح الدين - procedural sprites: iso buildings, units, nature
// Everything draws in screen space around a footprint centre.
// ---------------------------------------------------------------
import { TILE_W, TILE_H, Assets, clamp, lerp } from './util.js';

const HW = TILE_W / 2, HH = TILE_H / 2;

export function diamond(ctx, cx, cy, wT, dT) {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}
export function poly(ctx, pts, fill, stroke, lw = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function patOr(ctx, pat, fallback) { return (pat && ctx.createPattern) ? pat : fallback; }

// A solid isometric box. cx,cy = centre of the base diamond.
export function isoBox(ctx, cx, cy, wT, dT, height, opt = {}) {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  const top = cy - h / 2, bot = cy + h / 2, left = cx - w / 2, right = cx + w / 2;
  const stone = Assets.pat.stone;
  // left wall
  ctx.save();
  poly(ctx, [[left, cy], [cx, bot], [cx, bot - height], [left, cy - height]], opt.left || '#8d8375');
  if (stone && opt.tex !== false) { ctx.globalAlpha = opt.texAlpha || 0.85; ctx.fillStyle = stone; ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
  ctx.strokeStyle = 'rgba(30,22,14,.45)'; ctx.lineWidth = 1;
  poly(ctx, [[left, cy], [cx, bot], [cx, bot - height], [left, cy - height]], null, 'rgba(30,22,14,.35)');
  // right wall
  poly(ctx, [[cx, bot], [right, cy], [right, cy - height], [cx, bot - height]], opt.right || '#a89c8a');
  if (stone && opt.tex !== false) { ctx.globalAlpha = (opt.texAlpha || 0.85) * 0.92; ctx.fillStyle = stone; ctx.fill(); ctx.globalAlpha = 1; }
  poly(ctx, [[cx, bot], [right, cy], [right, cy - height], [cx, bot - height]], null, 'rgba(30,22,14,.35)');
  // top
  ctx.save();
  diamond(ctx, cx, cy - height, wT, dT);
  ctx.fillStyle = opt.top || '#b9ad99'; ctx.fill();
  if (stone && opt.tex !== false) { ctx.globalAlpha = 0.7; ctx.fillStyle = stone; ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
  diamond(ctx, cx, cy - height, wT, dT);
  ctx.strokeStyle = 'rgba(40,30,18,.5)'; ctx.stroke();
  // shading gradient for depth
  const g = ctx.createLinearGradient(left, top - height, right, bot);
  g.addColorStop(0, 'rgba(255,240,200,.10)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.18)');
  poly(ctx, [[left, cy], [cx, bot], [cx, bot - height], [left, cy - height]], g);
  poly(ctx, [[cx, bot], [right, cy], [right, cy - height], [cx, bot - height]], g);
  return { top, bot, left, right, h };
}

// pitched roof on top of a box
export function hipRoof(ctx, cx, cy, wT, dT, baseY, rise, opt = {}) {
  const w = (wT + dT) * HW, h = (wT + dT) * HH;
  const left = cx - w / 2, right = cx + w / 2;
  const top = cy - h / 2 - baseY, bot = cy + h / 2 - baseY;
  const ridge = 0.18;
  const rx = cx, ry = top + (bot - top) * 0.5 - rise;
  const roofPat = Assets.pat.roof;
  const c1 = opt.c1 || '#b06a3d', c2 = opt.c2 || '#8a4d2a';
  // two slanted faces to the ridge line
  const p1 = [[left, cy - baseY], [cx, bot], [rx, ry + (bot - top) * 0.12], [rx, ry - (bot - top) * 0.1]];
  const p2 = [[cx, bot], [right, cy - baseY], [rx, ry - (bot - top) * 0.1], [rx, ry + (bot - top) * 0.12]];
  poly(ctx, p1, c2);
  poly(ctx, p2, c1);
  if (roofPat) {
    ctx.save(); poly(ctx, p1, c2); ctx.globalAlpha = .55; ctx.fillStyle = roofPat; ctx.fill();
    poly(ctx, p2, c1); ctx.fill(); ctx.restore();
  }
  // eave shadow
  ctx.strokeStyle = 'rgba(30,20,12,.35)'; ctx.lineWidth = 1.4;
  poly(ctx, [[left, cy - baseY], [cx, bot], [right, cy - baseY]], null, 'rgba(30,20,12,.4)');
  return ry;
}

// ---------- nature ----------
export function drawTree(ctx, x, y, v = 0.5, sway = 0) {
  const s = 0.9 + v * 0.3;
  ctx.save();
  ctx.translate(x, y);
  // contact shadow
  const sg = ctx.createRadialGradient(1, 1, 1, 1, 1, 16 * s);
  sg.addColorStop(0, 'rgba(10,14,6,.34)');
  sg.addColorStop(1, 'rgba(10,14,6,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(1, 1, 15 * s, 8 * s, 0, 0, 6.3); ctx.fill();
  // trunk
  ctx.fillStyle = '#5a4026';
  ctx.beginPath();
  ctx.moveTo(-2.4 * s, 0); ctx.lineTo(2.4 * s, 0); ctx.lineTo(1.6 * s, -17 * s); ctx.lineTo(-1.6 * s, -17 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(0.3 * s, -17 * s, 2.1 * s, 17 * s);
  // canopy: dark base, mid, lit top
  const wob = Math.sin(sway) * 1.4;
  const blob = (dx, dy, r, ry, col) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(dx, dy, r, ry, 0, 0, 6.3); ctx.fill();
  };
  blob(wob * 0.3, -15 * s, 13 * s, 9.5 * s, '#26401f');
  blob(-3 * s + wob * 0.6, -19 * s, 10.5 * s, 8 * s, '#345427');
  blob(3.5 * s + wob, -21 * s, 8.5 * s, 6.5 * s, '#42682f');
  blob(-1 * s + wob * 1.2, -24 * s, 6.5 * s, 4.8 * s, '#557f3a');
  // highlights
  ctx.fillStyle = 'rgba(150,196,110,.42)';
  ctx.beginPath(); ctx.ellipse(-4 * s + wob, -22 * s, 3.4 * s, 2.2 * s, -0.5, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4 * s + wob, -25 * s, 2.2 * s, 1.5 * s, -0.3, 0, 6.3); ctx.fill();
  // outline for readability against grass
  ctx.strokeStyle = 'rgba(18,30,14,.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(wob * 0.4, -18 * s, 13.4 * s, 11 * s, 0, 0, 6.3); ctx.stroke();
  ctx.restore();
}

export function drawRock(ctx, x, y, v = 0.5) {
  const s = 0.8 + v * 0.5;
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.ellipse(2, 1, 12 * s, 6 * s, 0, 0, 6.3);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fill();
  const faces = [
    { p: [[-11 * s, 0], [-3 * s, -9 * s], [4 * s, -7 * s], [2 * s, 1 * s]], c: '#9a948a' },
    { p: [[2 * s, 1 * s], [4 * s, -7 * s], [12 * s, -3 * s], [9 * s, 3 * s]], c: '#7c766d' },
    { p: [[-3 * s, -9 * s], [3 * s, -14 * s], [9 * s, -9 * s], [4 * s, -7 * s]], c: '#b3ada1' }
  ];
  faces.forEach(f => poly(ctx, f.p, f.c, 'rgba(40,34,26,.35)'));
  ctx.restore();
}

export function drawBush(ctx, x, y, v = 0.5) {
  const s = 0.8 + v * 0.4;
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.ellipse(1, 1, 9 * s, 4.5 * s, 0, 0, 6.3);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fill();
  ctx.fillStyle = '#43602c';
  ctx.beginPath(); ctx.ellipse(0, -4 * s, 9 * s, 6 * s, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = '#5b7d3c';
  ctx.beginPath(); ctx.ellipse(-2 * s, -6 * s, 6 * s, 4 * s, 0, 0, 6.3); ctx.fill();
  // berries
  ctx.fillStyle = '#c2453a';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(-5 * s + i * 3.2 * s, -4 * s + (i % 2) * 2.4 * s, 1.4 * s, 0, 6.3); ctx.fill();
  }
  ctx.restore();
}

// ---------- units ----------
const SIDE_COL = [
  { cloth: '#2f6b4f', trim: '#e8d9a8', metal: '#c9ced6', skin: '#c98f63' },
  { cloth: '#8c2f2f', trim: '#f0d9a0', metal: '#b9bec6', skin: '#b87f57' },
  { cloth: '#9a6f1f', trim: '#f3e3b0', metal: '#b9bec6', skin: '#c08a5e' },
  { cloth: '#4b2f6b', trim: '#e6d3f0', metal: '#b9bec6', skin: '#b8815a' },
  { cloth: '#1f5a7a', trim: '#cfe6f0', metal: '#b9bec6', skin: '#c08a5e' }
];

// palette sampled from the sprite sheets (leather browns, sand cloth, warm skin)
const ART_PAL = { leather: '#6b4a28', leatherDark: '#4a3018', sand: '#e6cf9e', sandLight: '#f0e0b0', skin: '#c08a5e', skinDark: '#9a6a42', metal: '#a9aeb7', metalDark: '#7d828b' };
// one accent per side so armies stay tellable apart without recolouring the whole figure
const SIDE_ACCENT = ['#2f6b4f', '#8c2f2f', '#9a6f1f', '#4b2f6b', '#1f5a7a'];

// one flame renderer for every fire in the game. Everything is drawn with
// additive blending from soft radial blobs stacked along each tongue, so the
// edges fade out instead of cutting, and the core burns out to white.
export function drawFlames(ctx, x, y, time, opt = {}) {
  const sc = opt.scale || 1;
  const n = opt.tongues || 5;
  const spread = opt.spread || 1;
  // fire is animated on twos: 10 poses a second reads as flames, not as a fade
  const t10 = Math.floor(time * 10) / 10;
  const pulse = 0.84 + Math.sin(t10 * 6.1) * 0.1 + Math.sin(t10 * 11.3) * 0.05;
  ctx.save();
  ctx.translate(x, y);

  // smoke first: soft grey puffs that rise, spread and fade, normal blending
  for (let i = 0; i < 6; i++) {
    const t2 = (t10 * 0.3 + i * 0.17) % 1;
    const sy = -14 * sc - t2 * 40 * sc;
    const sx = Math.sin(t10 * 1.1 + i * 1.9) * (4 + t2 * 13) * sc;
    const r = (4 + t2 * 11) * sc;
    const sm = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, r);
    const a = 0.20 * (1 - t2);
    sm.addColorStop(0, 'rgba(52,46,40,' + a + ')');
    sm.addColorStop(0.6, 'rgba(40,34,30,' + (a * 0.6) + ')');
    sm.addColorStop(1, 'rgba(30,26,22,0)');
    ctx.fillStyle = sm;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.3); ctx.fill();
  }

  // the warm pool of light on the ground, pulsing with the fire
  ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(0, -2 * sc, 1, 0, -2 * sc, 40 * sc * spread);
  gl.addColorStop(0, 'rgba(255,146,58,' + (0.26 * pulse) + ')');
  gl.addColorStop(0.45, 'rgba(255,116,36,' + (0.11 * pulse) + ')');
  gl.addColorStop(1, 'rgba(255,100,30,0)');
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.arc(0, -2 * sc, 40 * sc * spread, 0, 6.3); ctx.fill();

  // tongues: a spine of stacked blobs per tongue, three colour layers deep
  const layers = [
    { col: [148, 44, 12], a: 0.5, w: 1.0, h: 1.0 },     // burnt red at the back
    { col: [236, 112, 26], a: 0.7, w: 0.72, h: 0.86 },  // orange body
    { col: [255, 208, 118], a: 0.85, w: 0.44, h: 0.62 } // yellow core
  ];
  for (let L = 0; L < layers.length; L++) {
    const ly = layers[L];
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) - 0.5 : 0;
      const ph = i * 1.7 + L * 0.9;
      const bx = f * 20 * spread * sc;
      const wob = Math.sin(t10 * 7.5 + ph) * 0.5 + Math.sin(t10 * 13.1 + ph * 1.7) * 0.3;
      const hgt = (14 + 9 * Math.cos(f * 3.1) + wob * 4) * sc * ly.h;
      const wid = Math.max(1.2, 3.6 - Math.abs(f) * 2.2) * sc * ly.w;
      const sway = Math.sin(t10 * 3.4 + ph) * 3.2 * sc;
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const px = bx + sway * t * t;
        const py = -hgt * t;
        const r = wid * (1 - t * 0.62) * 2.1;
        if (r < 0.6) continue;
        const rg = ctx.createRadialGradient(px, py, 0.3, px, py, r);
        const a = ly.a * (1 - t * 0.72);
        rg.addColorStop(0, 'rgba(' + ly.col[0] + ',' + ly.col[1] + ',' + ly.col[2] + ',' + a + ')');
        rg.addColorStop(0.55, 'rgba(' + ly.col[0] + ',' + ly.col[1] + ',' + ly.col[2] + ',' + (a * 0.45) + ')');
        rg.addColorStop(1, 'rgba(' + ly.col[0] + ',' + ly.col[1] + ',' + ly.col[2] + ',0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(px, py, r, 0, 6.3); ctx.fill();
      }
    }
  }

  // embers
  for (let i = 0; i < 5; i++) {
    const t3 = (t10 * 0.8 + i * 0.27) % 1;
    const a = 0.7 * (1 - t3);
    ctx.fillStyle = i % 2 ? 'rgba(255,206,120,' + a + ')' : 'rgba(255,150,60,' + a + ')';
    ctx.beginPath();
    ctx.arc(Math.sin(t10 * 2 + i * 2.4) * 9 * sc, -t3 * 30 * sc, 1.2 * sc, 0, 6.3);
    ctx.fill();
  }
  ctx.restore();
}

export function drawUnit(ctx, u, time) {
  const accent = SIDE_ACCENT[u.side] || SIDE_ACCENT[0];
  const moving = u.state === 'move' || u.state === 'wander' || u.state === 'job' || u.state === 'build' || u.state === 'buildwork' || u.state === 'attack';
  const swing = Math.sin(u.anim * (moving ? 1 : 0.6));
  const bob = moving ? Math.abs(Math.sin(u.anim)) * 1.1 : Math.sin(time * 1.6 + u.id) * 0.4;
  const knight = u.type === 'knight';
  const peasant = u.type === 'peasant';
  // one scale for all, then a per-type trim: the body lands on the same height
  // as the figures in the sprite sheets (measured, not guessed)
  const s = (knight ? 1.08 : peasant ? 0.92 : 1.0) * 0.95;
  // landmarks, all in world pixels scaled by s
  const hip = -17 * s, shoulder = -30.5 * s, headY = -35.6 * s, headR = 2.5 * s;
  ctx.save();
  ctx.translate(u.sx, u.sy);
  ctx.beginPath(); ctx.ellipse(0, 0, 5.4 * s, 2.6 * s, 0, 0, 6.3);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
  ctx.translate(0, -bob);
  ctx.lineCap = 'round';
  // legs
  const legSwing = moving ? swing * 2.6 * s : 0;
  ctx.strokeStyle = ART_PAL.leatherDark; ctx.lineWidth = 2.1 * s;
  ctx.beginPath(); ctx.moveTo(-1.5 * s, hip); ctx.lineTo(-1.9 * s + legSwing, -0.5 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.5 * s, hip); ctx.lineTo(1.9 * s - legSwing, -0.5 * s); ctx.stroke();
  // feet
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.moveTo(-2.6 * s + legSwing, -0.4 * s); ctx.lineTo(-1.2 * s + legSwing, -0.4 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.2 * s - legSwing, -0.4 * s); ctx.lineTo(2.6 * s - legSwing, -0.4 * s); ctx.stroke();
  // tunic from shoulders to hips
  ctx.fillStyle = ART_PAL.leather;
  ctx.beginPath();
  ctx.moveTo(-4.4 * s, shoulder); ctx.lineTo(4.4 * s, shoulder);
  ctx.lineTo(3.5 * s, hip + 0.6 * s); ctx.lineTo(-3.5 * s, hip + 0.6 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,20,8,.45)'; ctx.lineWidth = 0.6 * s; ctx.stroke();
  // sand hem at the waist and a fold down the middle
  ctx.fillStyle = ART_PAL.sand; ctx.fillRect(-3.6 * s, hip - 1.8 * s, 7.2 * s, 1.5 * s);
  ctx.strokeStyle = 'rgba(40,25,10,.35)'; ctx.lineWidth = 0.7 * s;
  ctx.beginPath(); ctx.moveTo(-0.2 * s, shoulder + 1 * s); ctx.lineTo(-0.4 * s, hip); ctx.stroke();
  // side sash over one shoulder
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-0.8 * s, shoulder); ctx.lineTo(1.0 * s, shoulder);
  ctx.lineTo(1.5 * s, hip); ctx.lineTo(-0.2 * s, hip);
  ctx.closePath(); ctx.fill();
  // neck
  ctx.fillStyle = ART_PAL.skinDark; ctx.fillRect(-0.9 * s, shoulder - 2.2 * s, 1.8 * s, 2.6 * s);
  // head
  ctx.fillStyle = ART_PAL.skin;
  ctx.beginPath(); ctx.arc(0, headY, headR, 0, 6.3); ctx.fill();
  if (peasant) {
    // sand head wrap with a tail
    ctx.fillStyle = ART_PAL.sand;
    ctx.beginPath(); ctx.ellipse(0, headY - 0.8 * s, headR * 1.12, headR * 0.95, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-headR * 1.05, headY - 0.4 * s); ctx.lineTo(-headR * 1.5, headY + 2.4 * s); ctx.lineTo(-headR * 0.7, headY + 0.6 * s); ctx.closePath(); ctx.fill();
  } else if (knight) {
    // full helm: dome, face plate and a nasal bar
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.arc(0, headY - 0.2 * s, headR * 1.16, Math.PI, 0); ctx.fill();
    ctx.fillRect(-headR * 1.16, headY - 0.4 * s, headR * 2.32, headR * 1.35);
    ctx.fillStyle = ART_PAL.metalDark;
    ctx.fillRect(-0.45 * s, headY - 0.5 * s, 0.9 * s, headR * 1.5);
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.beginPath(); ctx.ellipse(-1.2 * s, headY - 1.6 * s, 1.1 * s, 0.6 * s, -0.3, 0, 6.3); ctx.fill();
    // plume sweeping back
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, headY - headR * 1.1);
    ctx.quadraticCurveTo(-2.2 * s - swing * 0.5 * s, headY - headR * 2.3, -4.6 * s - swing * 0.9 * s, headY - headR * 0.9);
    ctx.quadraticCurveTo(-2.4 * s, headY - headR * 1.4, 0, headY - headR * 0.5);
    ctx.closePath(); ctx.fill();
  } else {
    // steel cap with a sand cloth wrap, the look the sheets use
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.arc(0, headY - 0.3 * s, headR * 1.1, Math.PI, 0); ctx.fill();
    ctx.fillStyle = ART_PAL.sand;
    ctx.beginPath(); ctx.ellipse(0, headY - 0.9 * s, headR * 1.16, headR * 0.6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.ellipse(-1 * s, headY - 1.5 * s, 1 * s, 0.55 * s, 0, 0, 6.3); ctx.fill();
  }
  // shoulders and arms
  ctx.strokeStyle = ART_PAL.leather; ctx.lineWidth = 2.1 * s;
  if (knight) {
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.ellipse(-4.2 * s, shoulder + 0.4 * s, 2.3 * s, 1.6 * s, -0.25, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.2 * s, shoulder + 0.4 * s, 2.3 * s, 1.6 * s, 0.25, 0, 6.3); ctx.fill();
  }
  const handY = shoulder + 8 * s;
  ctx.strokeStyle = ART_PAL.skinDark; ctx.lineWidth = 1.9 * s;
  ctx.beginPath(); ctx.moveTo(-4 * s, shoulder + 1.4 * s); ctx.lineTo(-5 * s, handY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4 * s, shoulder + 1.4 * s); ctx.lineTo(5.4 * s, handY - 1 * s); ctx.stroke();

  if (knight) {
    // shield on the left arm: sand board, side-colour rim, steel boss
    const sx0 = -8.4 * s, sx1 = -3.6 * s, sy0 = shoulder - 1.5 * s, sy1 = hip + 2.5 * s;
    const sh = () => {
      ctx.beginPath();
      ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy0);
      ctx.lineTo(sx1, sy1); ctx.lineTo((sx0 + sx1) / 2, sy1 + 2.6 * s);
      ctx.lineTo(sx0, sy1); ctx.closePath();
    };
    sh(); ctx.fillStyle = ART_PAL.sand; ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,.5)'; ctx.lineWidth = 0.6 * s;
    ctx.beginPath(); ctx.moveTo(sx0 + 1.4 * s, sy0 + 1 * s); ctx.lineTo(sx1 - 1.2 * s, sy1 - 1 * s); ctx.stroke();
    sh(); ctx.strokeStyle = accent; ctx.lineWidth = 1.4 * s; ctx.lineJoin = 'round'; ctx.stroke();
    sh(); ctx.strokeStyle = 'rgba(30,20,8,.4)'; ctx.lineWidth = 0.45 * s; ctx.stroke();
    // boss
    const bx = (sx0 + sx1) / 2, by = (sy0 + sy1) / 2;
    ctx.fillStyle = ART_PAL.metal; ctx.beginPath(); ctx.arc(bx, by, 1.5 * s, 0, 6.3); ctx.fill();
    ctx.fillStyle = ART_PAL.metalDark; ctx.beginPath(); ctx.arc(bx, by, 1.5 * s, 0.7, 2.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(bx - 0.5 * s, by - 0.5 * s, 0.5 * s, 0, 6.3); ctx.fill();
    // sword raised in the right hand
    ctx.strokeStyle = ART_PAL.leather; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(5 * s, handY - 1 * s); ctx.lineTo(7.4 * s, handY - 3.6 * s); ctx.stroke();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 1.6 * s;
    const sw = swing * 1.4 * s;
    ctx.beginPath(); ctx.moveTo(7.2 * s, handY - 3.4 * s); ctx.lineTo(8.6 * s + sw, handY - 12 * s); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,140,160,.9)'; ctx.lineWidth = 0.6 * s;
    ctx.beginPath(); ctx.moveTo(7.2 * s, handY - 3.4 * s); ctx.lineTo(8.6 * s + sw, handY - 12 * s); ctx.stroke();
  } else if (u.type === 'spearman') {
    // spear held upright, butt at the ground
    ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(4.6 * s, hip + 1 * s); ctx.lineTo(6.4 * s, shoulder - 17 * s); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(6.4 * s, shoulder - 17 * s);
    ctx.lineTo(5.4 * s, shoulder - 12.4 * s);
    ctx.lineTo(7.4 * s, shoulder - 12.4 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(6.4 * s, shoulder - 17 * s);
    ctx.lineTo(8.6 * s + swing, shoulder - 14.4 * s);
    ctx.lineTo(6.4 * s, shoulder - 12.6 * s);
    ctx.fill();
  } else if (u.type === 'archer') {
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 1.7 * s;
    ctx.beginPath(); ctx.arc(5.2 * s, shoulder + 4 * s, 5 * s, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,.7)'; ctx.lineWidth = 0.7 * s;
    ctx.beginPath(); ctx.moveTo(7.2 * s, shoulder - 0.6 * s); ctx.lineTo(7.2 * s, shoulder + 8.6 * s); ctx.stroke();
  } else {
    if (u.carry) {
      ctx.fillStyle = u.carry.kind === 'wood' ? '#8a5a2b' : u.carry.kind === 'stone' ? '#9a9a9a' : '#d8b34a';
      ctx.beginPath(); ctx.ellipse(-5 * s, shoulder + 6 * s, 3.4 * s, 4 * s, 0.3, 0, 6.3); ctx.fill();
    } else {
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.5 * s;
      ctx.beginPath(); ctx.moveTo(5 * s, handY - 1 * s); ctx.lineTo(7.6 * s, handY - 8 * s); ctx.stroke();
      ctx.fillStyle = '#b8b8b8';
      ctx.beginPath();
      ctx.moveTo(6.8 * s, handY - 8.4 * s); ctx.lineTo(8.8 * s, handY - 9.6 * s); ctx.lineTo(8.4 * s, handY - 7 * s);
      ctx.fill();
    }
  }
  if (u.hitFlash > 0) {
    ctx.globalAlpha = u.hitFlash * 0.55;
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.ellipse(0, -18 * s, 6 * s, 9 * s, 0, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// decorative villagers / animals
export function drawDecor(ctx, d, time) {
  const x = d.sx, y = d.sy;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.ellipse(0, 0, d.type === 'chicken' ? 3.5 : 5, d.type === 'chicken' ? 2 : 2.6, 0, 0, 6.3);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fill();
  if (d.type === 'child') {
    const bob = d.moving ? Math.abs(Math.sin(time * 6 + d.dir)) * 1.6 : 0;
    ctx.translate(0, -bob);
    ctx.strokeStyle = '#3b2f22'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-1, -5); ctx.lineTo(-1.6, 0); ctx.moveTo(1, -5); ctx.lineTo(1.6, 0); ctx.stroke();
    ctx.fillStyle = d.dir % 2 > 1 ? '#8c5a9a' : '#4a6f9a';
    ctx.beginPath(); ctx.moveTo(-2.6, -4); ctx.lineTo(2.6, -4); ctx.lineTo(2, -10); ctx.lineTo(-2, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c98f63';
    ctx.beginPath(); ctx.arc(0, -12, 2.4, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath(); ctx.arc(0, -13, 2.4, Math.PI, 0); ctx.fill();
  } else if (d.type === 'chicken') {
    ctx.fillStyle = '#f2ead6';
    ctx.beginPath(); ctx.ellipse(0, -4, 4, 3, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -7, 1.8, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#d24a3a';
    ctx.beginPath(); ctx.arc(3, -8.4, 0.9, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#e8a33a';
    ctx.beginPath(); ctx.moveTo(4.6, -7); ctx.lineTo(6.4, -6.4); ctx.lineTo(4.6, -5.8); ctx.fill();
  } else if (d.type === 'goat') {
    ctx.fillStyle = '#9c8763';
    ctx.beginPath(); ctx.ellipse(0, -4, 4.6, 2.8, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#8a7550';
    ctx.beginPath(); ctx.arc(3.8, -6.4, 1.9, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#6b5a3c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-1.5, -2); ctx.lineTo(-1.5, 0); ctx.moveTo(1.5, -2); ctx.lineTo(1.5, 0); ctx.stroke();
  } else if (d.type === 'cart') {
    ctx.fillStyle = '#6b4a28';
    ctx.fillRect(-9, -8, 18, 6);
    ctx.fillStyle = '#4a3320';
    ctx.beginPath(); ctx.arc(-6, -1, 3.2, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -1, 3.2, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(-7, -11, 14, 3.5);
  } else if (d.type === 'tent') {
    // bedouin tent: dark goat-hair cloth on two poles, a rug at the door
    ctx.fillStyle = '#3c2f20';
    ctx.beginPath(); ctx.moveTo(-23, 0); ctx.lineTo(-2, -17); ctx.lineTo(20, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a472f';
    ctx.beginPath(); ctx.moveTo(-23, 0); ctx.lineTo(-2, -17); ctx.lineTo(-1, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#241a10'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-2, -17); ctx.lineTo(-2, 0); ctx.moveTo(9, -7.5); ctx.lineTo(9, 0); ctx.stroke();
    ctx.fillStyle = '#8c3a2a'; ctx.fillRect(3, -2.5, 13, 3);
    ctx.fillStyle = '#c9a24a'; ctx.fillRect(3, -2.5, 13, 0.9);
  } else if (d.type === 'ruin') {
    // broken wall stubs and a standing column, weathered pale stone
    ctx.fillStyle = '#c8b48c';
    ctx.fillRect(-16, -8, 11, 8);
    ctx.fillRect(-3, -14, 6.5, 14);
    ctx.fillRect(6, -6, 10, 6);
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fillRect(-16, -8, 11, 1.6); ctx.fillRect(-3, -14, 6.5, 1.6); ctx.fillRect(6, -6, 10, 1.6);
    ctx.fillStyle = 'rgba(50,40,28,.42)';
    ctx.fillRect(-16, -1.4, 11, 1.4); ctx.fillRect(-3, -1.4, 6.5, 1.4); ctx.fillRect(6, -1.4, 10, 1.4);
    ctx.fillStyle = '#cfc3ad';
    ctx.fillRect(13, -9, 3, 9);
  } else if (d.type === 'fire') {
    // logs first, then the shared flame renderer on top of them
    ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, -2); ctx.moveTo(-6, -2); ctx.lineTo(6, 1); ctx.stroke();
    drawFlames(ctx, 0, -1, time, { scale: 0.62, tongues: 4 });
  }
  ctx.restore();
}
