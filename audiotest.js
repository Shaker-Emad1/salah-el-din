const puppeteer = require('puppeteer-core');
const fs = require('fs');
(async () => {
  const url = process.argv[2] || 'http://localhost:8179/?auto=1';
  const out = process.argv[3] || '/downloads/sfx_demo.wav';
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-gl=swiftshader',
      '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars']
  });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0, 200)));
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 2500));
  const res = await page.evaluate(async () => {
    const mod = await import('/src/audio.js');
    const r = await mod.renderDemo();
    const bytes = new Uint8Array(r.wav);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { b64: btoa(bin), marks: r.marks, duration: r.duration };
  });
  fs.writeFileSync(out, Buffer.from(res.b64, 'base64'));
  console.log('marks', JSON.stringify(res.marks), 'dur', res.duration, 'bytes', fs.statSync(out).size);
  console.log(logs.join('\n'));
  await browser.close();
})();
