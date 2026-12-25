const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--autoplay-policy=no-user-gesture-required','--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 3000));
  const res = await page.evaluate(async () => {
    const A = await import('/src/audio.js');
    A.unlock();
    const out = {};
    const peakOf = async (ms) => { let p = 0; for (let i = 0; i < ms / 20; i++) { await new Promise(r => setTimeout(r, 20)); p = Math.max(p, A.level()); } return +p.toFixed(4); };
    for (const name of ['sword','bow','thud','coin','ready','alarm']) {
      A.play(name);
      out[name] = await peakOf(900);
      await new Promise(r => setTimeout(r, 400));
    }
    const r = window.__r;
    out.cam = { x: Math.round(r.cam.x), y: Math.round(r.cam.y), z: +r.cam.zoom.toFixed(2) };
    A.play('sword', r.cam.x, r.cam.y, r.cam.x, r.cam.y, r.cam.zoom);
    out.swordAtCam = await peakOf(900);
    A.play('sword', r.cam.x + 600, r.cam.y, r.cam.x, r.cam.y, r.cam.zoom);
    out.swordFar = await peakOf(900);
    return out;
  });
  console.log(JSON.stringify(res));
  await browser.close();
})();
