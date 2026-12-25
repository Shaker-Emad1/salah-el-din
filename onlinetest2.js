const puppeteer = require('puppeteer-core');
const args = ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--hide-scrollbars'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2];
  const A = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const host = await A.newPage(); await host.setViewport({ width: 844, height: 390 });
  const errs = [];
  host.on('pageerror', e => errs.push('HERR ' + e.message));
  await host.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await sleep(3000);
  await host.click('#btn-online'); await sleep(400); await host.click('#btn-host');
  await sleep(3500);
  const code = await host.$eval('#net-bigcode', el => el.textContent.trim());
  console.log('code', code);
  const B = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const join = await B.newPage(); await join.setViewport({ width: 844, height: 390 });
  join.on('pageerror', e => errs.push('JERR ' + e.message));
  await join.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await sleep(3000);
  await join.click('#btn-online'); await sleep(300);
  await join.type('#net-code', code);
  await join.click('#btn-join');
  let ok = false;
  for (let i = 0; i < 8; i++) {
    await sleep(1500);
    const hp = await host.evaluate(() => document.body.classList.contains('playing'));
    const jp = await join.evaluate(() => document.body.classList.contains('playing'));
    console.log(i, 'playing host/join', hp, jp);
    if (hp && jp) { ok = true; break; }
  }
  if (!ok) { console.log('NO CONNECT'); console.log(errs.join('\n')); await A.close(); await B.close(); return; }

  const b1 = await host.evaluate(() => window.__game.buildings.filter(b => b.side === 1).length);
  const ord = await join.evaluate(() => {
    const g = window.__game;
    const s = g.findBuildSpot(1, 'house');
    const r = g.placeBuilding('house', s.x, s.y);
    return { ok: r.ok, pending: !!r.pending, x: s.x, y: s.y };
  });
  await sleep(2500);
  const b2 = await host.evaluate(() => window.__game.buildings.filter(b => b.side === 1).length);
  console.log('client build', JSON.stringify(ord), 'host side-1 buildings', b1, '->', b2);

  await join.evaluate(() => { window.__sfx = []; const o = window.__game.onSfx; window.__game.onSfx = (n, x, y) => { window.__sfx.push(n); if (o) o(n, x, y); }; });
  await host.evaluate(() => { if (window.__game.onSfx) window.__game.onSfx('coin', 20, 20); });
  await sleep(1200);
  console.log('client sfx heard', JSON.stringify(await join.evaluate(() => window.__sfx)));

  const mv = await join.evaluate(() => {
    const g = window.__game;
    const u = g.units.find(u => u.side === 1 && u.type === 'peasant' && !u.dead);
    window.__uid = u.id;
    const from = [+u.x.toFixed(2), +u.y.toFixed(2)];
    g.orderUnits([u], u.x + 4, u.y + 2);
    return { from };
  });
  await sleep(3500);
  const after = await join.evaluate(() => {
    const g = window.__game;
    const u = g.units.find(x => x.id === window.__uid);
    return { pos: u ? [+u.x.toFixed(2), +u.y.toFixed(2)] : null, state: u ? u.state : null, ping: window.__net ? window.__net.ping : null };
  });
  console.log('move', JSON.stringify(mv), '->', JSON.stringify(after));
  await host.evaluate(() => window.__r.centerOn(23, 41));
  await join.evaluate(() => window.__r.centerOn(44, 9));
  await sleep(600);
  await host.screenshot({ path: '/downloads/net_live_host.png' });
  await join.screenshot({ path: '/downloads/net_live_join.png' });
  console.log('errors', errs.length ? errs.join('\n') : 'none');
  await A.close(); await B.close();
})();
