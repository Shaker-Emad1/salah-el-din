// ---------------------------------------------------------------
// صلاح الدين - shared helpers: isometric math, rng, noise, assets
// ---------------------------------------------------------------

export const TILE_W = 64;
export const TILE_H = 32;
export const HW = TILE_W / 2;
export const HH = TILE_H / 2;

export function isoToScreen(gx, gy) {
  return { x: (gx - gy) * HW, y: (gx + gy) * HH };
}
export function screenToIso(x, y) {
  const a = x / HW, b = y / HH;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => t * t * (3 - 2 * t);
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
};

// deterministic rng (mulberry32)
export class RNG {
  constructor(seed = 1) { this.s = seed >>> 0; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
}

// cheap 2D value noise, good enough for terrain scatter
function hash2(x, y, seed) {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = smoothstep(xf), v = smoothstep(yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, seed = 0, oct = 3) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += noise2(x * f, y * f, seed + i * 91) * amp;
    norm += amp; amp *= 0.5; f *= 2;
  }
  return s / norm;
}

export const fmt = (n) => {
  n = Math.floor(n);
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
};

export function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('img ' + src));
    img.src = src;
  });
}

// ---- asset bundle (textures are generated placeholders, swappable) ----
export const Assets = {
  tex: {},           // {grass, dirt, stone, roof, water}
  pat: {},           // canvas patterns for terrain
  ready: false,
  async load(onProgress) {
    const names = ['grass', 'dirt', 'stone', 'roof', 'water'];
    const out = {};
    let done = 0;
    await Promise.all(names.map(async (n) => {
      try { out[n] = await loadImage(`assets/tex_${n}.jpg`); }
      catch (e) { out[n] = null; }
      done++; onProgress && onProgress(done / names.length);
    }));
    this.tex = out;
    this.ready = true;
    return out;
  },
  // build a repeating pattern sized so one tile looks natural
  makePatterns(ctx) {
    this.tileCanvas = {};
    const sizes = { grass: 340, dirt: 300, stone: 220, roof: 180, water: 260 };
    for (const k in this.tex) {
      const img = this.tex[k];
      if (!img) continue;
      const s = sizes[k] || 192;
      const c = document.createElement('canvas');
      c.width = c.height = s;
      const cc = c.getContext('2d');
      cc.drawImage(img, 0, 0, s, s);
      this.tileCanvas[k] = c;
      this.pat[k] = ctx.createPattern(c, 'repeat');
    }
  }
};
