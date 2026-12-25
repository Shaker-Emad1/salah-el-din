const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--autoplay-policy=no-user-gesture-required','--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 2500));
  const res = await page.evaluate(async () => {
    const A = await import('/src/audio.js'); A.unlock();
    const r = window.__r, g = window.__game;
    const pk = async (ms) => { let p = 0; for (let i = 0; i < ms / 20; i++) { await new Promise(q => setTimeout(q, 20)); p = Math.max(p, A.level()); } return +p.toFixed(3); };
    const out = { cam: [Math.round(r.cam.x), Math.round(r.cam.y), +r.cam.zoom.toFixed(2)] };
    A.play('sword', r.cam.x, r.cam.y, r.cam.x, r.cam.y, r.cam.zoom); out.gainAtCam = +A.lastGain().toFixed(2); out.pkAtCam = await pk(400);
    await new Promise(q => setTimeout(q, 300));
    A.play('sword', r.cam.x + 500, r.cam.y, r.cam.x, r.cam.y, r.cam.zoom); out.gain500 = +A.lastGain().toFixed(2);
    A.play('sword', r.cam.x + 1400, r.cam.y, r.cam.x, r.cam.y, r.cam.zoom); out.gain1400 = +A.lastGain().toFixed(2);
    return out;
  });
  console.log(JSON.stringify(res));
  await browser.close();
})();
