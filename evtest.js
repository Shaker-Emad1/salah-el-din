const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--autoplay-policy=no-user-gesture-required','--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 3000));
  const res = await page.evaluate(async () => {
    const A = await import('/src/audio.js');
    A.unlock();
    const g = window.__game, calls = {}, peaks = {};
    const inner = g.onSfx;
    g.onSfx = (n, x, y) => { calls[n] = (calls[n] || 0) + 1; inner(n, x, y); };
    const sample = async (label, ms) => {
      let pk = 0;
      for (let i = 0; i < ms / 40; i++) { await new Promise(r => setTimeout(r, 40)); pk = Math.max(pk, A.level()); }
      peaks[label] = +pk.toFixed(4);
    };
    g.emit('placed', { building: { side: 0, gx: 20, gy: 40, size: 1, type: 'house' } });
    await sample('build', 400);
    g.emit('built', { building: { side: 0, gx: 20, gy: 40, size: 1, type: 'house' } });
    await sample('built', 400);
    g.emit('trained', { unit: { side: 0, type: 'spearman' } });
    await sample('ready', 500);
    g.emit('wave', { n: 2 });
    await sample('alarm', 1400);
    g.emit('destroyed', { building: { side: 1, gx: 30, gy: 30, size: 2, type: 'house' } });
    await sample('rumble', 900);
    // mute check: with the bus muted the meter must fall silent
    A.setMuted(true);
    g.emit('placed', { building: { side: 0, gx: 21, gy: 41, size: 1, type: 'house' } });
    await sample('muted', 500);
    A.setMuted(false);
    return { calls, peaks };
  });
  console.log(JSON.stringify(res));
  console.log(errs.join('\n'));
  await browser.close();
})();
