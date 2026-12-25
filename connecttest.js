const puppeteer = require('puppeteer-core');
(async () => {
  const base = process.argv[2] || 'http://localhost:8205/connect/index.html';
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=swiftshader','--hide-scrollbars'] });
  const ctx = await browser.createBrowserContext();
  const host = await ctx.newPage(), join = await ctx.newPage();
  await host.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await join.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await host.goto(base, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await join.goto(base, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await host.click('#btn-host');
  await new Promise(r => setTimeout(r, 2500));
  const code = await host.$eval('#bigcode', el => el.textContent.trim());
  console.log('code:', code);
  await join.type('#code', code);
  await join.click('#btn-join');
  await new Promise(r => setTimeout(r, 12000));
  const hs = await host.$eval('#status', el => el.textContent.trim());
  const js = await join.$eval('#status', el => el.textContent.trim());
  console.log('host status:', hs);
  console.log('join status:', js);
  const hlog = await host.$eval('#log', el => el.textContent.trim());
  const jlog = await join.$eval('#log', el => el.textContent.trim());
  console.log('host log:', hlog.replace(/\n/g, ' | '));
  console.log('join log:', jlog.replace(/\n/g, ' | '));
  await join.screenshot({ path: '/downloads/connect_page.png' });
  await browser.close();
})();
