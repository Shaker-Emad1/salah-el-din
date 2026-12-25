const puppeteer = require('puppeteer-core');
const fs = require('fs');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d10"/><stop offset="1" stop-color="#120c07"/></linearGradient>
    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d18a"/><stop offset="1" stop-color="#a4762c"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <path d="M256 74 L410 124 V286 C410 384 336 438 256 466 C176 438 102 384 102 286 V124 Z" fill="url(#g1)" stroke="#3a2a12" stroke-width="12"/>
  <path d="M256 116 L372 152 V284 C372 358 316 400 256 422 C196 400 140 358 140 284 V152 Z" fill="#1d2a1c" opacity=".9"/>
  <path d="M256 190 l26 56 60 7 -45 41 11 60 -52 -30 -52 30 11 -60 -45 -41 60 -7 z" fill="#f0d18a"/>
</svg>`;
const maskable = svg.replace('<rect width="512" height="512" fill="url(#bg)"/>', '<rect width="512" height="512" fill="#171310"/><g transform="translate(256,256) scale(0.78) translate(-256,-256)"><rect width="512" height="512" fill="url(#bg)"/></g>');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const shot = async (markup, size, out) => {
    await p.setViewport({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await p.screenshot({ path: out, omitBackground: true });
  };
  await shot(svg, 192, 'icons/icon-192.png');
  await shot(svg, 512, 'icons/icon-512.png');
  await shot(maskable, 512, 'icons/maskable-512.png');
  await shot(svg, 180, 'icons/apple-touch-icon.png');
  await b.close();
  for (const f of ['icon-192.png','icon-512.png','maskable-512.png','apple-touch-icon.png']) console.log(f, fs.statSync('icons/'+f).size);
})();
