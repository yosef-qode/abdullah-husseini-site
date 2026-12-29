import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const API = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Noto+Naskh+Arabic:wght@400;600&display=swap';

// المسارات نسبية لمكان السكربت نفسه (v1/tools/)، مش لمجلد المستخدم،
// عشان تشتغل من أي نسخة متكلونة من المستودع على أي جهاز.
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const v1Dir = path.join(scriptDir, '..');
const outDir = path.join(v1Dir, 'assets/fonts');
const cssPath = path.join(v1Dir, 'assets/fonts.css');

const res = await fetch(API, { headers: { 'User-Agent': UA } });
if (!res.ok) throw new Error('google fonts ' + res.status);
const css = await res.text();

const blocks = css.split('@font-face').slice(1).map(b => '@font-face' + b.slice(0, b.indexOf('}') + 1));
const keep = [];
for (const b of blocks) {
  const range = (b.match(/unicode-range:\s*([^;]+);/) || [])[1] || '';
  const isArabic = /U\+0600-06FF|U\+0750-077F|U\+08A0|U\+FB50|U\+FE70/.test(range);
  const isLatin = /U\+0000-00FF/.test(range);
  if (!range || isArabic || isLatin) keep.push(b);
}
await fs.mkdir(outDir, { recursive: true });

let out = '';
let n = 0, bytes = 0, failed = 0;
for (const b of keep) {
  const m = b.match(/url\((https:\/\/[^)]+\.woff2)\)/);
  if (!m) continue;
  const url = m[1];
  try {
    const fontRes = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!fontRes.ok) throw new Error('status ' + fontRes.status);
    const buf = Buffer.from(await fontRes.arrayBuffer());
    const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12) + '.woff2';
    await fs.writeFile(path.join(outDir, name), buf);
    bytes += buf.length; n++;
    out += b.replace(m[1], './fonts/' + name) + '\n';
  } catch (err) {
    failed++;
    console.error('failed to fetch font:', url, '-', err.message);
  }
}
if (failed > 0) {
  console.error(`${failed} font(s) failed; not overwriting ${cssPath} to avoid a partially-broken stylesheet.`);
  process.exitCode = 1;
} else {
  await fs.writeFile(cssPath, out);
}
console.log('faces:', n, 'total KB:', Math.round(bytes / 1024), 'css bytes:', out.length);
