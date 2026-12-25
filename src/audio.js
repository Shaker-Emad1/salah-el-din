// ---------------------------------------------------------------
// صلاح الدين - sound. Everything is synthesised with the Web Audio
// API, so there are no audio files, no download weight, it works
// offline, and nothing has to be licensed.
// ---------------------------------------------------------------

let ctx = null, master = null, ambBus = null, muted = false, started = false, analyser = null, levelBuf = null;
let voices = 0;
const lastAt = {};

// mix trims, set by measuring the rendered cues: sword and bow were sitting
// under the thud, the coin under everything
const TRIM = { sword: 1.75, bow: 1.45, thud: 1, build: 1.05, coin: 1.4, ready: 1.35, alarm: 1, rumble: 1, fire: 1.6 };

const THROTTLE = { sword: 0.07, thud: 0.06, bow: 0.09, coin: 0.05, build: 0.12, ready: 0.2, alarm: 1.2, rumble: 0.15, fire: 0.4 };

// one shared noise buffer, built lazily for whatever sample rate we get
let noiseBuf = null, noiseRate = 0;
function noise(c) {
  if (noiseBuf && noiseRate === c.sampleRate) return noiseBuf;
  const n = Math.floor(c.sampleRate * 1.5);
  noiseBuf = c.createBuffer(1, n, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  noiseRate = c.sampleRate;
  return noiseBuf;
}
function noiseVoice(c, dest, t, dur, gain) {
  const s = c.createBufferSource();
  s.buffer = noise(c);
  s.loop = true;
  const g = c.createGain();
  g.gain.value = gain;
  s.connect(g); g.connect(dest);
  s.start(t); s.stop(t + dur + 0.05);
  return { src: s, out: g };
}
function tone(c, dest, t, dur, type, f0, f1, gain) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
  return { osc: o, out: g };
}

// ---------------- the cues ----------------
const CUES = {
  // a blade landing on armour: noise crack + two metallic partials
  sword(c, dest, t) {
    const n = noiseVoice(c, dest, t, 0.2, 0.0001);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 1.1;
    n.src.disconnect(); n.src.connect(bp); bp.connect(n.out);
    n.out.gain.setValueAtTime(0.0001, t);
    n.out.gain.exponentialRampToValueAtTime(0.42, t + 0.004);
    n.out.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    tone(c, dest, t, 0.13, 'triangle', 2450, 2200, 0.11);
    tone(c, dest, t + 0.01, 0.11, 'triangle', 3300, 3050, 0.07);
    tone(c, dest, t, 0.09, 'sine', 150, 92, 0.16);
  },
  // bowstring release: a short pitched pluck plus the arrow's swish
  bow(c, dest, t) {
    const n = noiseVoice(c, dest, t, 0.12, 0.0001);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    n.src.disconnect(); n.src.connect(hp); hp.connect(n.out);
    n.out.gain.setValueAtTime(0.0001, t);
    n.out.gain.exponentialRampToValueAtTime(0.2, t + 0.008);
    n.out.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    const p = tone(c, dest, t, 0.14, 'sawtooth', 230, 88, 0.22);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    p.osc.disconnect(); p.osc.connect(lp); lp.connect(p.out);
  },
  // arrow into a body or a wall: a soft low knock, no metal
  thud(c, dest, t) {
    tone(c, dest, t, 0.16, 'sine', 135, 52, 0.4);
    const n = noiseVoice(c, dest, t, 0.09, 0.0001);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 720;
    n.src.disconnect(); n.src.connect(lp); lp.connect(n.out);
    n.out.gain.setValueAtTime(0.0001, t);
    n.out.gain.exponentialRampToValueAtTime(0.22, t + 0.005);
    n.out.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  },
  // two wooden knocks, the sound of a building going up
  build(c, dest, t) {
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.11;
      tone(c, dest, tt, 0.13, 'sine', 220, 130, 0.3);
      tone(c, dest, tt, 0.07, 'square', 440, 320, 0.05);
      const n = noiseVoice(c, dest, tt, 0.05, 0.0001);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
      n.src.disconnect(); n.src.connect(bp); bp.connect(n.out);
      n.out.gain.setValueAtTime(0.0001, tt);
      n.out.gain.exponentialRampToValueAtTime(0.16, tt + 0.004);
      n.out.gain.exponentialRampToValueAtTime(0.0001, tt + 0.045);
    }
  },
  // two bright notes, a coin dropping in the treasury
  coin(c, dest, t) {
    tone(c, dest, t, 0.11, 'sine', 1046, 1046, 0.16);
    tone(c, dest, t + 0.055, 0.16, 'sine', 1568, 1568, 0.13);
  },
  // a unit finished training: a short rising figure
  // pitch catching light: a low whoosh that swells, with a body under it
  fire(c, dest, t) {
    const n = noiseVoice(c, dest, t, 1.1, 0.0001);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, t);
    lp.frequency.exponentialRampToValueAtTime(240, t + 1.0);
    n.src.disconnect(); n.src.connect(lp); lp.connect(n.out);
    n.out.gain.setValueAtTime(0.0001, t);
    n.out.gain.exponentialRampToValueAtTime(0.5, t + 0.1);
    n.out.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    tone(c, dest, t, 0.7, 'sine', 130, 58, 0.28);
    tone(c, dest, t + 0.06, 0.45, 'triangle', 240, 120, 0.12);
  },
  ready(c, dest, t) {
    const notes = [523, 659, 784];
    notes.forEach((f, i) => tone(c, dest, t + i * 0.085, 0.16, 'triangle', f, f, 0.14));
  },
  // war horn when a wave comes: two detuned saws through a warm filter
  alarm(c, dest, t) {
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.6;
    lp.connect(dest);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.12);
    g.gain.setValueAtTime(0.3, t + 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
    g.connect(lp);
    [196, 233, 294].forEach((f, i) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      const lfo = c.createOscillator();
      const lg = c.createGain();
      lfo.frequency.value = 5.2 + i * 0.3;
      lg.gain.value = 2.5;
      lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t); lfo.stop(t + 1.4);
      const og = c.createGain(); og.gain.value = i === 2 ? 0.35 : 0.6;
      o.connect(og); og.connect(g);
      o.start(t); o.stop(t + 1.4);
    });
  },
  // a building coming down
  rumble(c, dest, t) {
    const n = noiseVoice(c, dest, t, 0.8, 0.0001);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 0.8);
    n.src.disconnect(); n.src.connect(lp); lp.connect(n.out);
    n.out.gain.setValueAtTime(0.0001, t);
    n.out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    n.out.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    tone(c, dest, t, 0.6, 'sine', 80, 38, 0.35);
  }
};

// the bed under everything: a low drone with slow breathing, plus wind
function ambience(c, dest, t) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.13, t + 3);
  g.connect(dest);
  [55, 82.5, 110].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const og = c.createGain();
    og.gain.value = i === 2 ? 0.16 : 0.4;
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 0.055 + i * 0.021;
    lg.gain.value = i === 2 ? 0.1 : 0.22;
    lfo.connect(lg); lg.connect(og.gain);
    lfo.start(t); o.connect(og); og.connect(g); o.start(t);
  });
  // wind: filtered noise, slowly swelling
  const w = noiseVoice(c, dest, t, 3600, 0.0001);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  w.src.disconnect(); w.src.connect(lp); lp.connect(w.out);
  w.out.gain.setValueAtTime(0.055, t);
  const wl = c.createOscillator(); const wlg = c.createGain();
  wl.frequency.value = 0.07; wlg.gain.value = 0.03;
  wl.connect(wlg); wlg.connect(w.out.gain);
  wl.start(t);
  return g;
}

// ---------------- public surface ----------------
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    try {
      analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
      master.connect(analyser); levelBuf = new Float32Array(analyser.fftSize);
    } catch (e) { analyser = null; }
    ambBus = ctx.createGain();
    ambBus.gain.value = musicOff ? 0 : 1;
    ambBus.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  if (!started) { started = true; ambience(ctx, ambBus, ctx.currentTime + 0.05); }
  return true;
}

// the ambience and music bed has its own switch, separate from the effects
let musicOff = false;
export function setMusic(on) {
  musicOff = !on;
  try { localStorage.setItem('salah.music', on ? '1' : '0'); } catch (e) { }
  if (ambBus && ctx) ambBus.gain.setTargetAtTime(musicOff ? 0 : 1, ctx.currentTime, 0.08);
}
export function isMusic() { return !musicOff; }

export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
  try { localStorage.setItem('salah.muted', muted ? '1' : '0'); } catch (e) { }
}
export function isMuted() { return muted; }
export function isOn() { return !!ctx && !muted; }
// peak amplitude currently leaving the master bus: proof that sound is being made
export function level() {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(levelBuf);
  let p = 0;
  for (let i = 0; i < levelBuf.length; i++) p = Math.max(p, Math.abs(levelBuf[i]));
  return p;
}
export function state() { return ctx ? ctx.state : 'none'; }
let _lastGain = 0;
export function lastGain() { return _lastGain; }

// x,y are world coordinates; far-off fighting is quieter and panned
export function play(name, x, y, camX, camY, zoom) {
  if (!ctx || muted || !started) return;
  const cue = CUES[name];
  if (!cue) return;
  const now = ctx.currentTime;
  const gap = THROTTLE[name] || 0.05;
  if (lastAt[name] && now - lastAt[name] < gap) return;
  if (voices > 18) return;
  lastAt[name] = now;
  let gain = 1, pan = 0;
  if (typeof x === 'number' && typeof camX === 'number') {
    // distances are in world pixels, one tile is about 64 of them, so fall off
    // over roughly half a screen of screen pixels rather than a few tiles
    const z = Math.max(0.4, zoom || 1);
    const dx = (x - camX) * z, dy = (y - camY) * z;
    const d = Math.hypot(dx, dy);
    gain = Math.max(0.18, Math.min(1, 1 - d / 780));
    pan = Math.max(-0.7, Math.min(0.7, dx / 420));
  }
  _lastGain = gain * (TRIM[name] || 1);
  const g = ctx.createGain();
  g.gain.value = _lastGain;
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (p) { p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  voices++;
  try { cue(ctx, g, now + 0.001); } catch (e) { }
  setTimeout(() => { voices = Math.max(0, voices - 1); try { g.disconnect(); if (p) p.disconnect(); } catch (e) { } }, 2200);
}

// ---------------- offline render (used to record the cues for review) ----------------
const GAP = 0.85;
export async function renderDemo(sampleRate = 44100) {
  const order = ['sword', 'bow', 'thud', 'build', 'coin', 'ready', 'alarm', 'rumble'];
  const total = 1.6 + order.length * GAP + 1.4;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(2, Math.ceil(total * sampleRate), sampleRate);
  const m = oc.createGain(); m.gain.value = 0.9; m.connect(oc.destination);
  const amb = oc.createGain(); amb.gain.value = 0.9; amb.connect(m);
  ambience(oc, amb, 0.1);
  const marks = [];
  order.forEach((name, i) => {
    const t = 1.6 + i * GAP;
    marks.push({ name, t });
    const cg = oc.createGain(); cg.gain.value = TRIM[name] || 1; cg.connect(m);
    CUES[name](oc, cg, t);
  });
  const buf = await oc.startRendering();
  return { wav: encodeWav(buf), marks, duration: total };
}

function encodeWav(buf) {
  const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true);
  data.setUint16(22, ch, true); data.setUint32(24, sr, true);
  data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, len * ch * 2, true);
  const chans = [];
  for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      let s = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return data.buffer;
}

try {
  muted = localStorage.getItem('salah.muted') === '1';
  musicOff = localStorage.getItem('salah.music') === '0';
} catch (e) { }
