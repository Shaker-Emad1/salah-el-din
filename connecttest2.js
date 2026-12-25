const puppeteer = require('puppeteer-core');
const args = ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--hide-scrollbars'];
(async () => {
  const url = process.argv[2];
  const A = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const host = await A.newPage();
  await host.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 2500));
  await host.click('#btn-host');
  await new Promise(r => setTimeout(r, 2500));
  const code = await host.$eval('#bigcode', el => el.textContent.trim());
  console.log('code', code);
  const B = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args });
  const join = await B.newPage();
  await join.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await new Promise(r => setTimeout(r, 2500));
  await join.type('#code', code);
  await join.click('#btn-join');
  for (let i = 0; i < 6; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const hs = await host.$eval('#status', el => el.textContent.trim()).catch(e => 'x');
    const js = await join.$eval('#status', el => el.textContent.trim()).catch(e => 'x');
    console.log(i, 'H:', hs, '| J:', js);
    if (/متصل/.test(hs) && /متصل/.test(js)) break;
  }
  await join.screenshot({ path: '/downloads/connect_page.png' });
  await A.close(); await B.close();
})();
