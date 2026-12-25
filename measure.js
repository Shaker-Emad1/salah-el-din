const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 3000));
  const res = await page.evaluate(async () => {
    const S = await import('/src/sprites.js');
    const A = await import('/src/artsprites.js');
    const c = document.createElement('canvas'); c.width = 300; c.height = 300;
    const ctx = c.getContext('2d');
    const bbox = () => {
      const d = ctx.getImageData(0, 0, 300, 300).data;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) {
        if (d[(y * 300 + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      return { w: x1 - x0 + 1, h: y1 - y0 + 1, top: y0, bottom: y1 };
    };
    const mk = (type, state) => ({ type, side: 0, sx: 150, sy: 230, x: 150, y: 230, anim: 1, state: state || 'idle', dir: 0, id: 1, hp: 10, maxHp: 10, atkAnim: 0, hitFlash: 0, gx: 0, gy: 0 });
    const out = {};
    ctx.clearRect(0, 0, 300, 300); S.drawUnit(ctx, mk('knight', 'move'), 0); out.knightProc = bbox();
    ctx.clearRect(0, 0, 300, 300); S.drawUnit(ctx, mk('spearman', 'move'), 0); out.spearmanProc = bbox();
    ctx.clearRect(0, 0, 300, 300); A.drawSpearman(ctx, mk('spearman', 'move'), 0); out.spearmanSheet = bbox();
    ctx.clearRect(0, 0, 300, 300); A.drawArcher(ctx, mk('archer', 'move'), 0); out.archerSheet = bbox();
    ctx.clearRect(0, 0, 300, 300); A.drawUnitIdleArt(ctx, mk('knight', 'idle'), 0); out.knightIdleSheet = bbox();
    ctx.clearRect(0, 0, 300, 300); A.drawVillager(ctx, mk('peasant', 'move'), 0); out.villagerArt = bbox();
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await browser.close();
})();
