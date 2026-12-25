// ---------------------------------------------------------------
// صلاح الدين - online play.
// One phone hosts and runs the whole simulation; the other phone sends
// orders and draws the state it receives. The two phones talk directly
// over WebRTC (PeerJS is only used to find each other).
// ---------------------------------------------------------------
import { BUILDINGS, UNITS } from './game.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SNAP_HZ = 7;          // state packets per second
const SNAP_DT = 1 / SNAP_HZ;

export function code6() {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}
const roomId = (code) => 'salah-join-' + String(code).toLowerCase();
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

export const NET_ERRORS = {
  'browser-incompatible': 'المتصفح ده مش بيدعم الاتصال المباشر.',
  network: 'مش قادر يوصل لسيرفر الاتصال. اتأكد من النت.',
  'peer-unavailable': 'مفيش حد مستضيف بالكود ده. اتأكد من الكود.',
  'unavailable-id': 'الكود ده مستخدم، بجرب كود تاني.',
  'server-error': 'سيرفر الاتصال رفض. جرّب بعد شوية.',
  'ssl-unavailable': 'الصفحة لازم تكون على https.',
  webrtc: 'الشبكة رفضت الاتصال المباشر. جرّب على واي فاي.'
};

export class Net {
  constructor(game, role) {
    this.game = game;
    this.role = role;            // 'host' | 'client'
    this.peerSide = 1;           // the phone on the other side always plays kingdom 1
    this.peer = null;
    this.conn = null;
    this.code = '';
    this.open = false;
    this.ended = false;
    this.ping = 0;
    this.acc = 0;
    this.fxq = [];
    this.pingSentAt = 0;
    this.onStatus = null;        // (text, kind)
    this.onReady = null;         // the two phones are connected
    this.onClosed = null;
    this.onDeny = null;
    this.onEnd = null;           // (result) 'win' | 'lose' for this phone

    if (role === 'host') {
      game.mySide = 0;
      game.humanSides = [0, this.peerSide];
      this.wrapHostFx();
    } else {
      game.mySide = this.peerSide;
      game.humanSides = [this.peerSide];
      this.stubLocalGame();
    }
  }

  status(text, kind) { if (this.onStatus) this.onStatus(text, kind || ''); }

  // ---------------- host: listen ----------------
  host() {
    const Peer = window.Peer;
    if (!Peer) { this.status('مكتبة الاتصال مش اتحملت. اتأكد من النت.', 'bad'); return; }
    const tryCode = (attempt) => {
      const code = code6();
      this.code = code;
      this.status('الكود: ' + code + ' — بستنى حد ينضم...', 'wait');
      const p = new Peer(roomId(code), { debug: 0 });
      this.peer = p;
      p.on('open', () => this.status('الكود: ' + code + ' — بستنى حد ينضم...', 'wait'));
      p.on('connection', (c) => { this.wire(c); });
      p.on('error', (e) => {
        if (e && e.type === 'unavailable-id' && attempt < 4) { try { p.destroy(); } catch (x) { } setTimeout(() => tryCode(attempt + 1), 300); return; }
        this.status(NET_ERRORS[e && e.type] || ('فشل الاتصال: ' + (e && (e.type || e.message))), 'bad');
      });
    };
    tryCode(0);
  }

  // ---------------- client: call the host ----------------
  join(code) {
    const Peer = window.Peer;
    if (!Peer) { this.status('مكتبة الاتصال مش اتحملت. اتأكد من النت.', 'bad'); return; }
    code = String(code || '').trim().toUpperCase();
    if (code.length !== 6) { this.status('اكتب الكود السداسي اللي على التليفون التاني.', 'bad'); return; }
    this.code = code;
    this.status('بجرّب أوصل لـ ' + code + ' ...', 'wait');
    const p = new Peer(null, { debug: 0 });
    this.peer = p;
    p.on('open', () => {
      const c = p.connect(roomId(code), { reliable: true });
      this.wire(c);
    });
    p.on('error', (e) => this.status(NET_ERRORS[e && e.type] || ('فشل الاتصال: ' + (e && (e.type || e.message))), 'bad'));
  }

  wire(c) {
    this.conn = c;
    c.on('open', () => {
      this.open = true;
      this.status('متصل! يلا نحارب.', 'ok');
      if (this.role === 'host') this.send({ k: 'go' });
      if (this.onReady) this.onReady();
    });
    c.on('data', (d) => this.onData(d));
    c.on('close', () => {
      this.open = false;
      this.status('الاتصال اتقطع.', 'bad');
      if (this.onClosed) this.onClosed();
    });
    c.on('error', (e) => this.status(NET_ERRORS[e && e.type] || 'حصلت مشكلة في الاتصال.', 'bad'));
  }

  send(msg) {
    if (!this.conn || !this.open) return;
    try { this.conn.send(msg); } catch (e) { }
  }

  close() {
    try { if (this.conn) this.conn.close(); } catch (e) { }
    try { if (this.peer) this.peer.destroy(); } catch (e) { }
    this.open = false;
  }

  deny(why) { this.send({ k: 'deny', why }); }

  // ---------------- wire messages ----------------
  onData(d) {
    if (!d || typeof d !== 'object') return;
    if (d.k === 'cmd') { if (this.role === 'host') this.apply(d.c); return; }
    if (d.k === 'state') { if (this.role === 'client') this.pending = d.s; return; }
    if (d.k === 'deny') { if (this.onDeny) this.onDeny(d.why || 'مش هينفع'); return; }
    if (d.k === 'fx') { this.playFx(d); return; }
    if (d.k === 'ping') { this.send({ k: 'pong', t: d.t }); return; }
    if (d.k === 'pong') { this.ping = Math.round(performance.now() - d.t); return; }
    if (d.k === 'go') { if (this.role === 'client' && this.onReady) this.onReady(); return; }
  }

  playFx(d) {
    if (d.a === 'sfx') { if (this.game.onSfx) this.game.onSfx(d.n, d.x, d.y); return; }
    if (d.a === 'shot') {
      this.game.projectiles.push({
        x: d.x, y: d.y, sx: d.x, sy: d.y, tx: d.tx, ty: d.ty, t: 0,
        dur: Math.max(0.18, Math.hypot(d.tx - d.x, d.ty - d.y) / 14),
        dmg: 0, kind: d.kind, side: d.s, target: null, arc: Math.min(2.2, Math.hypot(d.tx - d.x, d.ty - d.y) * 0.22)
      });
    }
  }

  // ---------------- client: every order goes to the host ----------------
  stubLocalGame() {
    const g = this.game;
    const ids = (units) => (units || []).map((u) => u.id);
    g.placeBuilding = (type, gx, gy) => { this.send({ k: 'cmd', c: { t: 'build', ty: type, x: gx, y: gy } }); return { ok: true, pending: true }; };
    g.trainUnit = (b, type) => { this.send({ k: 'cmd', c: { t: 'train', b: b.id, u: type } }); return { ok: true, pending: true }; };
    g.orderUnits = (units, x, y) => { this.send({ k: 'cmd', c: { t: 'move', u: ids(units), x: r2(x), y: r2(y) } }); return { ok: true }; };
    g.attackTarget = (units, target) => {
      const isB = target && target.gx !== undefined;
      this.send({ k: 'cmd', c: { t: 'atk', u: ids(units), id: target.id, kind: isB ? 'bld' : 'unit' } });
      return { ok: true };
    };
    g.demolish = (b) => { this.send({ k: 'cmd', c: { t: 'dem', b: b.id } }); return true; };
    g.igniteDitch = (b) => { this.send({ k: 'cmd', c: { t: 'ignite', b: b.id } }); return { ok: true, pending: true }; };
  }

  // ---------------- host: run an order from the other phone ----------------
  unitsOf(list, side) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const id of list) {
      const u = this.game.units.find((x) => x.id === id && !x.dead && x.side === side);
      if (u) out.push(u);
    }
    return out;
  }

  apply(c) {
    if (!c) return;
    const g = this.game, side = this.peerSide;
    if (c.t === 'build') {
      if (!BUILDINGS[c.ty]) return;
      const r = g.placeBuilding(c.ty, c.x | 0, c.y | 0, side);
      if (!r.ok) this.deny(r.why);
      return;
    }
    if (c.t === 'train') {
      const b = g.buildings.find((x) => x.id === c.b && x.side === side);
      if (!b) return;
      const r = g.trainUnit(b, c.u);
      if (!r.ok) this.deny(r.why);
      return;
    }
    if (c.t === 'move') {
      const us = this.unitsOf(c.u, side);
      if (us.length) g.orderUnits(us, c.x, c.y);
      return;
    }
    if (c.t === 'atk') {
      const us = this.unitsOf(c.u, side);
      if (!us.length) return;
      const tgt = c.kind === 'bld'
        ? g.buildings.find((b) => b.id === c.id)
        : g.units.find((u) => u.id === c.id && !u.dead);
      if (tgt) g.attackTarget(us, tgt);
      return;
    }
    if (c.t === 'dem') {
      const b = g.buildings.find((x) => x.id === c.b && x.side === side);
      if (b) g.demolish(b);
      return;
    }
    if (c.t === 'ignite') {
      const b = g.buildings.find((x) => x.id === c.b && x.side === side);
      if (!b) return;
      const r = g.igniteDitch(b);
      if (!r.ok) this.deny(r.why);
    }
  }

  // ---------------- host: relay sounds and arrows ----------------
  wrapHostFx() {
    const g = this.game;
    const origSfx = g.onSfx;
    g.onSfx = (name, x, y) => {
      if (origSfx) origSfx(name, x, y);
      if (this.fxq.length < 24) this.fxq.push({ k: 'fx', a: 'sfx', n: name, x: r1(x || 0), y: r1(y || 0) });
    };
    const origShot = g.spawnProjectile.bind(g);
    g.spawnProjectile = (sx, sy, target, dmg, kind, side) => {
      origShot(sx, sy, target, dmg, kind, side);
      const tx = target && target.x !== undefined ? target.x : (target ? target.gx + target.size / 2 : sx);
      const ty = target && target.y !== undefined ? target.y : (target ? target.gy + target.size / 2 : sy);
      if (this.fxq.length < 24) this.fxq.push({ k: 'fx', a: 'shot', x: r1(sx), y: r1(sy), tx: r1(tx), ty: r1(ty), kind, s: side });
    };
  }

  // ---------------- state packet ----------------
  snapshot() {
    const g = this.game;
    const res = g.sides.map((s) => [r1(s.res.wood), r1(s.res.stone), r1(s.res.food), r1(s.res.gold), s.popCap,
      r1(s.res.iron || 0), r1(s.res.pitch || 0), Math.floor(s.arms || 0)]);
    const b = [];
    for (const x of g.buildings) {
      b.push([x.id, x.type, x.gx, x.gy, x.side, Math.round(x.hp), x.done ? 1 : 0,
        x.queue.length ? [x.queue[0].type, r1(x.queue[0].t), x.queue.length] : 0,
        x.burning > 0 ? 1 : 0, x.spent ? 1 : 0]);
    }
    const u = [];
    for (const x of g.units) if (!x.dead) u.push([x.id, x.type, x.side, r2(x.x), r2(x.y), Math.round(x.hp), x.state]);
    return { t: r1(g.time), o: g.over || '', r: res, b, u };
  }

  applySnapshot(s) {
    const g = this.game;
    if (!s) return;
    g.time = s.t;
    for (let i = 0; i < s.r.length; i++) {
      const S = g.sides[i];
      if (!S) continue;
      S.res.wood = s.r[i][0]; S.res.stone = s.r[i][1];
      S.res.food = s.r[i][2]; S.res.gold = s.r[i][3]; S.popCap = s.r[i][4];
      if (s.r[i].length > 5) { S.res.iron = s.r[i][5]; S.res.pitch = s.r[i][6]; S.arms = s.r[i][7]; }
    }

    const oldB = new Map();
    for (const x of g.buildings) oldB.set(x.id, x);
    const nb = [];
    for (const a of s.b) {
      let x = oldB.get(a[0]);
      if (!x) {
        const def = BUILDINGS[a[1]] || { size: 1, hp: 1 };
        x = {
          id: a[0], type: a[1], gx: a[2], gy: a[3], side: a[4], size: def.size, maxHp: def.hp,
          hp: a[5], done: !!a[6], progress: a[6] ? 1 : 0, workers: [], queue: [], cd: 0,
          goldAcc: 0, hitFlash: 0, smokeT: Math.random() * 2
        };
        if (a[4] === g.mySide) g.emit('built', { building: x });
      } else {
        if (a[5] < x.hp - 0.5) x.hitFlash = 1;
        x.burning = a[8] ? 1 : 0;
        x.spent = !!a[9];
        if (!x.done && a[6] && a[4] === g.mySide) g.emit('built', { building: x });
        x.hp = a[5]; x.done = !!a[6]; x.progress = a[6] ? 1 : 0;
        x.queue = [];
        if (a[7]) {
          const total = (UNITS[a[7][0]] || {}).time || 1;
          x.queue.push({ type: a[7][0], t: a[7][1], total });
          for (let k = 1; k < a[7][2]; k++) x.queue.push({ type: a[7][0], t: total, total });
        }
      }
      nb.push(x);
    }
    g.buildings = nb;
    g.rebuildBlocked();

    const oldU = new Map();
    for (const x of g.units) oldU.set(x.id, x);
    const nu = [];
    let newMine = 0;
    for (const a of s.u) {
      let x = oldU.get(a[0]);
      if (!x) {
        const def = UNITS[a[1]] || { hp: 1, speed: 1 };
        x = {
          id: a[0], side: a[2], type: a[1], x: a[3], y: a[4], tx: a[3], ty: a[4],
          hp: a[5], maxHp: def.hp, state: a[6], path: null, pi: 0, target: null, cd: 0,
          anim: Math.random() * 6.28, dir: a[2] === g.mySide ? -0.6 : 2.4, atkAnim: 0,
          carry: null, job: null, buildTarget: null, hitFlash: 0, dead: false,
          selected: false, morale: 1, workT: 0, orderT: 0
        };
        if (a[2] === g.mySide) newMine++;
      } else {
        if (a[5] < x.hp - 0.5) x.hitFlash = 1;
        const dx = a[3] - x.x, dy = a[4] - x.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.03) x.dir = Math.atan2(dy, dx);
        x.tx = a[3]; x.ty = a[4];
        x.hp = a[5]; x.state = a[6]; x.side = a[2];
      }
      nu.push(x);
    }
    const hadMine = g.units.filter((u) => u.side === g.mySide && !u.dead).length;
    g.units = nu;
    if (newMine && hadMine && g.mySide === this.peerSide && nu.filter((u) => u.side === g.mySide).length > hadMine) {
      const last = nu.filter((u) => u.side === g.mySide).slice(-1)[0];
      g.emit('trained', { unit: last, building: last });
    }

    if (s.o && !this.ended) {
      this.ended = true;
      const mineWon = (s.o === 'win') === (g.mySide === 0);
      if (this.onEnd) this.onEnd(mineWon ? 'win' : 'lose');
    }
  }

  // ---------------- per frame ----------------
  tick(dt) {
    const g = this.game;
    if (this.role === 'host') {
      this.acc += dt;
      if (this.acc >= SNAP_DT) {
        this.acc = 0;
        this.send({ k: 'state', s: this.snapshot() });
        while (this.fxq.length) this.send(this.fxq.shift());
        const now = performance.now();
        if (now - this.pingSentAt > 2000) { this.pingSentAt = now; this.send({ k: 'ping', t: now }); }
      }
      return;
    }
    // client: draw the host's state, smoothing units between packets
    if (this.pending) { this.applySnapshot(this.pending); this.pending = null; }
    const k = Math.min(1, dt * 11);
    for (const u of g.units) {
      if (u.tx === undefined) continue;
      const dx = u.tx - u.x, dy = u.ty - u.y;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        u.x += dx * k; u.y += dy * k;
        u.anim += dt * 6;
      }
      if (u.state === 'attack') { u.atkAnim = Math.min(1, (u.atkAnim || 0) + dt * 3); u.anim += dt * 6; }
      else if (u.atkAnim) u.atkAnim = 0;
    }
    g.updateProjectiles(dt);
    g.updateFx(dt);
    g.updateDecor(dt);
  }
}
