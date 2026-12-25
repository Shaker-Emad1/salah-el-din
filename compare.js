const puppeteer = require('puppeteer-core');
const fs = require('fs');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 760, height: 320, deviceScaleFactor: 2 });
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 3000));
  const dataUrl = await page.evaluate(async () => {
    const S = await import('/src/sprites.js');
    const A = await import('/src/artsprites.js');
    const c = document.createElement('canvas'); c.width = 760; c.height = 320;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d9c49a'; ctx.fillRect(0, 0, 760, 320);
    // ground line
    ctx.strokeStyle = 'rgba(120,90,50,.5)'; ctx.beginPath(); ctx.moveTo(0, 250); ctx.lineTo(760, 250); ctx.stroke();
    const mk = (type, state) => ({ type, side: 0, sx: 0, sy: 0, x: 0, y: 0, anim: 1, state: state || 'idle', dir: 0, id: 1, hp: 10, maxHp: 10, atkAnim: 0, hitFlash: 0, gx: 0, gy: 0 });
    const draw = (fn, x, label) => {
      ctx.save(); ctx.translate(x, 250); ctx.scale(3, 3); fn(ctx, mk(label.startsWith('knight') || label === 'procedural knight' ? 'knight' : label.includes('spear') ? 'spearman' : label.includes('archer') ? 'archer' : 'peasant', label.includes('walk') ? 'move' : 'idle'), 0); ctx.restore();
      ctx.fillStyle = '#3a2a12'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, x, 290);
    };
    // procedural
    ctx.save(); ctx.translate(90, 250); ctx.scale(3, 3); S.drawUnit(ctx, mk('knight', 'move'), 0); ctx.restore();
    ctx.fillStyle = '#3a2a12'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('procedural knight', 90, 290);
    ctx.save(); ctx.translate(210, 250); ctx.scale(3, 3); S.drawUnit(ctx, mk('spearman', 'move'), 0); ctx.restore();
    ctx.fillText('procedural spearman', 210, 290);
    ctx.save(); ctx.translate(340, 250); ctx.scale(3, 3); A.drawSpearman(ctx, mk('spearman', 'move'), 0); ctx.restore();
    ctx.fillText('sheet spearman', 340, 290);
    ctx.save(); ctx.translate(470, 250); ctx.scale(3, 3); A.drawArcher(ctx, mk('archer', 'move'), 0); ctx.restore();
    ctx.fillText('sheet archer', 470, 290);
    ctx.save(); ctx.translate(590, 250); ctx.scale(3, 3); A.drawUnitIdleArt(ctx, mk('knight', 'idle'), 0); ctx.restore();
    ctx.fillText('knight idle (sheet)', 590, 290);
    ctx.save(); ctx.translate(690, 250); ctx.scale(3, 3); A.drawVillager(ctx, mk('peasant', 'move'), 0); ctx.restore();
    ctx.fillText('villager art', 690, 290);
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(process.argv[3] || '/downloads/units_cmp.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('saved');
  await browser.close();
})();
