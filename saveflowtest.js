const puppeteer = require('puppeteer-core');

(async () => {
  const url = process.argv[2] || 'http://localhost:8293/';
  const out = process.argv[3] || '/downloads/saveflow.png';
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-gl=swiftshader',
      '--font-render-hinting=none', '--force-device-scale-factor=1', '--hide-scrollbars']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const logs = [];
  page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise((r) => setTimeout(r, 2500));

  const first = await page.evaluate(() => ({
    disabled: document.getElementById('btn-continue').disabled,
    hint: document.getElementById('start-hint').textContent.trim()
  }));

  // start a game, let the autosave interval run twice, then reload
  await page.evaluate(() => document.getElementById('btn-play').click());
  await new Promise((r) => setTimeout(r, 6500));
  const stored = await page.evaluate(() => {
    const raw = localStorage.getItem('salah.save');
    if (!raw) return null;
    const st = JSON.parse(raw);
    return { bytes: raw.length, time: st.time, buildings: st.buildings.length, units: st.units.length };
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 2500));
  const after = await page.evaluate(() => ({
    disabled: document.getElementById('btn-continue').disabled,
    hint: document.getElementById('start-hint').textContent.trim()
  }));

  // continue and check the restored world
  await page.evaluate(() => document.getElementById('btn-continue').click());
  await new Promise((r) => setTimeout(r, 1200));
  const resumed = await page.evaluate(() => {
    const g = window.__game;
    const kp = g.buildings.find((b) => b.type === 'keep' && b.side === g.mySide);
    return {
      buildings: g.buildings.length, units: g.units.length, time: Math.round(g.time),
      wood: Math.round(g.sides[0].res.wood), startHidden: document.getElementById('start').classList.contains('gone'),
      keepAt: kp ? [kp.gx, kp.gy] : null
    };
  });
  await page.screenshot({ path: out });
  console.log(JSON.stringify({ first, stored, after, resumed, logs }, null, 1));
  await browser.close();
})();
