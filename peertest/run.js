const puppeteer = require('puppeteer-core');
(async () => {
  const stun = process.argv[2] === 'stun';
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--hide-scrollbars'] });
  const ctx = await browser.createBrowserContext();
  const id = 'salah-test-' + Date.now().toString(36);
  const a = await ctx.newPage(), b = await ctx.newPage();
  await a.goto('http://localhost:8190/peertest/index.html', { waitUntil: 'load' });
  await b.goto('http://localhost:8190/peertest/index.html', { waitUntil: 'load' });
  const hostP = a.evaluate((id, stun) => window.host(id, stun), id, stun);
  await new Promise(r => setTimeout(r, 2500));
  const joinP = b.evaluate((id, stun) => window.join(id, stun), id, stun);
  const [h, j] = await Promise.all([hostP, joinP]);
  console.log('STUN=' + stun);
  console.log('host: ' + JSON.stringify(h).slice(0, 400));
  console.log('join: ' + JSON.stringify(j).slice(0, 700));
  const hlog = await a.evaluate(() => window.log);
  console.log('host log: ' + JSON.stringify(hlog).slice(0, 500));
  await browser.close();
})();
