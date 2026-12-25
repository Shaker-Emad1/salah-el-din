const puppeteer = require('puppeteer-core');
const args = ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--hide-scrollbars','--window-size=844,390'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2];
  const A = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const host = await A.newPage();
  await host.setViewport({ width: 844, height: 390 });
  const logs = [];
  host.on('console', m => logs.push('H ' + m.text()));
  host.on('pageerror', e => logs.push('HERR ' + e.message));
  await host.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await sleep(2500);
  await host.click('#btn-online');
  await sleep(400);
  await host.click('#btn-host');
  await sleep(3000);
  const code = await host.$eval('#net-bigcode', el => el.textContent.trim());
  console.log('code', code);

  const B = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const join = await B.newPage();
  await join.setViewport({ width: 844, height: 390 });
  join.on('console', m => logs.push('J ' + m.text()));
  join.on('pageerror', e => logs.push('JERR ' + e.message));
  await join.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await sleep(2500);
  await join.click('#btn-online');
  await sleep(300);
  await join.type('#net-code', code);
  await join.click('#btn-join');
  for (let i = 0; i < 8; i++) {
    await sleep(1500);
    const hs = await host.$eval('#net-status', el => el.textContent.trim()).catch(() => 'x');
    const js = await join.$eval('#net-status', el => el.textContent.trim()).catch(() => 'x');
    const hp = await host.evaluate(() => document.body.classList.contains('playing'));
    const jp = await join.evaluate(() => document.body.classList.contains('playing'));
    console.log(i, 'H:', hs, hp, '| J:', js, jp);
    if (hp && jp) break;
  }

  // host places a house; the client should see it appear
  const before = await join.evaluate(() => window.__game.buildings.length);
  const placed = await host.evaluate(() => {
    const g = window.__game;
    const s = g.findBuildSpot(0, 'house');
    const r = g.placeBuilding('house', s.x, s.y, 0);
    return { ok: r.ok, x: s.x, y: s.y, why: r.why || '' };
  });
  console.log('host placed', JSON.stringify(placed));

  // client orders one of its peasants to walk; the host should carry it out
  const mv = await join.evaluate(() => {
    const g = window.__game;
    const u = g.units.find(u => u.side === 1 && u.type === 'peasant' && !u.dead);
    if (!u) return { ok: false };
    window.__u = u;
    const from = { x: +u.x.toFixed(2), y: +u.y.toFixed(2) };
    g.orderUnits([u], u.x + 4, u.y + 2);
    return { ok: true, id: u.id, from };
  });
  console.log('client ordered', JSON.stringify(mv));
  await sleep(3500);

  const after = await join.evaluate(() => {
    const g = window.__game;
    const u = g.units.find(x => x.id === (window.__u && window.__u.id));
    return {
      buildings: g.buildings.length,
      houses: g.buildings.filter(b => b.type === 'house' && b.side === 0).length,
      myHouses: g.buildings.filter(b => b.type === 'house' && b.side === 1).length,
      unit: u ? { x: +u.x.toFixed(2), y: +u.y.toFixed(2), state: u.state } : null,
      mySide: g.mySide, res: g.sides[1].res, ping: window.__net ? window.__net.ping : null,
      keep0: g.buildings.find(b => b.side === 0 && b.type === 'keep') ? 1 : 0,
      keep1: g.buildings.find(b => b.side === 1 && b.type === 'keep') ? 1 : 0
    };
  });
  console.log('client after', JSON.stringify(after));
  const hostView = await host.evaluate(() => {
    const g = window.__game;
    const u = g.units.find(x => x.id === (window.__u && window.__u.id));
    return { unit: u ? { x: +u.x.toFixed(2), y: +u.y.toFixed(2), state: u.state } : null, houses: g.buildings.filter(b => b.type === 'house' && b.side === 0).length };
  });
  console.log('host after', JSON.stringify(hostView));

  await host.screenshot({ path: '/downloads/net_host.png' });
  await join.screenshot({ path: '/downloads/net_join.png' });
  console.log(logs.slice(-14).join('\n'));
  await A.close(); await B.close();
})();
