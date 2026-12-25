const puppeteer = require('puppeteer-core');
const args = ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--hide-scrollbars'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2];
  const A = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const host = await A.newPage(); await host.setViewport({ width: 844, height: 390 });
  await host.goto(url, { waitUntil: 'domcontentloaded' });
  await sleep(2500); await host.click('#btn-online'); await sleep(300); await host.click('#btn-host'); await sleep(3000);
  const code = await host.$eval('#net-bigcode', el => el.textContent.trim());
  const B = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const join = await B.newPage(); await join.setViewport({ width: 844, height: 390 });
  await join.goto(url, { waitUntil: 'domcontentloaded' });
  await sleep(2500); await join.click('#btn-online'); await sleep(300);
  await join.type('#net-code', code); await join.click('#btn-join');
  for (let i = 0; i < 6; i++) { await sleep(1500); const p = await join.evaluate(() => document.body.classList.contains('playing')); if (p) break; }
  await join.evaluate(() => { window.__deny = []; const o = window.__net.onDeny; window.__net.onDeny = (w) => { window.__deny.push(w); if (o) o(w); }; });
  const r = await join.evaluate(() => {
    const g = window.__game;
    const s = g.findBuildSpot(1, 'house');
    const free = g.footprintFree('house', s.x, s.y);
    const afford = g.canAfford(1, { wood: 10, stone: 5 });
    const out = g.placeBuilding('house', s.x, s.y);
    return { s, free, afford, out: JSON.parse(JSON.stringify(out)), res: g.sides[1].res };
  });
  await sleep(2000);
  console.log('client', JSON.stringify(r));
  console.log('deny', JSON.stringify(await join.evaluate(() => window.__deny)));
  console.log('host count', await host.evaluate(() => window.__game.buildings.filter(b => b.side === 1).map(b => b.type + '@' + b.gx + ',' + b.gy)));
  await A.close(); await B.close();
})();
