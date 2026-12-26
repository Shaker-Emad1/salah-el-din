// ---------------------------------------------------------------
// صلاح الدين - game simulation: map, buildings, units, economy,
// combat, AI. No rendering here.
// ---------------------------------------------------------------
import { RNG, fbm, clamp, dist, dist2, TILE_W, TILE_H } from './util.js';


// the knight is withheld until it has a sprite sheet
export const TRAINABLE = ['spearman', 'archer'];
export const T = { GRASS: 0, DIRT: 1, SAND: 2, WATER: 3, TREE: 4, ROCK: 5, BUSH: 6 };
const BLOCK_TERRAIN = { 3: 1, 4: 1, 5: 1 };

export const BUILDINGS = {
  keep:       { name: 'القلعة', size: 5, hp: 6000, cost: {}, cat: 'castle', courtyard: true, desc: 'قلعة بسور وأبراج وفناء جوّاها، لو وقعت خسرت.' },
  house:      { name: 'البيت', size: 2, hp: 400, cost: { wood: 10, stone: 5 }, cat: 'home', pop: 6, gold: 0.10, build: 8, desc: 'سكان أكتر وضريبة ذهب' },
  farm:       { name: 'المزرعة', fem: true, size: 3, hp: 320, cost: { wood: 15 }, cat: 'eco', jobs: 2, jobKind: 'field', build: 9, desc: 'فلاحين بيزرعوا الأكل' },
  woodcutter: { name: 'الحطاب', size: 2, hp: 260, cost: { wood: 10 }, cat: 'eco', jobs: 1, jobKind: 'tree', build: 7, desc: 'بيقطع الشجر ويجيب خشب' },
  quarry:     { name: 'المحجر', size: 2, hp: 300, cost: { wood: 20 }, cat: 'eco', jobs: 1, jobKind: 'rock', build: 9, desc: 'بيستخرج الحجر من الصخر' },
  market:     { name: 'السوق', size: 2, hp: 360, cost: { wood: 25 }, cat: 'eco', gold: 0.45, build: 10, desc: 'بيجيب ذهب أكتر من البيوت' },
  storage:    { name: 'المخزن', size: 2, hp: 380, cost: { wood: 20, stone: 10 }, cat: 'home', pop: 4, gold: 0.06, build: 9, desc: 'بيوسّع السكان ويحفظ الغلال' },
  mill:       { name: 'الطاحونة', fem: true, size: 2, hp: 300, cost: { wood: 18, stone: 8 }, cat: 'eco', food: 0.16, build: 8, desc: 'بتطحن الغلال وتزوّد الأكل لوحده' },
  ironmine:   { name: 'منجم الحديد', size: 2, hp: 340, cost: { wood: 24, stone: 12 }, cat: 'eco', iron: 0.14, build: 10, desc: 'بيطلع حديد من باطن الأرض' },
  pitchworks: { name: 'بير القار', size: 2, hp: 300, cost: { wood: 20, stone: 6 }, cat: 'eco', pitch: 0.12, build: 9, desc: 'بيستخرج القار الأسود من الأرض' },
  barracks:   { name: 'الثكنة', fem: true, size: 3, hp: 700, cost: { wood: 30, stone: 20 }, cat: 'mil', build: 14, desc: 'بتدرّب الجنود' },
  blacksmith: { name: 'الحداد', size: 2, hp: 420, cost: { wood: 20, stone: 15 }, cat: 'mil', forge: 0.34, build: 11, desc: 'بيصهر الحديد ويطلع سلاح: كل حديدة وخشبة سلاح، وكل سلاح بيروح لجندي جديد' },
  drill:      { name: 'ميدان التدريب', size: 3, hp: 380, cost: { wood: 22, stone: 10 }, cat: 'mil', drill: 0.2, build: 10, desc: 'التدريب بيخلص أسرع ٢٠٪' },
  tower:      { name: 'البرج', size: 2, hp: 550, cost: { wood: 10, stone: 25 }, cat: 'def', range: 6.6, dmg: 7, rate: 1.3, build: 10, desc: 'بيرمي سهام على الأعداء' },
  wall:       { name: 'السور', size: 1, hp: 500, cost: { stone: 6 }, cat: 'def', build: 2.5, desc: 'بيسد الطريق على العدو' },
  gate:       { name: 'البوابة', fem: true, size: 2, hp: 700, cost: { wood: 10, stone: 20 }, cat: 'def', build: 6, desc: 'سور بيعدي منه جيشك' },
  pitchditch: { name: 'خندق القار', size: 1, hp: 200, cost: { wood: 6, pitch: 10 }, cat: 'def', build: 3, ditch: true, passable: true, burn: 12, burnDmg: 16, refill: 8, desc: 'خندق مليان قار: ولّعه والعساكر اللي تعدّي عليه بتحترق' }
};

// inside the castle footprint: 1 = wall, 0 = open yard.
// a 5x5 keep: one tile of curtain wall all round, a 2-tile gatehouse in the
// middle of the front-right wall, and the yard open so armies can march out.
const castleMask = (lx, ly, s) => {
  const gate = lx === s - 1 && (ly === (s >> 1) - 1 || ly === (s >> 1));
  if (gate) return false;
  return lx === 0 || ly === 0 || lx === s - 1 || ly === s - 1;
};
BUILDINGS.keep.blockMask = castleMask;

export const UNITS = {
  peasant: { name: 'الفلاح', hp: 26, speed: 1.55, dmg: 2, range: 0.9, rate: 1.2, pop: 1, cost: {} },
  spearman:{ name: 'حامل الرمح', hp: 78, speed: 1.45, dmg: 9, range: 1.15, rate: 1.15, pop: 1, cost: { gold: 12, food: 6, wood: 5 }, time: 7, aggro: 7 },
  archer:  { name: 'الرامي', hp: 52, speed: 1.5, dmg: 7, range: 5.4, rate: 1.6, pop: 1, cost: { gold: 14, food: 6, wood: 10 }, time: 8, aggro: 6.5, ranged: true },
  knight:  { name: 'الفارس', hp: 150, speed: 1.95, dmg: 17, range: 1.2, rate: 1.05, pop: 2, cost: { gold: 34, food: 14, stone: 12 }, time: 14, aggro: 8 }
};

const KIND_TERRAIN = { tree: T.TREE, rock: T.ROCK, bush: T.BUSH };
const KIND_RES = { tree: 'wood', rock: 'stone', bush: 'food', field: 'food' };

let uid = 1;

// five kingdoms: player south-west, four rival kings around the map
export const BASES = [[5, 42], [44, 5], [44, 42], [5, 5], [42, 25]];

export class Game {
  constructor(opts = {}) {
    this.w = 144; this.h = 144;
    this.seed = opts.seed || 20261225;
    this.events = [];
    this.onEvent = null;
    this.time = 0;
    this.speed = 1;
    this.over = null; // 'win' | 'lose'
    this.reset();
  }

  emit(type, data) { if (this.onEvent) this.onEvent(type, data); else this.events.push({ type, data }); }
  sfx(name, x, y) { if (this.onSfx) this.onSfx(name, x, y); }

  reset() {
    const W = this.w, H = this.h;
    this.terrain = new Uint8Array(W * H);
    this.amount = new Uint16Array(W * H);
    this.variant = new Float32Array(W * H);
    this.terrainVersion = 0;
    this.blocked = new Uint8Array(W * H);
    this.bIndex = new Int32Array(W * H).fill(-1);
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.particles = [];
    this.floats = [];
    this.decor = [];
    this.time = 0;
    this.over = null;
    this.mySide = 0;          // the kingdom this phone plays
    this.humanSides = [0];    // sides a person controls (the AI leaves them alone)
    // five kingdoms on one map: the player and four rival kings
    this.sides = [
      { id: 0, name: 'بيتك', col: '#8fc46a', res: { wood: 260, stone: 160, food: 240, gold: 180, iron: 40, pitch: 30 }, popCap: 4, wave: 0, aiTimer: 0, attackTimer: 55 },
      { id: 1, name: 'ملك الشمال', col: '#e06a5a', res: { wood: 300, stone: 200, food: 260, gold: 200, iron: 40, pitch: 30 }, popCap: 4, wave: 0, aiTimer: 0, attackTimer: 150 },
      { id: 2, name: 'ملك الشرق', col: '#d9a441', res: { wood: 300, stone: 200, food: 260, gold: 200, iron: 40, pitch: 30 }, popCap: 4, wave: 0, aiTimer: 0, attackTimer: 170 },
      { id: 3, name: 'ملك الجنوب', col: '#9a6ad0', res: { wood: 300, stone: 200, food: 260, gold: 200, iron: 40, pitch: 30 }, popCap: 4, wave: 0, aiTimer: 0, attackTimer: 190 },
      { id: 4, name: 'ملك البحر', col: '#4aa3c9', res: { wood: 300, stone: 200, food: 260, gold: 200, iron: 40, pitch: 30 }, popCap: 4, wave: 0, aiTimer: 0, attackTimer: 210 }
    ];
    for (const s of this.sides) { s.arms = 0; s.forgeT = 0; }
    this.generate();
    this.spawnStart();
    this.rebuildBlocked();
  }

  // ---------------- save / load ----------------
  // everything the player can change, small enough for localStorage: the map
  // itself comes back from the seed, so only the things built on it are stored
  saveState() {
    return {
      seed: this.seed, time: Math.round(this.time * 10) / 10, mySide: this.mySide,
      sides: this.sides.map((s) => ({
        res: { wood: s.res.wood, stone: s.res.stone, food: s.res.food, gold: s.res.gold, iron: s.res.iron || 0, pitch: s.res.pitch || 0 },
        arms: s.arms || 0, popCap: s.popCap, attackTimer: s.attackTimer
      })),
      buildings: this.buildings.map((b) => [b.type, b.gx, b.gy, b.side, Math.round(b.hp), b.done ? 1 : 0, b.spent ? 1 : 0]),
      units: this.units.filter((u) => !u.dead).map((u) => [u.type, u.side, Math.round(u.x * 100) / 100, Math.round(u.y * 100) / 100, Math.round(u.hp), u.armed ? 1 : 0])
    };
  }

  loadState(st) {
    if (!st || !st.buildings) return false;
    this.seed = st.seed || this.seed;
    this.reset();
    this.time = st.time || 0;
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.particles = [];
    this.rebuildBlocked();
    for (const a of st.buildings) {
      const b = this.addBuilding(a[0], a[1], a[2], a[3], !!a[5]);
      b.hp = a[4] || b.hp;
      b.spent = !!a[6];
    }
    for (const a of st.units) {
      const u = this.spawnUnit(a[0], a[1], Math.floor(a[2]), Math.floor(a[3]));
      u.x = a[2]; u.y = a[3]; u.hp = a[4] || u.hp; u.armed = !!a[5];
    }
    for (let i = 0; i < this.sides.length; i++) {
      const ss = (st.sides || [])[i];
      if (!ss) continue;
      Object.assign(this.sides[i].res, ss.res || {});
      this.sides[i].arms = ss.arms || 0;
      if (ss.popCap) this.sides[i].popCap = ss.popCap;
      if (ss.attackTimer) this.sides[i].attackTimer = ss.attackTimer;
    }
    this.recalcPop();
    this.rebuildBlocked();
    this.over = null;
    return true;
  }

  // ---------------- map ----------------
  generate() {
    const { w: W, h: H } = this;
    const rng = new RNG(this.seed);
    const cx = W / 2;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        // big slow noise for meadows / dry patches
        const n = fbm(x * 0.09, y * 0.09, this.seed, 4);
        const m = fbm(x * 0.21 + 40, y * 0.21 + 40, this.seed + 7, 3);
        let t = T.GRASS;
        if (n > 0.63) t = T.SAND;
        else if (m > 0.66) t = T.DIRT;
        this.terrain[i] = t;
        this.variant[i] = rng.next();
      }
    }
    // winding river across the map (diagonal) + banks
    let rx = 6;
    this.riverRx = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      rx += (rng.next() - 0.42) * 1.5 + Math.sin(y * 0.19) * 0.55 + Math.cos(y * 0.07) * 0.4;
      rx = clamp(rx, 17, W - 17);
      // a channel needs width to read as water in an isometric view:
      // three tiles minimum, five where the river slows and spreads
      this.riverRx[y] = rx;
      const half = fbm(y * 0.15, 3, this.seed + 3, 2) > 0.54 ? 2 : 1;
      for (let k = -half - 1; k <= half + 1; k++) {
        const x = Math.round(rx + k);
        if (x < 0 || x >= W) continue;
        const i = y * W + x;
        this.terrain[i] = Math.abs(k) > half ? T.SAND : T.WATER;
      }
    }
    // wobbly banks: bite in and out of the water so no coast is a ruled line
    for (let pass = 0; pass < 2; pass++) {
      const cur = this.terrain.slice();
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x;
          const n = fbm(x * 0.27 + pass * 17, y * 0.27, this.seed + 31 + pass, 3);
          if (cur[i] === T.WATER) {
            if (n > 0.62) this.terrain[i] = T.SAND;
          } else if (cur[i] === T.SAND || cur[i] === T.GRASS) {
            let wet = 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              if (cur[(y + dy) * W + x + dx] === T.WATER) wet++;
            }
            if (wet > 0 && n < 0.36) this.terrain[i] = T.WATER;
          }
        }
      }
    }
    // stitch the river: every row must overlap the row above it, otherwise the
    // channel breaks into separate ponds when it wanders sideways
    {
      let prev = null;
      for (let y = 0; y < H; y++) {
        let lo = -1, hi = -1;
        for (let x = 0; x < W; x++) {
          if (this.terrain[y * W + x] === T.WATER) { if (lo < 0) lo = x; hi = x; }
        }
        if (lo < 0) { prev = null; continue; }
        if (prev) {
          if (lo > prev.hi) for (let x = prev.hi; x <= lo; x++) this.terrain[y * W + x] = T.WATER;
          else if (hi < prev.lo) for (let x = hi; x <= prev.lo; x++) this.terrain[y * W + x] = T.WATER;
        }
        prev = { lo, hi };
      }
    }

    // drop stray water tiles that touch nothing: they read as errors on the sand
    // fords: guaranteed crossings so armies can reach the other side
    for (const frac of [0.3, 0.62, 0.86]) {
      const fy = Math.floor(H * frac);
      for (let x = 0; x < W; x++) {
        const i = fy * W + x;
        if (this.terrain[i] === T.WATER) this.terrain[i] = T.SAND;
      }
    }

    // keep river away from both base areas
    const clearBase = (bx, by, r) => {
      for (let y = by - r - 3; y <= by + r + 3; y++) for (let x = bx - r - 3; x <= bx + r + 3; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x;
        if (this.terrain[i] !== T.WATER && this.terrain[i] !== T.SAND) continue;
        // ragged edge: a square clearing reads as a painted rectangle on the ground
        const d = Math.hypot(x - bx, y - by);
        const edge = r * (0.72 + 0.42 * fbm(x * 0.31, y * 0.31, 17, 3));
        if (d > edge) continue;
        this.terrain[i] = T.GRASS;
      }
    };
    // five kingdoms: the player's village sits on the riverbank so the water is
    // part of the view he opens the game to, the four rivals hold the far corners
    const rxHome = Math.round(this.riverRx[Math.min(H - 1, Math.round(H * 0.78))]);
    this.bases = [
      [clamp(rxHome - 9, 3, W - 14), Math.round(H * 0.78)],
      [W - 12, 5],
      [W - 12, H - 12],
      [4, 5],
      [W - 13, Math.round(H * 0.45)]
    ];
    for (const [bx, by] of this.bases) clearBase(bx + 2, by + 2, 7);
    // the castle has to stand on dry land with room to walk round it: no river
    // or sea inside or right against its footprint
    {
      const [pbx, pby] = this.bases[0];
      for (let y = pby - 8; y <= pby + 16; y++) for (let x = pbx - 8; x <= pbx + 16; x++) {
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const i = y * W + x;
        if (this.terrain[i] === T.WATER) this.terrain[i] = T.SAND;
      }
    }

    // flood fill the water: any pond smaller than a real channel becomes sand,
    // so no single teal tile ever floats alone in the desert
    {
      const seen = new Uint8Array(W * H);
      for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
        const i0 = y0 * W + x0;
        if (seen[i0] || this.terrain[i0] !== T.WATER) continue;
        const stack = [i0], region = [];
        seen[i0] = 1;
        while (stack.length) {
          const i = stack.pop(); region.push(i);
          const x = i % W, y = (i - x) / W;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const ni = ny * W + nx;
            if (seen[ni] || this.terrain[ni] !== T.WATER) continue;
            seen[ni] = 1; stack.push(ni);
          }
        }
        if (region.length < 20) for (const i of region) this.terrain[i] = T.SAND;
      }
    }


    // ---- land biomes: the same sand in several tones, blended at the seams ----
    this.bioT = new Float32Array(W * H);
    this.bioG = new Float32Array(W * H);          // 0..1 greenness (moisture near water)
    this.waterDist = new Int16Array(W * H).fill(999);
    {
      const q = [];
      for (let i = 0; i < W * H; i++) if (this.terrain[i] === T.WATER) { this.waterDist[i] = 0; q.push(i); }
      for (let h = 0; h < q.length; h++) {
        const i = q[h], x = i % W, y = (i - x) / W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (this.waterDist[ni] > this.waterDist[i] + 1) { this.waterDist[ni] = this.waterDist[i] + 1; q.push(ni); }
        }
      }
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (this.terrain[i] === T.WATER) { this.bioT[i] = -1; continue; }
          const n = fbm(x * 0.023, y * 0.023, this.seed + 11, 4);
          const m2 = fbm(x * 0.052 + 30, y * 0.052, this.seed + 17, 3);
          let b3 = 2.15 + (n - 0.5) * 8.8 + (m2 - 0.5) * 1.2;   // big regions, medium wobble
          const d = this.waterDist[i];
          // wet sand: strongest on the first land tiles, gone by the fourth
          this.bioG[i] = clamp((4 - d) / 3.2, 0, 1) * 0.85;
          const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
          if (edge < 22) b3 += (1 - edge / 22) * 1.3;         // rocky desert in the far corners
          this.bioT[i] = clamp(b3, 0, 5);
        }
      }
      // blobs, not tiles: a jittered grid of soft discs that overlap into
      // organic regions with ragged borders (a per-tile fill reads as a quilt)
      this.bioBlobs = [];
      const hb = (x, y) => {
        let h2 = (x * 374761393 + y * 668265263) | 0;
        h2 = (h2 ^ (h2 >> 13)) * 1274126177 | 0;
        return ((h2 ^ (h2 >> 16)) >>> 0) / 4294967295;
      };
      for (let y = 2; y < H; y += 4) {
        for (let x = 2; x < W; x += 4) {
          const jx = x + hb(x, y) * 3 - 1.5, jy = y + hb(y + 7, x + 3) * 3 - 1.5;
          const i = Math.round(jy) * W + Math.round(jx);
          if (i < 0 || i >= W * H) continue;
          const bt = this.bioT[i];
          if (bt < 0) continue;
          this.bioBlobs.push({ x: jx, y: jy, r: 6.5 + hb(x + 11, y + 5) * 5.5, t: bt });
        }
      }
    }

    // tree clumps, rocks, bushes
    const put = (type, count, clumps, spread, amt) => {
      for (let c = 0; c < clumps; c++) {
        const bx = rng.int(2, W - 3), by = rng.int(2, H - 3);
        for (let k = 0; k < count / clumps; k++) {
          const x = clamp(bx + Math.round(rng.range(-spread, spread)), 1, W - 2);
          const y = clamp(by + Math.round(rng.range(-spread, spread)), 1, H - 2);
          const i = y * W + x;
          if (this.terrain[i] !== T.GRASS && this.terrain[i] !== T.DIRT) continue;
          if (this.nearBase(x, y, 3)) continue;
          this.terrain[i] = type;
          this.amount[i] = amt;
        }
      }
    };
    // scatter the whole map, not just the green patches: most of this world is open
    // sand, and leaving it bare made the desert read as an unfinished map
    const putAny = (type, count, clumps, spread, amt, sandChance) => {
      for (let c = 0; c < clumps; c++) {
        const bx = rng.int(2, W - 3), by = rng.int(2, H - 3);
        for (let k = 0; k < count / clumps; k++) {
          const x = clamp(bx + Math.round(rng.range(-spread, spread)), 1, W - 2);
          const y = clamp(by + Math.round(rng.range(-spread, spread)), 1, H - 2);
          const i = y * W + x;
          const t0 = this.terrain[i];
          if (t0 !== T.GRASS && t0 !== T.DIRT && !(t0 === T.SAND && rng.next() < sandChance)) continue;
          if (this.nearBase(x, y, 3)) continue;
          this.terrain[i] = type;
          this.amount[i] = amt;
        }
      }
    };
    put(T.TREE, 760, 44, 3.8, 60);
    put(T.ROCK, 380, 30, 2.8, 50);
    put(T.BUSH, 420, 30, 2.8, 40);
    // the open sand: dry scrub in clumps, loose stone, the odd lone palm
    putAny(T.BUSH, 6800, 150, 3.2, 40, 0.90);
    putAny(T.ROCK, 4200, 105, 2.8, 50, 0.78);
    putAny(T.TREE, 2900, 58, 2.4, 60, 0.62);

    // ---- dirt roads between the kingdoms, so travel has a shape ----
    {
      this.roads = [];
      const link = (ax, ay, bx, by) => {
        const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 1.5);
        const pts = [];
        for (let s2 = 0; s2 <= steps; s2++) {
          const t = s2 / steps;
          const px = ax + (bx - ax) * t + Math.sin(t * 9 + ax) * 2.4;
          const py = ay + (by - ay) * t + Math.cos(t * 7 + by) * 2.4;
          pts.push([px + 0.5, py + 0.5]);
          for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const x = px + dx, y = py + dy;
            if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
            const i = y * W + x;
            if (this.terrain[i] === T.WATER) continue;
            this.terrain[i] = T.DIRT;
          }
        }
        this.roads.push(pts);
      };
      const hub = [this.bases[0][0] + 4, this.bases[0][1] + 4];
      for (let k = 1; k < this.bases.length; k++) {
        link(hub[0], hub[1], this.bases[k][0] + 4, this.bases[k][1] + 4);
      }
    }

    // ---- rocky hills in the far corners and a couple of oases ----
    {
      const ridges = [[9, 9], [W - 10, 9], [9, H - 10], [W - 10, H - 10], [W - 12, Math.round(H * 0.5)]];
      // a chain, not a carpet: a cluster every few tiles along the north and east edges
      for (let k = 0; k < 10; k++) {
        ridges.push([Math.round(10 + k * (W - 20) / 9 + (rng.next() - 0.5) * 3), 7 + Math.round(rng.next() * 3)]);
        ridges.push([W - 7 - Math.round(rng.next() * 3), Math.round(10 + k * (H - 20) / 9 + (rng.next() - 0.5) * 3)]);
      }
      for (const [hx, hy] of ridges) {
        for (let k = 0; k < 55; k++) {
          const a = rng.next() * 6.28, r = Math.pow(rng.next(), 0.6) * 5.5;
          const x = Math.round(hx + Math.cos(a) * r), y = Math.round(hy + Math.sin(a) * r);
          if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
          const i = y * W + x;
          if (this.terrain[i] === T.WATER || this.terrain[i] === T.ROCK) continue;
          if (this.nearBase(x, y, 3)) continue;
          this.terrain[i] = T.ROCK;
          this.amount[i] = 60 + Math.floor(rng.next() * 90);
        }
      }
      for (const [ox, oy] of [[Math.round(W * 0.30), Math.round(H * 0.30)], [Math.round(W * 0.66), Math.round(H * 0.72)]]) {
        for (let y = oy - 4; y <= oy + 4; y++) {
          for (let x = ox - 5; x <= ox + 5; x++) {
            if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
            const d = Math.hypot(x - ox, (y - oy) * 1.35);
            const i = y * W + x;
            if (this.nearBase(x, y, 6)) continue;
            if (d < 2.2 + fbm(x * 0.4, y * 0.4, this.seed + 5, 2) * 1.6) { this.terrain[i] = T.WATER; this.amount[i] = 0; }
            else if (d < 4.6) { this.terrain[i] = T.GRASS; }
          }
        }
        this.oases = this.oases || [];
        this.oases.push([ox, oy]);
      }
    }

    // no dirt disc round the bases any more: it read as a flat beige carpet
    // under the castle. A few worn scuffs right against the walls, nothing more.
    for (const [bx, by] of this.bases) {
      for (let y = by - 6; y <= by + 8; y++) for (let x = bx - 6; x <= bx + 8; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x;
        const d = dist(x, y, bx + 2.5, by + 2.5);
        if (this.terrain[i] === T.GRASS && d < 4.2 && rng.chance(0.30 - d * 0.05)) this.terrain[i] = T.DIRT;
      }
    }
  }

  nearBase(x, y, r) {
    for (const [bx, by] of (this.bases || [])) {
      if (dist(x, y, bx + 2.5, by + 2.5) < r + 4) return true;
    }
    return false;
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  terrainAt(x, y) { return this.inBounds(x, y) ? this.terrain[this.idx(x, y)] : T.WATER; }
  isBlockedTile(x, y) { return !this.inBounds(x, y) || this.blocked[this.idx(x, y)] === 1; }

  rebuildBlocked() {
    const W = this.w, H = this.h;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      this.blocked[i] = BLOCK_TERRAIN[this.terrain[i]] ? 1 : 0;
    }
    for (let k = 0; k < this.buildings.length; k++) {
      const b = this.buildings[k];
      const def = BUILDINGS[b.type] || {};
      const passable = !!def.passable;
      for (let y = b.gy; y < b.gy + b.size; y++) for (let x = b.gx; x < b.gx + b.size; x++) {
        if (!this.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        const solid = passable ? false : (def.blockMask ? def.blockMask(x - b.gx, y - b.gy, b.size) : true);
        if (solid) this.blocked[i] = 1;
        this.bIndex[i] = k;
      }
    }
  }

  // ---------------- start positions ----------------
  spawnStart() {
    for (const s of this.sides) {
      const [bx, by] = this.bases[s.id];
      this.addBuilding('keep', bx, by, s.id, true);
      const spot = (t) => this.findBuildSpot(s.id, t);
      // a kingdom, not a lone castle: every side starts with a small village
      // around its keep, so the frame reads as a living settlement from turn one
      const start = ['house', 'house', 'house', 'market', 'woodcutter', 'quarry', 'farm', 'farm', 'storage', 'mill'];
      for (const t of start) { const sp = spot(t); if (sp) this.addBuilding(t, sp.x, sp.y, s.id, true); }
      for (let i = 0; i < 4; i++) this.spawnUnit('peasant', s.id, bx + 2 + (i % 2), by + 3 + Math.floor(i / 2));
    }
    this.waterCount = 0;
    for (let i = 0; i < this.terrain.length; i++) if (this.terrain[i] === T.WATER) this.waterCount++;
    this.buildDecor();
  }

  buildDecor() {
    const rng = new RNG(this.seed + 99);
    const add = (type, gx, gy, r) => this.decor.push({
      type, x: gx, y: gy, hx: gx, hy: gy, r, t: rng.next() * 10, sp: rng.range(0.5, 1.1), dir: rng.next() * 6.28
    });
    // courtyard life, kept tight against each keep so nothing stands alone on
    // bare sand: the fire, the cart and the people sit in the yard itself
    const yard = (cx, cy) => {
      for (let i = 0; i < 6; i++) add('child', cx + rng.range(-1.6, 1.6), cy + rng.range(-1.2, 1.4), 2.2);
      for (let i = 0; i < 6; i++) add('chicken', cx + rng.range(-1.8, 1.8), cy + rng.range(-1.4, 1.6), 1.6);
      add('fire', cx - 0.4, cy + 0.2, 0);
      add('cart', cx + 1.5, cy + 1.2, 0);
    };
    // every keep is 5x5: the yard life sits just in front of the gate, where
    // the camera is looking, not inside the walls
    for (const [bx, by] of this.bases) yard(bx + 2.6, by + 4.6);
  }

  // ---------------- buildings ----------------
  addBuilding(type, gx, gy, side, done = false) {
    const def = BUILDINGS[type];
    const b = {
      id: uid++, side, type, gx, gy, size: def.size,
      hp: done ? def.hp : def.hp * 0.35, maxHp: def.hp,
      done, progress: done ? 1 : 0, workers: [], queue: [], cd: 0, goldAcc: 0,
      hitFlash: 0, smokeT: Math.random() * 2,
      burning: 0, spent: false, fireT: 0
    };
    this.buildings.push(b);
    this.rebuildBlocked();
    return b;
  }

  removeBuilding(b) {
    const k = this.buildings.indexOf(b);
    if (k >= 0) this.buildings.splice(k, 1);
    for (const u of this.units) {
      if (u.job && u.job.building === b) { u.job = null; u.state = 'idle'; u.path = null; }
    }
    this.rebuildBlocked();
  }

  footprintFree(type, gx, gy) {
    const s = BUILDINGS[type].size;
    for (let y = gy; y < gy + s; y++) for (let x = gx; x < gx + s; x++) {
      if (!this.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      if (BLOCK_TERRAIN[this.terrain[i]]) return false;
      if (this.blocked[i]) return false;                 // walls, other buildings, water
    }
    // margin of one tile keeps buildings from touching; ditches are the
    // exception, they chain together into one long trench
    if (BUILDINGS[type].ditch) return true;
    for (let y = gy - 1; y <= gy + s; y++) for (let x = gx - 1; x <= gx + s; x++) {
      if (!this.inBounds(x, y)) continue;
      const k = this.bIndex[this.idx(x, y)];
      if (k < 0) continue;
      const ob = this.buildings[k];
      if (ob && BUILDINGS[ob.type] && BUILDINGS[ob.type].courtyard) continue;   // the castle's own ground
      return false;
    }
    return true;
  }

  canAfford(side, cost) {
    const r = this.sides[side].res;
    for (const k in cost) if ((r[k] || 0) < cost[k]) return false;
    return true;
  }
  pay(side, cost) {
    const r = this.sides[side].res;
    for (const k in cost) r[k] -= cost[k];
  }

  placeBuilding(type, gx, gy, side = 0) {
    const def = BUILDINGS[type];
    if (!this.footprintFree(type, gx, gy)) return { ok: false, why: 'المكان مش فاضي' };
    if (!this.canAfford(side, def.cost)) return { ok: false, why: 'الموارد مش كفاية' };
    this.pay(side, def.cost);
    // buildings go up the instant they are placed: cost paid, nothing to wait for
    const b = this.addBuilding(type, gx, gy, side, true);
    b.progress = 1;
    this.recalcPop();
    this.rebuildBlocked();
    this.emit('placed', { building: b });
    this.emit('built', { building: b });
    return { ok: true, building: b };
  }

  demolish(b) {
    if (!b || b.type === 'keep') return false;
    const def = BUILDINGS[b.type];
    const back = {};
    for (const k in def.cost) back[k] = Math.floor(def.cost[k] * 0.5);
    const r = this.sides[b.side].res;
    for (const k in back) r[k] += back[k];
    this.removeBuilding(b);
    return true;
  }

  // ---------------- pitch ditch ----------------
  // one button does both jobs: a spent ditch is refilled with pitch, a full one
  // is lit. Burning hurts every enemy standing on or next to the trench.
  igniteDitch(b) {
    const def = BUILDINGS.pitchditch;
    if (!b || b.type !== 'pitchditch' || !b.done) return { ok: false, why: 'مفيش خندق' };
    if (b.burning > 0) return { ok: false, why: 'الخندق ولعان أصلاً' };
    if (b.spent) {
      const cost = { pitch: def.refill };
      if (!this.canAfford(b.side, cost)) return { ok: false, why: 'محتاج ' + def.refill + ' قار' };
      this.pay(b.side, cost);
      b.spent = false;
      this.emit('ditchfill', { building: b });
      return { ok: true, filled: true };
    }
    b.burning = def.burn;
    b.fireT = 0;
    this.sfx('fire', b.gx + 0.5, b.gy + 0.5);
    this.emit('ignite', { building: b });
    return { ok: true };
  }

  // ---------------- units ----------------
  spawnUnit(type, side, gx, gy) {
    const def = UNITS[type];
    // a soldier takes a weapon from the armoury if the smith has forged one
    const sd = this.sides[side];
    let armed = false;
    if (type !== 'peasant' && sd && (sd.arms || 0) >= 1) { sd.arms -= 1; armed = true; }
    const spot = this.freeSpotNear(gx, gy);
    const u = {
      id: uid++, side, type, x: spot.x + 0.5, y: spot.y + 0.5,
      hp: def.hp, maxHp: def.hp, state: 'idle', path: null, pi: 0,
      target: null, cd: Math.random() * 0.5, anim: Math.random() * 6.28,
      dir: side === 0 ? -0.6 : 2.4, carry: null, job: null, buildTarget: null,
      hitFlash: 0, dead: false, selected: false, morale: 1, workT: 0, orderT: 0,
      armed
    };
    this.units.push(u);
    return u;
  }

  freeSpotNear(gx, gy) {
    gx = clamp(Math.round(gx), 0, this.w - 1); gy = clamp(Math.round(gy), 0, this.h - 1);
    if (!this.isBlockedTile(gx, gy)) return { x: gx, y: gy };
    for (let r = 1; r < 9; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = gx + dx, y = gy + dy;
        if (!this.isBlockedTile(x, y)) return { x, y };
      }
    }
    return { x: gx, y: gy };
  }

  // ---------------- pathfinding ----------------
  findPath(sx, sy, tx, ty, maxNodes = 40000) {
    const W = this.w, H = this.h;
    sx = Math.round(sx); sy = Math.round(sy);
    tx = Math.round(tx); ty = Math.round(ty);
    if (!this.inBounds(tx, ty)) return null;
    if (this.isBlockedTile(sx, sy)) {
      const f0 = this.freeSpotNear(sx, sy);
      sx = f0.x; sy = f0.y;
    }
    if (this.isBlockedTile(tx, ty)) {
      const f = this.freeSpotNear(tx, ty);
      tx = f.x; ty = f.y;
    }
    if (sx === tx && sy === ty) return [];
    const size = W * H;
    if (!this._g || this._g.length !== size) {
      this._g = new Float32Array(size);
      this._from = new Int32Array(size);
      this._seen = new Uint32Array(size);
      this._closed = new Uint32Array(size);
      this._stamp = 0;
    }
    const g = this._g, from = this._from, seen = this._seen, closed = this._closed;
    this._stamp++;
    const stamp = this._stamp;
    const open = [];
    const start = sy * W + sx, goal = ty * W + tx;
    const heur = (i) => {
      const x = i % W, y = (i - x) / W;
      const dx = Math.abs(x - tx), dy = Math.abs(y - ty);
      return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    const push = (i, f) => {
      open.push({ i, f });
      let k = open.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (open[p].f <= open[k].f) break;
        [open[p], open[k]] = [open[k], open[p]]; k = p;
      }
    };
    const pop = () => {
      const top = open[0], last = open.pop();
      if (open.length && last) {
        open[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1;
          let m = k;
          if (l < open.length && open[l].f < open[m].f) m = l;
          if (r < open.length && open[r].f < open[m].f) m = r;
          if (m === k) break;
          [open[m], open[k]] = [open[k], open[m]]; k = m;
        }
      }
      return top;
    };
    seen[start] = stamp; g[start] = 0; from[start] = -1;
    push(start, heur(start));
    let explored = 0;
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    while (open.length) {
      const cur = pop();
      const ci = cur.i;
      if (closed[ci] === stamp) continue;
      closed[ci] = stamp;
      if (ci === goal) break;
      if (++explored > maxNodes) return null;
      const cx = ci % W, cy = (ci - cx) / W;
      for (const [dx, dy, cost] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (this.blocked[ni]) continue;
        if (dx && dy && (this.blocked[cy * W + nx] || this.blocked[ny * W + cx])) continue;
        const ng = g[ci] + cost;
        if (seen[ni] === stamp && ng >= g[ni]) continue;
        seen[ni] = stamp; g[ni] = ng; from[ni] = ci;
        push(ni, ng + heur(ni));
      }
    }
    if (closed[goal] !== stamp) return null;
    const path = [];
    let n = goal;
    while (n !== start && n !== -1) {
      const x = n % W, y = (n - x) / W;
      path.push({ x: x + 0.5, y: y + 0.5 });
      n = from[n];
    }
    path.reverse();
    return path;
  }

  // ---------------- node search for workers ----------------
  nearestNode(gx, gy, kind, radius = 16) {
    let best = null, bd = Infinity;
    const want = KIND_TERRAIN[kind];
    if (want === undefined) return null;
    const r = Math.ceil(radius);
    const x0 = clamp(Math.round(gx) - r, 0, this.w - 1), x1 = clamp(Math.round(gx) + r, 0, this.w - 1);
    const y0 = clamp(Math.round(gy) - r, 0, this.h - 1), y1 = clamp(Math.round(gy) + r, 0, this.h - 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = this.idx(x, y);
      if (this.terrain[i] !== want || this.amount[i] <= 0) continue;
      const d = dist2(x, y, gx, gy);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  }

  adjacentFree(gx, gy) {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    let best = null, bd = Infinity;
    for (const [dx, dy] of opts) {
      const x = gx + dx, y = gy + dy;
      if (this.isBlockedTile(x, y)) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best || { x: gx, y: gy };
  }

  // ---------------- population / jobs ----------------
  recalcPop() {
    for (const s of this.sides) {
      let cap = 4;
      for (const b of this.buildings) if (b.side === s.id && b.done && BUILDINGS[b.type].pop) cap += BUILDINGS[b.type].pop;
      s.popCap = cap;
    }
  }
  popUsed(side) { return this.units.filter(u => u.side === side && !u.dead).length; }

  idlePeasants(side) {
    return this.units.filter(u => u.side === side && u.type === 'peasant' && !u.dead &&
      (u.state === 'idle' || u.state === 'wander') && !u.job && !u.buildTarget);
  }

  assignJobs() {
    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      if (!b.done || !def.jobs) continue;
      b.workers = b.workers.filter(w => !w.dead && w.job && w.job.building === b);
      const alive = b.workers;
      if (alive.length >= def.jobs) continue;
      const idle = this.idlePeasants(b.side);
      if (!idle.length) continue;
      let best = null, bd = Infinity;
      for (const p of idle) {
        const d = dist2(p.x, p.y, b.gx + b.size / 2, b.gy + b.size / 2);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) continue;
      best.job = { building: b, kind: def.jobKind, node: null, phase: 'toNode', t: 0, carry: 0 };
      best.state = 'job';
      b.workers.push(best);
    }
  }

  // ---------------- orders ----------------
  orderUnits(units, tx, ty) {
    let k = 0;
    for (const u of units) {
      if (u.dead) continue;
      // spread targets in a small ring so they don't stack on one tile
      const ang = (k / Math.max(1, units.length)) * Math.PI * 2;
      const rr = units.length > 1 ? 0.9 : 0;
      const gx = clamp(Math.round(tx + Math.cos(ang) * rr), 0, this.w - 1);
      const gy = clamp(Math.round(ty + Math.sin(ang) * rr), 0, this.h - 1);
      const p = this.findPath(u.x, u.y, gx, gy);
      if (p) { u.path = p; u.pi = 0; u.state = 'move'; u.target = null; u.job = null; u.buildTarget = null; }
      k++;
    }
  }

  attackTarget(units, target) {
    for (const u of units) {
      if (u.dead || u.type === 'peasant') continue;
      u.target = target; u.state = 'attack'; u.path = null;
    }
  }

  trainUnit(b, type) {
    if (!TRAINABLE.includes(type)) return { ok: false, why: 'الوحدة دي مش متاحة دلوقتي' };
    const def = UNITS[type];
    const s = this.sides[b.side];
    if (!b.done || b.type !== 'barracks') return { ok: false, why: 'الثكنة لسه بتتبني' };
    if (b.queue.length >= 5) return { ok: false, why: 'الطابور مليان' };
    if (this.popUsed(b.side) >= s.popCap) return { ok: false, why: 'محتاج بيوت أكتر للسكان' };
    if (!this.canAfford(b.side, def.cost)) return { ok: false, why: 'الموارد مش كفاية' };
    this.pay(b.side, def.cost);
    const t = def.time * (1 - (s.drill || 0));
    b.queue.push({ type, t, total: t });
    return { ok: true };
  }

  // ---------------- main update ----------------
  update(dtReal) {
    if (this.over) { this.updateFx(dtReal); return; }
    const dt = Math.min(dtReal, 0.05) * this.speed;
    this.time += dt;
    this.recalcPop();

    this.assignJobs();

    for (const s of this.sides) {
      // passive gold from houses/markets, and a forge when a blacksmith stands
      let g = 0, forge = 0, food = 0, drill = 0, iron = 0, pitch = 0;
      for (const b of this.buildings) {
        if (b.side !== s.id || !b.done) continue;
        const d = BUILDINGS[b.type];
        if (d.gold) g += d.gold;
        if (d.forge) forge += d.forge;
        if (d.food) food += d.food;
        if (d.drill) drill += d.drill;
        if (d.iron) iron += d.iron;
        if (d.pitch) pitch += d.pitch;
      }
      s.res.gold += g * dt;
      s.res.food += food * dt;
      s.res.iron = (s.res.iron || 0) + iron * dt;
      s.res.pitch = (s.res.pitch || 0) + pitch * dt;
      // the smith turns iron and wood into weapons, one every few seconds
      s.arms = s.arms || 0;
      s.forgeT = (s.forgeT || 0) + forge * dt;
      if (s.forgeT >= 1) {
        const want = Math.floor(s.forgeT);
        const can = Math.min(want, Math.floor(Math.min(s.res.iron || 0, s.res.wood || 0)));
        if (can > 0) {
          s.res.iron -= can; s.res.wood -= can; s.arms += can; s.forgeT -= can;
          if (s.id === this.mySide) this.emit('arms', { side: s.id, n: can });
        } else { s.forgeT = 0.95; }
      }
      s.drill = Math.min(0.4, drill);
    }

    this.updateBuildings(dt);
    this.updateUnits(dt);
    this.updateProjectiles(dt);
    this.updateDecor(dt);
    this.updateAI(dt);
    this.updateFx(dt);
    this.checkEnd();
  }

  updateBuildings(dt) {
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      const def = BUILDINGS[b.type];
      b.hitFlash = Math.max(0, b.hitFlash - dt * 3);
      // a lit trench burns the enemy standing in it, then goes dry
      if (b.type === 'pitchditch' && b.burning > 0) {
        const bd = BUILDINGS.pitchditch;
        b.burning -= dt;
        b.fireT = (b.fireT || 0) + dt;
        const cx = b.gx + 0.5, cy = b.gy + 0.5;
        for (const u of this.units) {
          if (u.dead || u.side === b.side) continue;
          if (dist2(u.x, u.y, cx, cy) > 1.7) continue;
          u.hp -= bd.burnDmg * dt;
          u.hitFlash = Math.max(u.hitFlash, 0.45);
          if (u.hp <= 0) { u.dead = true; this.addParticle('dust', u.x, u.y, { life: 0.9, big: true }); }
        }
        if (b.burning <= 0) {
          b.burning = 0; b.spent = true;
          this.addParticle('dust', cx, cy, { life: 1.4, big: true });
          this.emit('ditchout', { building: b });
        }
      }
      // towers shoot
      if (def.range) {
        b.cd -= dt;
        if (b.cd <= 0) {
          const t = this.findEnemyNear(b.side, b.gx + b.size / 2, b.gy + b.size / 2, def.range);
          if (t) {
            b.cd = def.rate;
            this.spawnProjectile(b.gx + b.size / 2, b.gy + b.size / 2, t, def.dmg, 'arrow', b.side);
            this.sfx('bow', b.gx + b.size / 2, b.gy + b.size / 2);
          }
        }
      }
      // barracks training
      if (b.type === 'barracks' && b.queue.length) {
        const q = b.queue[0];
        q.t -= dt;
        if (q.t <= 0) {
          const spot = this.freeSpotNear(b.gx + b.size / 2, b.gy + b.size + 0.6);
          const u = this.spawnUnit(q.type, b.side, spot.x, spot.y);
          u.state = 'idle';
          b.queue.shift();
          this.emit('trained', { unit: u, building: b });
        }
      }
    }
  }

  findEnemyNear(side, gx, gy, range) {
    let best = null, bd = range * range;
    for (const u of this.units) {
      if (u.dead || u.side === side) continue;
      const d = dist2(u.x, u.y, gx, gy);
      if (d < bd) { bd = d; best = u; }
    }
    if (best) return best;
    for (const b of this.buildings) {
      if (b.side === side) continue;
      const d = dist2(b.gx + b.size / 2, b.gy + b.size / 2, gx, gy);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------------- units ----------------
  updateUnits(dt) {
    const W = this.w;
    for (const u of this.units) {
      if (u.dead) continue;
      u.hitFlash = Math.max(0, u.hitFlash - dt * 3);
      if (u.atkAnim > 0 && u.atkAnim < 1) u.atkAnim = Math.min(1, u.atkAnim + dt * 3.4);
      // the arrow leaves on the release frame, halfway through the four-frame draw
      if (u.pending && u.atkAnim >= u.pending.at) {
        const pg = u.pending; u.pending = null;
        if (pg.target && pg.target.hp > 0) { this.spawnProjectile(u.x, u.y, pg.target, pg.dmg, 'arrow', pg.side); this.sfx('bow', u.x, u.y); }
      }
      u.cd -= dt;
      const def = UNITS[u.type];
      u.anim += dt * (u.state === 'move' ? 7.5 : 2.2);

      switch (u.state) {
        case 'idle': case 'wander': {
          if (u.type !== 'peasant') {
            const t = this.findEnemyNear(u.side, u.x, u.y, def.aggro || 5.5);
            if (t) { u.target = t; u.state = 'attack'; break; }
          }
          if (u.type === 'peasant' && Math.random() < dt * 0.12) {
            const a = Math.random() * 6.28, r = 1.5 + Math.random() * 2.5;
            const gx = clamp(Math.round(u.x + Math.cos(a) * r), 0, this.w - 1);
            const gy = clamp(Math.round(u.y + Math.sin(a) * r), 0, this.h - 1);
            if (!this.isBlockedTile(gx, gy)) {
              const p = this.findPath(u.x, u.y, gx, gy, 900);
              if (p) { u.path = p; u.pi = 0; u.state = 'wander'; }
            }
          }
          break;
        }
        case 'move': case 'wander': {
          if (!this.followPath(u, dt)) { u.state = 'idle'; u.path = null; }
          break;
        }
        case 'job': this.updateJob(u, dt); break;
        case 'build': this.updateBuilder(u, dt); break;
        case 'attack': this.updateAttack(u, dt, def); break;
      }
    }
    // cleanup dead
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.dead) {
        for (const b of this.buildings) b.workers = b.workers.filter(w => w !== u);
        this.units.splice(i, 1);
      }
    }
  }

  followPath(u, dt) {
    if (!u.path || u.pi >= u.path.length) return false;
    const def = UNITS[u.type];
    let budget = def.speed * dt;
    while (budget > 0 && u.path && u.pi < u.path.length) {
      const n = u.path[u.pi];
      const dx = n.x - u.x, dy = n.y - u.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.02) { u.pi++; continue; }
      const step = Math.min(budget, d);
      u.x += (dx / d) * step;
      u.y += (dy / d) * step;
      u.dir = Math.atan2(dy, dx);
      budget -= step;
      if (step >= d - 1e-6) u.pi++;
    }
    return u.pi < u.path.length;
  }

  updateJob(u, dt) {
    const j = u.job;
    if (!j || !j.building || j.building.side !== u.side || !j.building.done) { u.job = null; u.state = 'idle'; return; }
    const b = j.building;
    if (j.phase === 'toNode') {
      if (!j.node) {
        if (j.kind === 'field') {
          j.node = this.fieldSpot(b);
        } else {
          const n = this.nearestNode(b.gx + b.size / 2, b.gy + b.size / 2, j.kind, 18);
          j.node = n ? this.adjacentFree(n.x, n.y) : null;
          j.nodeTile = n;
        }
        if (!j.node) { // nothing to harvest: free the slot and retry later
          b.workers = b.workers.filter(w => w !== u);
          u.state = 'idle'; u.job = null;
          return;
        }
        const p = this.findPath(u.x, u.y, j.node.x, j.node.y);
        u.path = p; u.pi = 0;
      }
      if (u.path && u.pi < u.path.length) { this.followPath(u, dt); return; }
      u.path = null;
      j.phase = 'gather'; j.t = 0; j.node = j.node; u.dir = Math.atan2(b.gy - u.y, b.gx - u.x);
      return;
    }
    if (j.phase === 'gather') {
      j.t += dt;
      u.anim += dt * 6;
      if (j.t > (j.kind === 'field' ? 4.2 : 3.4)) {
        let got = 6;
        if (j.kind !== 'field') {
          const t = j.nodeTile;
          if (t) {
            const i = this.idx(t.x, t.y);
            const avail = this.amount[i];
            if (avail <= 0) { j.node = null; j.nodeTile = null; j.phase = 'toNode'; u.path = null; return; }
            got = Math.min(avail, got);
            this.amount[i] = avail - got;
            if (this.amount[i] <= 0) {
              this.terrain[i] = this.variant[i] > 0.5 ? T.GRASS : T.DIRT;
              this.blocked[i] = 0;
              this.terrainVersion++;
              this.addParticle('dust', t.x + 0.5, t.y + 0.5, { life: 1 });
            }
          }
        }
        u.carry = { kind: KIND_RES[j.kind] || 'food', amount: got };
        j.phase = 'deliver';
        const store = this.nearestStore(b.side, u.x, u.y);
        if (store) {
          const spot = this.adjacentFree(store.gx + store.size - 1, store.gy + store.size);
          const p = this.findPath(u.x, u.y, spot.x, spot.y);
          u.path = p; u.pi = 0;
        }
      }
      return;
    }
    if (j.phase === 'deliver') {
      if (u.path && u.pi < u.path.length) { this.followPath(u, dt); return; }
      u.path = null;
      if (u.carry) {
        this.sides[u.side].res[u.carry.kind] += u.carry.amount;
        this.addFloat(u.x, u.y, '+' + u.carry.amount, u.carry.kind);
        this.addParticle('dust', u.x, u.y, { life: 0.5 });
        u.carry = null;
      }
      j.phase = 'toNode'; j.node = null; j.nodeTile = null; u.path = null;
      return;
    }
  }

  fieldSpot(b) {
    // a free-ish tile just outside the farm
    const cands = [];
    for (let y = b.gy - 1; y <= b.gy + b.size; y++) for (let x = b.gx - 1; x <= b.gx + b.size; x++) {
      const inside = x >= b.gx && x < b.gx + b.size && y >= b.gy && y < b.gy + b.size;
      if (inside) continue;
      if (this.isBlockedTile(x, y)) continue;
      cands.push({ x, y });
    }
    if (!cands.length) return null;
    return cands[Math.floor(Math.random() * cands.length)];
  }

  nearestStore(side, x, y) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.side !== side || !b.done) continue;
      if (b.type !== 'keep' && b.type !== 'market') continue;
      const d = dist2(b.gx + b.size / 2, b.gy + b.size / 2, x, y);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  updateBuilder(u, dt) {
    const b = u.buildTarget;
    if (!b || b.done || b.side !== u.side) { u.buildTarget = null; u.state = 'idle'; u.path = null; return; }
    const tx = b.gx + b.size / 2, ty = b.gy + b.size / 2;
    if (dist(u.x, u.y, tx, ty) > b.size * 0.75 + 0.9) {
      if (!u.path || u.pi >= u.path.length) {
        const spot = this.adjacentFree(b.gx + b.size - 1, b.gy + b.size);
        const p = this.findPath(u.x, u.y, spot.x, spot.y);
        u.path = p; u.pi = 0;
        if (!p) { u.buildTarget = null; u.state = 'idle'; return; }
      }
      this.followPath(u, dt);
      return;
    }
    u.path = null;
    u.state = 'buildwork';
    u.dir = Math.atan2(ty - u.y, tx - u.x);
    u.anim += dt * 7;
    if (Math.random() < dt * 1.2) this.addParticle('dust', u.x + 0.3, u.y + 0.3, { life: 0.5, vy: -0.3 });
  }

  updateAttack(u, dt, def) {
    const t = u.target;
    if (!t || (t.dead === true) || (t.hp !== undefined && t.hp <= 0) || (t.done === false && t.type && !BUILDINGS[t.type])) {
      u.target = null; u.state = 'idle'; return;
    }
    if (t.buildings && t.hp === undefined) { u.target = null; u.state = 'idle'; return; }
    const tx = t.x !== undefined ? t.x : t.gx + t.size / 2;
    const ty = t.y !== undefined ? t.y : t.gy + t.size / 2;
    const d = dist(u.x, u.y, tx, ty);
    const reach = def.range + (t.size ? t.size * 0.45 : 0.35);
    if (d > reach) {
      // chase: re-path only when the route is spent or the target moved
      const moved = !u.pathTarget || Math.hypot(u.pathTarget.x - tx, u.pathTarget.y - ty) > 1.6;
      if (!u.path || u.pi >= u.path.length || moved) {
        const p = this.findPath(u.x, u.y, tx, ty);
        if (p) { u.path = p; u.pi = 0; u.pathTarget = { x: tx, y: ty }; }
        else if (!u.path) { u.target = null; u.state = 'idle'; return; }
      }
      this.followPath(u, dt);
      return;
    }
    u.path = null;
    u.dir = Math.atan2(ty - u.y, tx - u.x);
    if (u.cd <= 0) {
      u.cd = def.rate;
      u.anim += 1.6;
      u.atkAnim = 0.001;
      const hit = def.dmg * (u.armed ? 1.3 : 1);
      if (def.ranged) u.pending = { target: t, dmg: hit, side: u.side, at: 0.5 };
      else { this.sfx('sword', u.x, u.y); this.damage(t, hit, u.side); }
    }
  }

  damage(target, dmg, fromSide) {
    if (!target || target.hp <= 0) return;
    target.hp -= dmg;
    target.hitFlash = 1;
    if (target.x !== undefined) {
      this.addParticle('blood', target.x, target.y, { life: 0.4 });
      if (target.hp <= 0) {
        target.dead = true;
        this.addParticle('dust', target.x, target.y, { life: 0.9, big: true });
      }
    } else {
      this.addParticle('dust', target.gx + target.size * Math.random(), target.gy + target.size * Math.random(), { life: 0.6 });
      if (target.hp <= 0) {
        for (let i = 0; i < 14; i++) this.addParticle('dust', target.gx + Math.random() * target.size, target.gy + Math.random() * target.size, { life: 1 + Math.random(), big: true });
        this.emit('destroyed', { building: target });
        this.removeBuilding(target);
      }
    }
  }

  spawnProjectile(sx, sy, target, dmg, kind, side) {
    const tx = target.x !== undefined ? target.x : target.gx + target.size / 2;
    const ty = target.y !== undefined ? target.y : target.gy + target.size / 2;
    const d = dist(sx, sy, tx, ty);
    this.projectiles.push({
      x: sx, y: sy, sx, sy, tx, ty, t: 0, dur: Math.max(0.18, d / 14),
      dmg, kind, side, target, arc: Math.min(2.2, d * 0.22)
    });
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt;
      const k = p.t / p.dur;
      if (p.target && p.target.hp > 0) {
        p.tx = p.target.x !== undefined ? p.target.x : p.target.gx + p.target.size / 2;
        p.ty = p.target.y !== undefined ? p.target.y : p.target.gy + p.target.size / 2;
      }
      p.x = p.sx + (p.tx - p.sx) * k;
      p.y = p.sy + (p.ty - p.sy) * k;
      p.z = Math.sin(k * Math.PI) * p.arc;
      if (k >= 1) {
        this.sfx('thud', p.tx, p.ty);
        if (p.target && p.target.hp > 0) this.damage(p.target, p.dmg, p.side);
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ---------------- decor (villagers, animals, fire) ----------------
  updateDecor(dt) {
    for (const d of this.decor) {
      d.t += dt;
      if (d.type === 'fire') continue;
      const sp = d.type === 'chicken' ? 1.1 : d.type === 'child' ? 2.2 : 0.8;
      const t = d.t * sp;
      const nx = d.hx + Math.cos(t * 0.7 + d.dir) * d.r * 0.8 + Math.sin(t * 0.31) * d.r * 0.4;
      const ny = d.hy + Math.sin(t * 0.53 + d.dir) * d.r * 0.8 + Math.cos(t * 0.27) * d.r * 0.4;
      const dx = nx - d.x, dy = ny - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0005) d.dir2 = Math.atan2(dy, dx);
      d.x = nx; d.y = ny;
      d.moving = Math.hypot(dx, dy) > 0.004;
    }
  }

  // ---------------- fx ----------------
  addParticle(type, x, y, o = {}) {
    if (this.particles.length > 260) return;
    this.particles.push({
      type, x, y, z: o.z || 0, life: o.life || 0.6, max: o.life || 0.6,
      vx: o.vx || (Math.random() - 0.5) * 0.6, vy: o.vy !== undefined ? o.vy : -0.5,
      vz: o.vz || 0.4, big: !!o.big, r: o.r || 1
    });
  }
  addFloat(x, y, text, kind) {
    this.floats.push({ x, y, text, kind, life: 1.4, t: 0 });
  }
  updateFx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt); p.vz -= dt * 1.6;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt; f.life -= dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
  }

  // ---------------- AI ----------------
  updateAI(dt) {
    for (let side = 1; side < this.sides.length; side++) {
      if (this.humanSides && this.humanSides.indexOf(side) >= 0) continue;
      this.updateAIFor(side, dt);
    }
  }

  updateAIFor(side, dt) {
    const s = this.sides[side];
    if (!this.buildings.some(b => b.side === side && b.type === 'keep')) return;
    s.aiTimer -= dt;
    s.attackTimer -= dt;
    if (s.aiTimer > 0) return;
    s.aiTimer = 3.5;

    const my = this.buildings.filter(b => b.side === side);
    const count = (t) => my.filter(b => b.type === t).length;

    // 1. economy first. Buildings go up instantly now, so the pacing comes from
    // this cooldown rather than from a construction timer.
    let want = null;
    if (my.length < 18) {
      if (count('farm') < 2) want = 'farm';
      else if (count('woodcutter') < 2) want = 'woodcutter';
      else if (count('quarry') < 1) want = 'quarry';
      else if (count('house') < 3) want = 'house';
      else if (count('barracks') < 1) want = 'barracks';
      else if (count('farm') < 3) want = 'farm';
      else if (count('blacksmith') < 1) want = 'blacksmith';
      else if (count('tower') < 3) want = 'tower';
      else if (count('house') < 5) want = 'house';
      else if (count('market') < 1) want = 'market';
      else if (count('storage') < 2) want = 'storage';
    }
    if (want && this.canAfford(side, BUILDINGS[want].cost)) {
      const spot = this.findBuildSpot(side, want);
      if (spot && this.placeBuilding(want, spot.x, spot.y, side).ok) s.aiTimer = 9;
    }

    // 2. army
    const bar = my.find(b => b.type === 'barracks' && b.done);
    if (bar && bar.queue.length < 2) {
      const mil = this.units.filter(u => u.side === side && u.type !== 'peasant').length;
      const type = mil % 3 === 2 ? 'archer' : 'spearman';
      if (this.popUsed(side) < s.popCap - 1) this.trainUnit(bar, type);
    }

    // 3. attack waves, at whichever kingdom is closest
    const army = this.units.filter(u => u.side === side && u.type !== 'peasant');
    const need = 5 + s.wave * 2;
    if (army.length >= need && s.attackTimer <= 0) {
      s.wave++;
      s.attackTimer = 95;
      const target = this.pickAttackTarget(side);
      if (target) {
        this.attackTarget(army, target);
        if (side === 0) this.emit('wave', { n: s.wave });
        else this.emit('rival', { side, n: s.wave });
      }
    }
  }

  pickAttackTarget(side) {
    const bs = this.buildings.filter(b => b.side !== side);
    if (!bs.length) return null;
    const myKeep = this.buildings.find(b => b.side === side && b.type === 'keep');
    const ox = myKeep ? myKeep.gx : this.w / 2, oy = myKeep ? myKeep.gy : this.h / 2;
    let best = null, bd = Infinity;
    for (const b of bs) {
      const d = dist2(b.gx, b.gy, ox, oy);
      const w = b.type === 'keep' ? 0.4 : 1;
      if (d * w < bd) { bd = d * w; best = b; }
    }
    return best;
  }

  findBuildSpot(side, type) {
    const keep = this.buildings.find(b => b.side === side && b.type === 'keep');
    const base = (this.bases && this.bases[side]) || [this.w / 2, this.h / 2];
    const cx = keep ? keep.gx + keep.size / 2 : base[0] + 2;
    const cy = keep ? keep.gy + keep.size / 2 : base[1] + 2;
    // never let a village building sit inside the castle or lean on its wall:
    // the search starts clear of the footprint and skips anything too close
    const clearOfKeep = (gx, gy) => {
      if (!keep) return true;
      const s2 = BUILDINGS[type].size, m = 2;
      return !(gx + s2 > keep.gx - m && gx < keep.gx + keep.size + m &&
               gy + s2 > keep.gy - m && gy < keep.gy + keep.size + m);
    };
    const r0 = keep ? Math.ceil(keep.size / 2) + 2 : 3;
    for (let r = r0; r < 20; r++) {
      const cands = [];
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * Math.PI * 2 + r * 0.4;
        const gx = Math.round(cx + Math.cos(ang) * r);
        const gy = Math.round(cy + Math.sin(ang) * r);
        if (this.footprintFree(type, gx, gy) && clearOfKeep(gx, gy)) cands.push({ x: gx, y: gy });
      }
      if (cands.length) return cands[Math.floor(Math.random() * cands.length)];
    }
    return null;
  }

  checkEnd() {
    if (this.over) return;
    const alive = (side) => this.buildings.some(b => b.side === side && b.type === 'keep');
    if (!alive(0)) { this.over = 'lose'; this.emit('over', { result: 'lose' }); return; }
    let rivals = 0;
    for (let i = 1; i < this.sides.length; i++) if (alive(i)) rivals++;
    if (rivals === 0) { this.over = 'win'; this.emit('over', { result: 'win' }); }
  }

  // ---------------- picking ----------------
  pick(gx, gy) {
    const x = Math.floor(gx), y = Math.floor(gy);
    // units first (small hit area)
    let best = null, bd = 0.42;
    for (const u of this.units) {
      if (u.dead) continue;
      const d = dist(u.x, u.y, gx, gy);
      if (d < bd) { bd = d; best = u; }
    }
    if (best) return { kind: 'unit', unit: best };
    if (this.inBounds(x, y)) {
      const k = this.bIndex[this.idx(x, y)];
      if (k >= 0 && this.buildings[k]) return { kind: 'building', building: this.buildings[k] };
    }
    return { kind: 'ground', gx, gy };
  }
}
