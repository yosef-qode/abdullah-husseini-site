#!/usr/bin/env node
// فحص اتساق ثابت لـ index.html، بدون أي اعتماديات، وبدون ما يأثر على الصفحة المنشورة.
// بيتشغل محليًا بـ: node scripts/check-site.mjs
// وبيتشغل في الـ CI (شوف .github/workflows/checks.yml) على كل push وكل pull request.
//
// بيتأكد من حاجتين بالذات اتعملوا بالإيد وسهل إنهم يطلعوا من بعض:
//   1. القوائم الثلاث لروابط الأقسام (الشريط، قائمة الموبايل، التذييل) لازم يبقى فيهم نفس الروابط.
//   2. كل رابط واتساب (wa.me) في الصفحة لازم يبقى نفس الرقم ونفس نص الرسالة.
// وبيتأكد كمان إن كل رابط داخلي (#id) ليه عنصر فعلي بنفس الـ id في الصفحة.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'index.html');

let failed = false;
function fail(msg) {
  failed = true;
  console.error('✗ ' + msg);
}
function ok(msg) {
  console.log('✓ ' + msg);
}

const html = await fs.readFile(htmlPath, 'utf8');

// ---------- 1) قوائم روابط الأقسام الثلاث ----------

function extractHrefs(blockRegex, label) {
  const m = html.match(blockRegex);
  if (!m) {
    fail(`لقيتش قائمة "${label}" في index.html`);
    return null;
  }
  const hrefs = [...m[1].matchAll(/<a\s+href="(#[a-z0-9-]+)"/g)].map(x => x[1]);
  if (hrefs.length === 0) fail(`قائمة "${label}" موجودة بس مفيهاش أي رابط #`);
  return hrefs;
}

const desktopNav = extractHrefs(/<ul class="secnav-links">([\s\S]*?)<\/ul>/, 'شريط التنقل (ديسكتوب)');
const mobileNav = extractHrefs(/<details class="nav-mob">[\s\S]*?<ul>([\s\S]*?)<\/ul>/, 'قائمة التنقل (موبايل)');
const footerNav = extractHrefs(/<nav class="foot-nav"[\s\S]*?>([\s\S]*?)<\/nav>/, 'روابط التذييل');

if (desktopNav && mobileNav && footerNav) {
  const asSet = arr => JSON.stringify(arr);
  if (asSet(desktopNav) === asSet(mobileNav) && asSet(desktopNav) === asSet(footerNav)) {
    ok(`القوائم الثلاث متطابقة (${desktopNav.length} رابط: ${desktopNav.join(', ')})`);
  } else {
    fail('القوائم الثلاث مش متطابقة:');
    console.error('  شريط التنقل :', desktopNav.join(', '));
    console.error('  قائمة الموبايل:', mobileNav.join(', '));
    console.error('  التذييل      :', footerNav.join(', '));
  }
}

// ---------- 2) روابط واتساب (wa.me) ----------

const waLinks = [...html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map(m => m[1]);
if (waLinks.length === 0) {
  fail('مفيش أي رابط wa.me في الصفحة');
} else {
  const distinct = [...new Set(waLinks)];
  if (distinct.length === 1) {
    ok(`كل روابط واتساب (${waLinks.length}) متطابقة`);
  } else {
    fail(`روابط واتساب مش متطابقة، لقيت ${distinct.length} نسخة مختلفة:`);
    distinct.forEach(u => console.error('  -', u));
  }
}

// ---------- 3) كل رابط داخلي (#id) له عنصر فعلي ----------

const anchorHrefs = [...new Set([...html.matchAll(/<a\s+[^>]*href="(#[a-z0-9-]+)"/g)].map(m => m[1].slice(1)))];
const ids = new Set([...html.matchAll(/\bid="([a-z0-9-]+)"/g)].map(m => m[1]));
const missing = anchorHrefs.filter(id => !ids.has(id));
if (missing.length === 0) {
  ok(`كل الروابط الداخلية (${anchorHrefs.length}) ليها هدف موجود`);
} else {
  fail(`روابط داخلية هدفها مش موجود: ${missing.map(x => '#' + x).join(', ')}`);
}

// ---------- 4) صفر id مكرر ----------

const idList = [...html.matchAll(/\bid="([a-z0-9-]+)"/g)].map(m => m[1]);
const seen = new Set();
const dup = new Set();
for (const id of idList) {
  if (seen.has(id)) dup.add(id);
  seen.add(id);
}
if (dup.size === 0) {
  ok(`صفر id مكرر (${idList.length} id)`);
} else {
  fail(`id مكرر: ${[...dup].join(', ')}`);
}

console.log('');
if (failed) {
  console.error('فشل الفحص.');
  process.exit(1);
} else {
  console.log('كل الفحوصات عدّت.');
}
