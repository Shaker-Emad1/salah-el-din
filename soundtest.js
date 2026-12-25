const puppeteer = require('puppeteer-core');
(async () => {
  const url = process.argv[2] || 'http://localhost:8181/?auto=1&warm=3';
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-gl=swiftshader',
      '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 160)); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 3000));
  const res = await page.evaluate(async () => {
    const A = await import('/src/audio.js');
    A.unlock();
    const g = window.__game;
    // count every cue the game asks for
    const calls = {};
    const inner = g.onSfx;
    g.onSfx = (n, x, y) => { calls[n] = (calls[n] || 0) + 1; inner(n, x, y); };
    // put an archer and spearmen of side 1 next to a side 0 spearman so a real fight starts
    const b = g.bases[0];
    for (let i = 0; i < 2; i++) g.spawnUnit('archer', 0, b[0] + i, b[1] + 3);
    for (let i = 0; i < 2; i++) g.spawnUnit('spearman', 1, b[0] + 1 + i, b[1] + 5);
    let peak = 0;
    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 40));
      peak = Math.max(peak, A.level());
    }
    return { state: A.state(), muted: A.isMuted(), calls, peak: +peak.toFixed(4) };
  });
  console.log(JSON.stringify(res, null, 1));
  console.log(errs.slice(0, 6).join('\n'));
  await browser.close();
})();
