// ---------------------------------------------------------------
// صلاح الدين - procedural isometric building art.
// Pixel by pixel: no gradients, no blur, no anti-aliased polygon edges.
// One sun, upper left. Blocks of stone are the unit of drawing, not pixels.
// ---------------------------------------------------------------
import { TILE_W, TILE_H } from './util.js';

export const PAL = {
  stoneLit: '#c08b57',
  stoneShade: '#855e59',
  stoneTop: '#d8a06a',
  sand: '#f8c282',
  dark: '#3a2418',
  court: '#6b4a35',
  shadow: 'rgba(60,34,12,.62)'
};

export const A = TILE_W / 2;   // 32: half width of one tile
export const B = TILE_H / 2;   // 16: half height of one tile

// deterministic per-block jitter, +-8 on each channel
function jit(x, y, s) {
  let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177 | 0;
  return ((n ^ (n >> 16)) & 0xffff) / 0xffff;
}

export function shade(hex, d) {
  let r, g, b;
  if (hex[0] === '#') {
    const v = parseInt(hex.slice(1), 16);
    r = (v >> 16) & 255; g = (v >> 8) & 255; b = v & 255;
  } else {
    const m = hex.match(/(\d+)\D+(\d+)\D+(\d+)/);
    r = +m[1]; g = +m[2]; b = +m[3];
  }
  return `rgb(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))})`;
}

// one masonry face: courses of `ch` px, blocks of `bw` px, running bond.
// every block gets its own flat tone; joints are one notch darker.
function stoneFace(ctx, x0, x1, topAt, hpx, base, faceId, seed, ch, bw) {
  const rows = Math.ceil(hpx / ch);
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (bw / 2);          // running bond: half block per course
    for (let x = x0; x <= x1; x++) {
      const bx = Math.floor((x + off) / bw);
      let j = Math.round((jit(bx, row, seed + faceId * 37) - 0.5) * 10);
      if (jit(bx, row, seed + faceId * 91) > 0.95) j -= 12;   // the odd worn stone
      let col = shade(base, j);
      const localY = (topAt(x) + row * ch) - 0;
      if (Math.abs(localY - Math.round(localY)) < 0.001) { /* keep integer edges */ }
      // block joint on the left edge of every block
      if (Math.floor((x + off) % bw) === 0) col = shade(base, j - 20);
      for (let y = row * ch; y < Math.min(hpx, (row + 1) * ch); y++) {
        ctx.fillStyle = y === row * ch ? shade(base, j - 26) : col;   // course line
        ctx.fillRect(x, Math.round(topAt(x)) - hpx + y, 1, 1);
      }
    }
  }
}

// flat diamond with block grain
function topFace(ctx, cx, cy, a, b, base, seed, bw = 9) {
  for (let y = -b; y <= b; y++) {
    const hw = Math.round(a * (1 - Math.abs(y) / b));
    for (let x = -hw; x <= hw; x++) {
      const j = Math.round((jit(Math.floor(x / bw), Math.floor(y / 4), seed) - 0.5) * 12);
      ctx.fillStyle = shade(base, j);
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

// the footprint swept down-right, hard edge, flat fill
export function castShadow(ctx, cx, cy, a, b, ox, oy) {
  ctx.fillStyle = 'rgba(60,30,15,.45)';
  ctx.beginPath();
  ctx.moveTo(cx - a, cy);
  ctx.lineTo(cx, cy + b);
  ctx.lineTo(cx + ox, cy + b + oy);
  ctx.lineTo(cx + a + ox, cy + oy);
  ctx.lineTo(cx + ox, cy - b + oy);
  ctx.lineTo(cx, cy - b);
  ctx.closePath();
  ctx.fill();
}

// an isometric box: lit left face, shaded right face, flat top
export function isoBox(ctx, cx, cy, a, b, hpx, o = {}) {
  const seed = o.seed || 7;
  const ch = o.courseH || 6;
  const bw = o.blockW || 11;
  const lit = o.lit || PAL.stoneLit;
  const shd = o.shade || PAL.stoneShade;
  const top = o.top || PAL.stoneTop;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));   // every face is drawn around 0,0
  stoneFace(ctx, -a, 0, x => (x + a) * (b / a), hpx, lit, 1, seed, ch, bw);
  stoneFace(ctx, 0, a, x => (a - x) * (b / a), hpx, shd, 2, seed, ch, bw);
  topFace(ctx, 0, -hpx, a, b, top, seed);
  ctx.restore();
}

// a merlon: a real little iso box, so its faces follow the same light and its
// sides line up with the wall instead of sticking out as loose bricks
export function merlon(ctx, cx, cy, a, b, hpx) {
  a = Math.round(a); b = Math.round(b);          // integer only: no soft edges
  // a flat cap: the top face is a wide, shallow rhombus, never a point
  isoBox(ctx, cx, cy, a, b, hpx, { seed: 23, courseH: hpx, blockW: a * 2 });
  ctx.fillStyle = 'rgba(60,34,14,.30)';          // contact shadow on the walk
  ctx.fillRect(cx - a, cy + b - 1, a * 2, 2);
}

// arched window: a shaft with a stepped arch, dark with a stone lintel
export function archWindow(ctx, x, y, w, h) {
  ctx.fillStyle = shade(PAL.stoneLit, -30);
  ctx.fillRect(x - 1, y - 1, w + 2, h + 1);
  ctx.fillStyle = PAL.dark;
  ctx.fillRect(x, y, w, h);
  ctx.fillRect(x + 1, y - 1, w - 2, 1);
  ctx.fillRect(x + (w >> 1) - 1, y - 2, 2, 1);
}

// dark opening with a hard edge
export function opening(ctx, x, y, w, h, kind = 'slit') {
  ctx.fillStyle = PAL.dark;
  ctx.fillRect(x, y, w, h);
  if (kind === 'arch') {
    ctx.fillRect(x + 1, y - 1, w - 2, 1);
    ctx.fillRect(x + 2, y - 2, w - 4, 1);
    ctx.fillStyle = shade(PAL.stoneLit, -26);  // stone surround
    ctx.fillRect(x - 1, y - 1, 1, h + 1);
    ctx.fillRect(x + w, y - 1, 1, h + 1);
    ctx.fillRect(x - 1, y - 1, w + 2, 1);
  }
}

// ---------------------------------------------------------------
// a tower: plinth, body, crown ring and a merlon walk on top.
// every dimension comes from the arguments so the same code builds the
// six building types later.
// ---------------------------------------------------------------
export function drawTower(ctx, cx, cy, o = {}) {
  const tw = o.w || 2, td = o.d || 2;
  const a = tw * A, b = td * B;
  const height = o.h || 104;
  const courses = o.courses || 17;
  const ch = Math.max(4, Math.round(height / Math.max(6, Math.round(height / 9))));
  const plinthH = ch + 1, plinthA = a + 9, plinthB = b + 5;
  const crownH = 14, crownA = a + 6, crownB = b + 3;
  const mh = 11;

  const topOfBody = -plinthH - height;
  const topOfCrown = topOfBody - crownH;

  ctx.save();
  ctx.translate(cx, cy);
  const shH = plinthH + height + crownH;
  castShadow(ctx, 0, 0, plinthA, plinthB, Math.round(shH * 0.40), Math.round(shH * 0.20));

  // plinth: wider than the body, one course, a shade darker
  isoBox(ctx, 0, 0, plinthA, plinthB, plinthH, {
    seed: 5, courseH: plinthH, blockW: 13,
    lit: shade(PAL.stoneLit, -16), shade: shade(PAL.stoneShade, -14), top: shade(PAL.stoneTop, -14)
  });
  // body
  isoBox(ctx, 0, -plinthH, a, b, height, { seed: 11, courseH: ch, blockW: 6 });
  // crown: a corbel ring 4px proud of the body
  isoBox(ctx, 0, topOfBody, crownA, crownB, crownH, {
    seed: 17, courseH: crownH, blockW: 9,
    lit: shade(PAL.stoneLit, 6), shade: shade(PAL.stoneShade, 4), top: PAL.stoneTop
  });
  // the courtyard floor: dark and sunk, so the top is not a lid
  topFace(ctx, 0, topOfCrown, crownA - 7, crownB - 5, shade(PAL.court, -14), 19, 7);
  topFace(ctx, 0, topOfCrown, crownA - 10, crownB - 7, PAL.court, 21, 7);
  {
    const ca = crownA - 8, cb = crownB - 5;
    ctx.fillStyle = shade(PAL.stoneShade, -30);
    for (let x = -ca; x <= 0; x++) {
      const y = topOfCrown - cb - x * (cb / ca);
      ctx.fillRect(x, Math.round(y), 1, 7);
    }
    for (let x = 0; x <= ca; x++) {
      const y = topOfCrown - cb + x * (cb / ca);
      ctx.fillRect(x, Math.round(y), 1, 7);
    }
  }

  // merlons: a computed ring. Each edge gets floor(len/pitch) merlons, the
  // first one exactly on the corner, so corners are full blocks and nothing
  // hangs over the edge.
  const ma = 5, mb = 2, pitch = 12, inset = 3;
  const ri = { a: crownA - inset, b: crownB - inset };
  const corners = [[0, topOfCrown - ri.b], [ri.a, topOfCrown], [0, topOfCrown + ri.b], [-ri.a, topOfCrown]];
  const ring = [corners[0], corners[1], corners[2], corners[3]];
  for (let e = 0; e < 4; e++) {
    const p0 = ring[e], p1 = ring[(e + 1) % 4];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const n = Math.max(1, Math.floor(len / pitch));
    for (let i = 0; i < n; i++) {
      const t = i / n;                        // start on the corner, never duplicate it
      merlon(ctx, Math.round(p0[0] + (p1[0] - p0[0]) * t), Math.round(p0[1] + (p1[1] - p0[1]) * t), ma, mb, 7);
    }
  }

  // door and arrow slits on the lit face
  const doorW = 13, doorH = 26;
  opening(ctx, Math.round(-a * 0.46), -doorH, doorW, doorH, 'arch');
  archWindow(ctx, Math.round(-a * 0.70), topOfBody + 12, 4, 12);
  archWindow(ctx, Math.round(-a * 0.26), topOfBody + 16, 4, 12);
  archWindow(ctx, Math.round(a * 0.34), topOfBody + 20, 4, 12);
  ctx.restore();
}

// ---------------------------------------------------------------
// the rest of the village, built from the same pieces
// ---------------------------------------------------------------

// a half dome: rows of a circle, lit on the left, shaded on the right
export function dome(ctx, cx, cy, r, h) {
  for (let y = 0; y <= h; y++) {
    const k = 1 - y / h;
    const hw = Math.round(r * Math.sqrt(Math.max(0, 1 - k * k)));
    for (let x = -hw; x <= hw; x++) {
      ctx.fillStyle = x < -hw * 0.25 ? PAL.stoneTop : (x > hw * 0.25 ? PAL.stoneShade : PAL.stoneLit);
      ctx.fillRect(cx + x, cy - y, 1, 1);
    }
  }
  ctx.fillStyle = shade(PAL.stoneLit, -28);
  ctx.fillRect(cx - 1, cy - h - 3, 2, 3);
}

// village house: a squat stone box, fine masonry, a straw mat roof.
// the footprint is inset a little inside the tile so a row of houses reads as
// huts with gaps between them, not as one long wall.
export function drawHouse(ctx, cx, cy, o = {}) {
  const inset = o.inset === undefined ? 0.80 : o.inset;
  const a = Math.round((o.w || 2) * A * inset);
  const b = Math.round((o.d || 2) * B * inset);
  const height = o.h || 30;
  const plinthH = 5, plinthA = a + 4, plinthB = b + 2;
  const shH = plinthH + height + 12;
  ctx.save();
  ctx.translate(cx, cy);
  castShadow(ctx, 0, 0, plinthA + 2, plinthB + 2, Math.round(shH * 0.50), Math.round(shH * 0.25));
  // plinth: one course of darker stone, so the box sits in the sand
  isoBox(ctx, 0, 0, plinthA, plinthB, plinthH, {
    seed: 31, courseH: 5, blockW: 7,
    lit: shade(PAL.stoneLit, -18), shade: shade(PAL.stoneShade, -16), top: shade(PAL.stoneTop, -16)
  });
  // body: fine courses, three-pixel blocks, a touch darker than the crown so
  // the roof lip has something to sit on
  isoBox(ctx, 0, -plinthH, a, b, height, {
    seed: 33, courseH: 3, blockW: 3,
    lit: shade(PAL.stoneLit, -6), shade: shade(PAL.stoneShade, -4), top: PAL.stoneTop
  });
  // door on the lit face with a pale stone surround, one small window above
  opening(ctx, -Math.round(a * 0.40), -plinthH - 1, 9, 17, 'arch');
  archWindow(ctx, Math.round(a * 0.10), -plinthH - height + 9, 4, 8);
  // eave: a two-pixel lip of stone proud of the body, with the roof's shade
  // dropped straight under it, so the roof reads as an overhang, not a lid
  const eaveA = a + 4, eaveB = b + 2;
  isoBox(ctx, 0, -plinthH - height, eaveA, eaveB, 3, {
    seed: 39, courseH: 3, blockW: 7,
    lit: shade(PAL.stoneLit, 8), shade: shade(PAL.stoneShade, 6), top: PAL.stoneTop
  });
  {
    const y0 = -plinthH - height + 3;
    ctx.fillStyle = 'rgba(58,32,14,.30)';
    for (let x = -a; x <= 0; x++) {
      const y = y0 + Math.round((x + a) * (b / a));
      ctx.fillRect(x, y, 1, 4);
    }
    for (let x = 0; x <= a; x++) {
      const y = y0 + Math.round((a - x) * (b / a));
      ctx.fillRect(x, y, 1, 4);
    }
  }
  // straw roof: a slab two pixels proud, then the mat itself
  const top = -plinthH - height - 3;
  const straw = o.straw || '#cf9f63';
  topFace(ctx, 0, top - 1, eaveA + 1, eaveB + 1, shade(straw, -24), 35, 6);
  topFace(ctx, 0, top - 3, eaveA - 2, eaveB - 1, straw, 37, 6);
  // straw: a dither of short strokes, never a grid
  for (let i = 0; i < 46; i++) {
    const u = jit(i, 3, 91) - 0.5, v = jit(i, 7, 97) - 0.5;
    const x = Math.round(u * 2 * a * 0.86), y = Math.round(v * 2 * b * 0.86);
    if (Math.abs(x) / a + Math.abs(y) / b > 0.94) continue;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(126,84,40,.38)' : 'rgba(255,236,190,.30)';
    ctx.fillRect(x, top - 3 + y, 2 + (i & 1), 1);
  }
  ctx.restore();
}

// one repeating wall piece: a stone run with merlons on top
export function drawWall(ctx, cx, cy, o = {}) {
  const tw = o.w || 1, td = o.d || 1, height = o.h || 34;
  const a = tw * A, b = td * B;
  const ch = 5;
  ctx.save();
  ctx.translate(cx, cy);
  castShadow(ctx, 0, 0, a, b, Math.round(height * 0.42), Math.round(height * 0.21));
  isoBox(ctx, 0, 0, a, b, height, { seed: 41, courseH: ch, blockW: 6 });
  const top = -height;
  const n = Math.max(2, tw * 2);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    merlon(ctx, Math.round(-a + t * a) - 5, Math.round(top + t * b), 5, 2, 7);
    merlon(ctx, Math.round(t * a) - 5, Math.round(top + b - t * b), 5, 2, 7);
  }
  ctx.restore();
}

// gatehouse: two short towers with a dark arch between them
export function drawGate(ctx, cx, cy, o = {}) {
  const tw = o.w || 3, td = o.d || 2, height = o.h || 58;
  const a = tw * A, b = td * B;
  const ch = 5;
  ctx.save();
  ctx.translate(cx, cy);
  castShadow(ctx, 0, 0, a + 6, b + 3, Math.round(height * 0.38), Math.round(height * 0.19));
  isoBox(ctx, 0, 0, a + 6, b + 3, ch, {
    seed: 51, courseH: ch, blockW: 9,
    lit: shade(PAL.stoneLit, -14), shade: shade(PAL.stoneShade, -12), top: shade(PAL.stoneTop, -12)
  });
  isoBox(ctx, 0, -ch, a, b, height, { seed: 53, courseH: ch, blockW: 6 });
  for (const side of [-1, 1]) {
    const tx = side * Math.round(a * 0.52);
    isoBox(ctx, tx, -ch, Math.round(a * 0.34), Math.round(b * 0.75), height + 14, { seed: 55 + side, courseH: ch, blockW: 6 });
    for (let i = 0; i < 2; i++) {
      merlon(ctx, tx - Math.round(a * 0.34) + i * Math.round(a * 0.34), -ch - height - 14 + Math.round(b * 0.4), 5, 2, 7);
    }
  }
  const gw = Math.round(a * 0.52), gh = Math.round(height * 0.62);
  ctx.fillStyle = PAL.dark;
  ctx.fillRect(-gw, -gh, gw * 2, gh);
  ctx.fillRect(-gw + 3, -gh - 3, gw * 2 - 6, 3);
  ctx.fillRect(-gw + 7, -gh - 6, gw * 2 - 14, 3);
  ctx.fillStyle = shade(PAL.stoneLit, -20);
  ctx.fillRect(-gw - 2, -gh - 2, 2, gh + 2);
  ctx.fillRect(gw, -gh - 2, 2, gh + 2);
  ctx.restore();
}

// storehouse / market: a long stone box with a thatched roof, a dome at the
// back corner, a straw awning over the door and a pair of water jars, so it
// speaks the same language as the painted village next to it.
export function drawStore(ctx, cx, cy, o = {}) {
  const inset = o.inset === undefined ? 0.86 : o.inset;
  const a = Math.round((o.w || 3) * A * inset);
  const b = Math.round((o.d || 2) * B * inset);
  const height = o.h || 30;
  const straw = o.straw || '#cf9f63';
  const plinthH = 5, plinthA = a + 4, plinthB = b + 2;
  const shH = plinthH + height + 18;
  ctx.save();
  ctx.translate(cx, cy);
  castShadow(ctx, 0, 0, plinthA + 2, plinthB + 2, Math.round(shH * 0.50), Math.round(shH * 0.25));
  // plinth
  isoBox(ctx, 0, 0, plinthA, plinthB, plinthH, {
    seed: 61, courseH: 5, blockW: 7,
    lit: shade(PAL.stoneLit, -18), shade: shade(PAL.stoneShade, -16), top: shade(PAL.stoneTop, -16)
  });
  // body: fine courses
  isoBox(ctx, 0, -plinthH, a, b, height, {
    seed: 63, courseH: 3, blockW: 3,
    lit: shade(PAL.stoneLit, -6), shade: shade(PAL.stoneShade, -4), top: PAL.stoneTop
  });
  // eave, then the shade it throws on the wall
  const eaveA = a + 4, eaveB = b + 2;
  isoBox(ctx, 0, -plinthH - height, eaveA, eaveB, 3, {
    seed: 69, courseH: 3, blockW: 7,
    lit: shade(PAL.stoneLit, 8), shade: shade(PAL.stoneShade, 6), top: PAL.stoneTop
  });
  {
    const y0 = -plinthH - height + 3;
    ctx.fillStyle = 'rgba(58,32,14,.30)';
    for (let x = -a; x <= 0; x++) ctx.fillRect(x, y0 + Math.round((x + a) * (b / a)), 1, 4);
    for (let x = 0; x <= a; x++) ctx.fillRect(x, y0 + Math.round((a - x) * (b / a)), 1, 4);
  }
  // thatched roof
  const top = -plinthH - height - 3;
  topFace(ctx, 0, top - 1, eaveA + 1, eaveB + 1, shade(straw, -24), 71, 6);
  topFace(ctx, 0, top - 3, eaveA - 2, eaveB - 1, straw, 73, 6);
  for (let i = 0; i < 40; i++) {
    const u = jit(i, 5, 41) - 0.5, v = jit(i, 9, 43) - 0.5;
    const x = Math.round(u * 2 * a * 0.84), y = Math.round(v * 2 * b * 0.84);
    if (Math.abs(x) / a + Math.abs(y) / b > 0.94) continue;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(126,84,40,.38)' : 'rgba(255,236,190,.28)';
    ctx.fillRect(x, top - 3 + y, 2 + (i & 1), 1);
  }
  // door and one window, both sat on their face's slope so neither floats
  const doorH = 21, doorX = -Math.round(a * 0.58);
  opening(ctx, doorX, Math.round((doorX + a) * (b / a)) - plinthH - doorH, 12, doorH, 'arch');
  const winX = Math.round(a * 0.34);
  archWindow(ctx, winX, Math.round((a - winX) * (b / a)) - plinthH - height + 7, 4, 9);
  ctx.restore();
}

// chapel: a small body with a dome and a finial
export function drawChapel(ctx, cx, cy, o = {}) {
  const tw = o.w || 2, td = o.d || 2, height = o.h || 34;
  const a = tw * A, b = td * B;
  const ch = 5;
  ctx.save();
  ctx.translate(cx, cy);
  castShadow(ctx, 0, 0, a + 5, b + 3, Math.round((height + ch) * 0.36), Math.round((height + ch) * 0.18));
  isoBox(ctx, 0, 0, a + 5, b + 3, ch, {
    seed: 71, courseH: ch, blockW: 9,
    lit: shade(PAL.stoneLit, -14), shade: shade(PAL.stoneShade, -12), top: shade(PAL.stoneTop, -12)
  });
  isoBox(ctx, 0, -ch, a, b, height, { seed: 73, courseH: ch, blockW: 6 });
  topFace(ctx, 0, -ch - height, a, b, PAL.stoneTop, 75, 7);
  dome(ctx, 0, -ch - height - 2, Math.round(a * 0.52), Math.round(a * 0.44));
  opening(ctx, Math.round(-a * 0.22), -20, 11, 20, 'arch');
  ctx.restore();
}

// dispatch for the game: draw a building from the procedural set
export function drawProceduralBuilding(ctx, type, cx, cy, size) {
  switch (type) {
    case 'house': case 'woodcutter': case 'quarry': case 'mill':
      drawHouse(ctx, cx, cy, { w: size, d: size, h: 24 + size * 2, inset: 0.72 }); return true;
    case 'farm':
      drawHouse(ctx, cx, cy, { w: size, d: size, h: 22 + size * 2, inset: 0.62, straw: '#d8ab6e' }); return true;
    case 'storage': case 'market': case 'barracks':
      drawStore(ctx, cx, cy, { w: size, d: size, h: 28 + size * 2 }); return true;
    case 'chapel':
      drawChapel(ctx, cx, cy, { w: size, d: size, h: 32 }); return true;
    case 'wall':
      drawWall(ctx, cx, cy, { w: 1, d: 1, h: 34 }); return true;
    case 'gate':
      drawGate(ctx, cx, cy, { w: size, d: size, h: 56 }); return true;
    case 'tower':
      drawTower(ctx, cx, cy, { w: size, d: size, h: 70, courses: 12 }); return true;
    default:
      return false;
  }
}
