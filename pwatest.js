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
  await p.evaluate(() => { document.getElementById('start').classList.add('gone'); document.body.classList.add('playing'); window.__r.centerOn(23,41); });
  await sleep(1200);
  await p.screenshot({ path: '/downloads/pwa_offline.png' });
  console.log('errors', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
