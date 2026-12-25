const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2];
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 844, height: 390 });
  const errs = [];
  p.on('pageerror', e => errs.push('ERR ' + e.message));
  await p.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
  const sw = await p.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { ok: false, why: 'no sw' };
    const reg = await navigator.serviceWorker.ready;
    return { ok: true, scope: reg.scope, active: !!reg.active };
  });
  console.log('sw', JSON.stringify(sw));
  await sleep(4000);
  const cacheInfo = await p.evaluate(async () => {
    const keys = await caches.keys();
    const out = {};
    for (const k of keys) { const c = await caches.open(k); out[k] = (await c.keys()).length; }
    return out;
  });
  console.log('caches', JSON.stringify(cacheInfo));
  const man = await p.evaluate(async () => {
    const r = await fetch('manifest.webmanifest');
    const j = await r.json();
    return { name: j.name, display: j.display, orientation: j.orientation, icons: j.icons.length };
  });
  console.log('manifest', JSON.stringify(man));
  await p.setOfflineMode(true);
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(6000);
  const offline = await p.evaluate(() => ({
    game: !!window.__game,
    buildings: window.__game ? window.__game.buildings.length : 0,
    units: window.__game ? window.__game.units.length : 0,
    canvas: !!document.getElementById('game'),
    online: navigator.onLine
  }));
  console.log('offline', JSON.stringify(offline));
  // start the game the way a player does, so the HUD and minimap are live
  await p.click('#btn-play').catch(() => {});
  await sleep(2500);
  await p.evaluate(() => window.__r.centerOn(23,41));
  await sleep(800);
  const hud = await p.evaluate(() => ({
    wood: document.querySelector('#res-wood b').textContent,
    stone: document.querySelector('#res-stone b').textContent,
    food: document.querySelector('#res-food b').textContent,
    gold: document.querySelector('#res-gold b').textContent,
    iron: document.querySelector('#res-iron b').textContent,
    pitch: document.querySelector('#res-pitch b').textContent,
    pop: document.querySelector('#res-pop b').textContent,
    mmPixels: (() => { const c = document.getElementById('minimap'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; })()
  }));
  console.log('hud', JSON.stringify(hud));
  await p.screenshot({ path: '/downloads/pwa_offline.png' });
  console.log('errors', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
