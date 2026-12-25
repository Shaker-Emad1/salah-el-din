// Copy the playable web build into www/ for Capacitor. The game is plain ES
// modules plus assets, so a copy is the whole build step.
import { cp, rm, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const out = 'www';
const items = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'src', 'assets', 'icons'];
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const it of items) await cp(it, join(out, it), { recursive: true });
console.log('www built:', (await readdir(out)).join(', '));
