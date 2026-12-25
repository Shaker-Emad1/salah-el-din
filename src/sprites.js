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
const ART_PAL = { leather: '#6b4a28', leatherDark: '#4a3018', sand: '#e6cf9e', sandLight: '#f0e0b0', skin: '#c08a5e', skinDark: '#9a6a42', metal: '#b9bec6', metalDark: '#8b9099' };
// one accent per side so armies stay tellable apart without recolouring the whole figure
const SIDE_ACCENT = ['#2f6b4f', '#8c2f2f', '#9a6f1f', '#4b2f6b', '#1f5a7a'];

export function drawUnit(ctx, u, time) {
  const accent = SIDE_ACCENT[u.side] || SIDE_ACCENT[0];
  const x = u.sx, y = u.sy;
  const moving = u.state === 'move' || u.state === 'wander' || u.state === 'job' || u.state === 'build';
  const swing = Math.sin(u.anim * (moving ? 1 : 0.6));
  const bob = moving ? Math.abs(Math.sin(u.anim)) * 1.4 : Math.sin(time * 1.6 + u.id) * 0.5;
  const knight = u.type === 'knight';
  // scaled so the procedural figure matches the drawn height of the sprite sheets (~58px)
  const s = (knight ? 1.34 : u.type === 'peasant' ? 1.14 : 1.22) * 1.46;
  ctx.save();
  ctx.translate(x, y);
  // shadow
  ctx.beginPath(); ctx.ellipse(0, 0, 6.6 * s, 3.2 * s, 0, 0, 6.3);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
  ctx.translate(0, -bob);

  const bodyY = -13 * s;
  // legs
  ctx.strokeStyle = ART_PAL.leatherDark; ctx.lineWidth = 2.4 * s; ctx.lineCap = 'round';
  const legSwing = moving ? swing * 3 : 0;
  ctx.beginPath(); ctx.moveTo(-1.6 * s, bodyY + 6 * s); ctx.lineTo(-2.4 * s + legSwing, -0.6 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.6 * s, bodyY + 6 * s); ctx.lineTo(2.4 * s - legSwing, -0.6 * s); ctx.stroke();
  // torso (leather tunic, sand hem) matching the sheet palette
  ctx.fillStyle = ART_PAL.leather;
  ctx.beginPath();
  ctx.moveTo(-4 * s, bodyY + 6.5 * s); ctx.lineTo(4 * s, bodyY + 6.5 * s);
  ctx.lineTo(3.2 * s, bodyY - 1.5 * s); ctx.lineTo(-3.2 * s, bodyY - 1.5 * s);
  ctx.closePath(); ctx.fill();
  // side sash down the chest
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-1.5 * s, bodyY - 1.5 * s); ctx.lineTo(1.2 * s, bodyY - 1.5 * s);
  ctx.lineTo(2.6 * s, bodyY + 6.5 * s); ctx.lineTo(-0.2 * s, bodyY + 6.5 * s);
  ctx.closePath(); ctx.fill();
  // sand trim
  ctx.fillStyle = ART_PAL.sand; ctx.fillRect(-3.6 * s, bodyY + 4.2 * s, 7.2 * s, 1.5 * s);
  // head
  ctx.fillStyle = ART_PAL.skin;
  ctx.beginPath(); ctx.arc(0, bodyY - 4.2 * s, 3.1 * s, 0, 6.3); ctx.fill();
  // headgear
  if (u.type === 'peasant') {
    ctx.fillStyle = ART_PAL.sand;
    ctx.beginPath(); ctx.ellipse(0, bodyY - 5.6 * s, 3.6 * s, 1.9 * s, 0, Math.PI, 0); ctx.fill();
  } else if (knight) {
    // full helm, nasal bar and plume
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.arc(0, bodyY - 4.4 * s, 3.5 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(-3.5 * s, bodyY - 4.4 * s, 7 * s, 3.4 * s);
    ctx.fillStyle = ART_PAL.metalDark; ctx.fillRect(-0.5 * s, bodyY - 4.6 * s, 1 * s, 3.4 * s);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, bodyY - 7.6 * s);
    ctx.quadraticCurveTo(-3.6 * s - swing * 0.8 * s, bodyY - 9.4 * s, -5.2 * s - swing * 1.2 * s, bodyY - 5.6 * s);
    ctx.quadraticCurveTo(-2.6 * s, bodyY - 7.2 * s, 0, bodyY - 6.4 * s);
    ctx.closePath(); ctx.fill();
  } else {
    // conical helm with a sand cloth wrap
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.ellipse(0, bodyY - 4.6 * s, 3.3 * s, 2.7 * s, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = ART_PAL.sand;
    ctx.beginPath(); ctx.ellipse(0, bodyY - 5.4 * s, 3.5 * s, 1.2 * s, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.ellipse(-1 * s, bodyY - 5.2 * s, 1.3 * s, 0.9 * s, 0, 0, 6.3); ctx.fill();
  }
  // weapon arm
  if (knight) {
    // pauldrons
    ctx.fillStyle = ART_PAL.metal;
    ctx.beginPath(); ctx.ellipse(-3.6 * s, bodyY - 0.6 * s, 2.4 * s, 1.7 * s, -0.3, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3.6 * s, bodyY - 0.6 * s, 2.4 * s, 1.7 * s, 0.3, 0, 6.3); ctx.fill();
    // shield on the left arm
    ctx.fillStyle = ART_PAL.sand;
    ctx.beginPath();
    ctx.moveTo(-7.2 * s, bodyY - 1 * s); ctx.lineTo(-3.4 * s, bodyY - 1 * s);
    ctx.lineTo(-3.4 * s, bodyY + 5.6 * s); ctx.lineTo(-5.3 * s, bodyY + 7.6 * s);
    ctx.lineTo(-7.2 * s, bodyY + 5.6 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 1.1 * s; ctx.stroke();
    // sword raised on the right
    ctx.strokeStyle = ART_PAL.metalDark; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(3 * s, bodyY + 1 * s); ctx.lineTo(6.2 * s, bodyY - 1.4 * s); ctx.stroke();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 1.7 * s;
    const sw = swing * 1.6 * s;
    ctx.beginPath(); ctx.moveTo(6.2 * s, bodyY - 1.4 * s); ctx.lineTo(7.6 * s + sw, bodyY - 10.5 * s); ctx.stroke();
    ctx.strokeStyle = ART_PAL.leather; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(5.6 * s, bodyY - 1.6 * s); ctx.lineTo(7.4 * s, bodyY - 3.2 * s); ctx.stroke();
  } else if (u.type === 'spearman') {
    ctx.strokeStyle = ART_PAL.skinDark; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(3 * s, bodyY + 1 * s); ctx.lineTo(6.5 * s, bodyY - 2 * s); ctx.stroke();
    // spear
    ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.moveTo(5 * s, bodyY + 6 * s); ctx.lineTo(8 * s, bodyY - 14 * s); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(8 * s, bodyY - 14 * s); ctx.lineTo(6.6 * s, bodyY - 9 * s); ctx.lineTo(9.4 * s, bodyY - 9 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(8 * s, bodyY - 14 * s); ctx.lineTo(11 * s + swing, bodyY - 11 * s); ctx.lineTo(8 * s, bodyY - 9 * s); ctx.fill();
  } else if (u.type === 'archer') {
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 1.8 * s;
    ctx.beginPath(); ctx.arc(5 * s, bodyY, 5 * s, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,.7)'; ctx.lineWidth = 0.8 * s;
    ctx.beginPath(); ctx.moveTo(6.6 * s, bodyY - 4.4 * s); ctx.lineTo(6.6 * s, bodyY + 4.4 * s); ctx.stroke();
  } else {
    // peasant: tool / carrying sack
    if (u.carry) {
      ctx.fillStyle = u.carry.kind === 'wood' ? '#8a5a2b' : u.carry.kind === 'stone' ? '#9a9a9a' : '#d8b34a';
      ctx.beginPath(); ctx.ellipse(-4.5 * s, bodyY + 2 * s, 4 * s, 4.6 * s, 0.3, 0, 6.3); ctx.fill();
    } else {
      ctx.strokeStyle = '#6b4a28'; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(2.5 * s, bodyY + 2 * s); ctx.lineTo(5.5 * s, bodyY - 5 * s); ctx.stroke();
      ctx.fillStyle = '#b8b8b8';
      ctx.beginPath(); ctx.moveTo(4.6 * s, bodyY - 5 * s); ctx.lineTo(6.6 * s, bodyY - 6.5 * s); ctx.lineTo(6.2 * s, bodyY - 3.5 * s); ctx.fill();
    }
  }
  // hit flash
  if (u.hitFlash > 0) {
    ctx.globalAlpha = u.hitFlash * 0.6;
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.ellipse(0, bodyY + 2 * s, 7 * s, 9 * s, 0, 0, 6.3); ctx.fill();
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
    ctx.fillStyle = '#d9d2c2';
    ctx.beginPath(); ctx.ellipse(0, -5, 6, 3.6, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -8, 2.4, 0, 6.3); ctx.fill();
  } else if (d.type === 'cart') {
    ctx.fillStyle = '#6b4a28';
    ctx.fillRect(-9, -8, 18, 6);
    ctx.fillStyle = '#4a3320';
    ctx.beginPath(); ctx.arc(-6, -1, 3.2, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -1, 3.2, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(-7, -11, 14, 3.5);
  } else if (d.type === 'fire') {
    const f = Math.sin(time * 9) * 0.5 + Math.sin(time * 13.7) * 0.3;
    // glow
    const g = ctx.createRadialGradient(0, -6, 1, 0, -6, 34);
    g.addColorStop(0, 'rgba(255,170,60,.42)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, -6, 34, 0, 6.3); ctx.fill();
    // logs
    ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, -2); ctx.moveTo(-6, -2); ctx.lineTo(6, 1); ctx.stroke();
    // flames
    const flame = (h, col, w) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w, -2);
      ctx.quadraticCurveTo(-w * 0.6, -h * 0.6, 0 + f * 1.5, -h);
      ctx.quadraticCurveTo(w * 0.6, -h * 0.6, w, -2);
      ctx.closePath(); ctx.fill();
    };
    flame(20 + f * 4, '#e8862a', 7);
    flame(14 + f * 3, '#f5c04a', 4.6);
    flame(8 + f * 2, '#fff0b0', 2.6);
  }
  ctx.restore();
}
