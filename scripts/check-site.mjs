#!/usr/bin/env node
// فحص اتساق ثابت لـ index.html، بدون أي اعتماديات، وبدون ما يأثر على الصفحة المنشورة.
// بيتشغل محليًا بـ: node scripts/check-site.mjs
// وبيتشغل في الـ CI (شوف .github/workflows/checks.yml) على كل push وكل pull request.
//
// الحاجات اللي بتتزامن بالإيد وسهل إنها تطلع من بعض:
//   1. القوائم الثلاث لروابط الأقسام (الشريط، قائمة الموبايل، التذييل) لازم يبقى فيهم نفس الروابط.
//   2. كل رابط واتساب (wa.me) في الصفحة لازم يبقى نفس الرقم ونفس نص الرسالة.
//   3. كل رابط tel: على واحد من الرقمين المعروفين، والنص الظاهر جنبه مطابق للرقم اللي في الـhref،
//      و data-copy مطابق للرقم اللي جنبه، وكل mailto على نفس العنوان والنص الظاهر مطابق له.
//   4. كل ملف محلي (src/href/url() في CSS) لازم يكون موجود فعلًا في المستودع.
//   5. كل <img> عنده alt و width و height.
//   6. title == og:title == twitter:title، و canonical == og:url، و og:image == twitter:image.
// وبيتأكد كمان إن كل رابط داخلي (#id) ليه عنصر فعلي بنفس الـ id في الصفحة، وإن مفيش id مكرر.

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

// النص الظاهر جوه عنصر: نشيل الوسوم ونفك أشهر الكيانات ونوحّد المسافات.
function visibleText(fragment) {
  return fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
// كل الأرقام اللي في نص، ملزوقة ببعض (عشان نقارنها برقم واحد).
const onlyDigits = (s) => (s.match(/\d+/g) || []).join('');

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

// ---------- 3) أرقام التليفون والبريد ----------

// الرقم الدولي (من غير +) ← الرقم المحلي اللي بيتكتب في الصفحة.
const KNOWN_NUMBERS = new Map([
  ['201112124202', '01112124202'],
  ['201066565177', '01066565177'],
]);
const KNOWN_LOCAL = new Set(KNOWN_NUMBERS.values());

const telLinks = [...html.matchAll(/<a\b[^>]*href="tel:([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
if (telLinks.length === 0) {
  fail('مفيش أي رابط tel: في الصفحة');
} else {
  let bad = 0;
  for (const [, href, inner] of telLinks) {
    const intl = href.replace(/[^\d+]/g, '').replace(/^\+/, '');
    const local = KNOWN_NUMBERS.get(intl);
    const shown = onlyDigits(visibleText(inner));
    if (!local) {
      fail(`رابط tel: برقم مش معروف: href="tel:${href}"`);
      bad++;
    } else if (shown && shown !== local) {
      fail(`رابط tel:${href} جنبه نص ظاهر «${visibleText(inner)}» مش مطابق للرقم`);
      bad++;
    }
  }
  if (bad === 0) ok(`كل روابط tel: (${telLinks.length}) على الرقمين المعروفين والنص الظاهر مطابق`);
}

const copyButtons = [...html.matchAll(/<button\b[^>]*data-copy="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
if (copyButtons.length === 0) {
  fail('مفيش أي زر data-copy في الصفحة');
} else {
  let bad = 0;
  for (const [, value, inner] of copyButtons) {
    if (!KNOWN_LOCAL.has(value)) {
      fail(`data-copy="${value}" مش واحد من الرقمين المعروفين`);
      bad++;
      continue;
    }
    const shown = onlyDigits(visibleText(inner));
    if (shown !== value) {
      fail(`data-copy="${value}" جنبه رقم ظاهر «${shown}» مش مطابق`);
      bad++;
    }
  }
  const copyValues = new Set(copyButtons.map(m => m[1]));
  const telValues = new Set(telLinks.map(m => m[1].replace(/[^\d+]/g, '').replace(/^\+/, '')).map(n => KNOWN_NUMBERS.get(n)).filter(Boolean));
  for (const v of copyValues) {
    if (!telValues.has(v)) {
      fail(`data-copy="${v}" مالوش رابط tel: بنفس الرقم`);
      bad++;
    }
  }
  if (bad === 0) ok(`كل أزرار النسخ (${copyButtons.length}) على رقم معروف، مطابقة للي جنبها، وليها رابط اتصال`);
}

const mailLinks = [...html.matchAll(/<a\b[^>]*href="mailto:([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
if (mailLinks.length === 0) {
  fail('مفيش أي رابط mailto في الصفحة');
} else {
  const addresses = [...new Set(mailLinks.map(m => m[1].trim()))];
  if (addresses.length !== 1) {
    fail(`في ${addresses.length} عنوان بريد مختلف: ${addresses.join(', ')}`);
  } else {
    let bad = 0;
    for (const [, addr, inner] of mailLinks) {
      if (visibleText(inner) !== addr.trim()) {
        fail(`رابط mailto:${addr} جنبه نص ظاهر «${visibleText(inner)}» مش مطابق للعنوان`);
        bad++;
      }
    }
    if (bad === 0) ok(`كل روابط البريد (${mailLinks.length}) على نفس العنوان والنص الظاهر مطابق (${addresses[0]})`);
  }
}

// ---------- 4) كل ملف محلي مشار إليه موجود ----------

const localRefs = new Map(); // المسار ← وصف المصدر
const isExternal = (u) =>
  u === '' || u.startsWith('#') || /^(https?:)?\/\//i.test(u) ||
  /^(mailto:|tel:|data:|javascript:)/i.test(u);

for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
  const raw = m[1].trim();
  if (isExternal(raw)) continue;
  const clean = raw.split('#')[0].split('?')[0];
  if (!clean) continue;
  localRefs.set(clean, `index.html → ${raw}`);
}
for (const m of html.matchAll(/style="[^"]*url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
  const raw = m[1].trim();
  if (isExternal(raw)) continue;
  localRefs.set(raw.split('#')[0].split('?')[0], `index.html (style) → url(${raw})`);
}

const cssFiles = ['style.css', 'fonts/fonts.css'];
for (const cssRel of cssFiles) {
  let css;
  try {
    css = await fs.readFile(path.join(root, cssRel), 'utf8');
  } catch {
    fail(`ملف CSS مش موجود: ${cssRel}`);
    continue;
  }
  for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    const raw = m[1].trim();
    if (isExternal(raw)) continue;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(cssRel), raw.split('#')[0].split('?')[0]));
    localRefs.set(resolved, `${cssRel} → url(${raw})`);
  }
}

let missingFiles = 0;
for (const [rel, from] of localRefs) {
  try {
    await fs.access(path.join(root, rel));
  } catch {
    fail(`ملف محلي مش موجود: ${rel}  (${from})`);
    missingFiles++;
  }
}
if (missingFiles === 0) ok(`كل الملفات المحلية المشار إليها (${localRefs.size}) موجودة`);

// ---------- 5) كل صورة عندها alt و width و height ----------

const imgTags = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
if (imgTags.length === 0) {
  fail('مفيش أي <img> في الصفحة');
} else {
  let bad = 0;
  for (const tag of imgTags) {
    const missing = ['alt', 'width', 'height'].filter(a => !new RegExp(`\\s${a}=`).test(tag));
    if (missing.length) {
      const src = (tag.match(/src="([^"]+)"/) || [, '?'])[1];
      fail(`صورة ناقصة ${missing.join(' و ')}: ${src}`);
      bad++;
    }
  }
  if (bad === 0) ok(`كل الصور (${imgTags.length}) عندها alt و width و height`);
}

// ---------- 6) اتساق الميتا ----------

const tagAttr = (re) => {
  const m = html.match(re);
  return m ? m[1].trim() : null;
};
const titleText = visibleText((html.match(/<title>([\s\S]*?)<\/title>/) || [, ''])[1]);
const ogTitle = tagAttr(/<meta\s+property="og:title"\s+content="([^"]*)"/);
const twTitle = tagAttr(/<meta\s+name="twitter:title"\s+content="([^"]*)"/);
const canonical = tagAttr(/<link\s+rel="canonical"\s+href="([^"]*)"/);
const ogUrl = tagAttr(/<meta\s+property="og:url"\s+content="([^"]*)"/);
const ogImage = tagAttr(/<meta\s+property="og:image"\s+content="([^"]*)"/);
const twImage = tagAttr(/<meta\s+name="twitter:image"\s+content="([^"]*)"/);

const titles = { '<title>': titleText, 'og:title': ogTitle, 'twitter:title': twTitle };
const distinctTitles = [...new Set(Object.values(titles).filter(v => v !== null))];
if (Object.values(titles).some(v => v === null)) {
  fail(`عنوان ناقص: ${Object.entries(titles).filter(([, v]) => v === null).map(([k]) => k).join(', ')}`);
} else if (distinctTitles.length === 1) {
  ok('title == og:title == twitter:title');
} else {
  fail(`العناوين مش متطابقة: ${Object.entries(titles).map(([k, v]) => `${k}="${v}"`).join(' | ')}`);
}

if (!canonical || !ogUrl) {
  fail('canonical أو og:url ناقص');
} else if (canonical === ogUrl) {
  ok('canonical == og:url');
} else {
  fail(`canonical ("${canonical}") مش مطابق لـ og:url ("${ogUrl}")`);
}

if (!ogImage || !twImage) {
  fail('og:image أو twitter:image ناقص');
} else if (ogImage === twImage) {
  ok('og:image == twitter:image');
} else {
  fail(`og:image ("${ogImage}") مش مطابق لـ twitter:image ("${twImage}")`);
}

// ---------- 7) كل رابط داخلي (#id) له عنصر فعلي ----------

const anchorHrefs = [...new Set([...html.matchAll(/<a\s+[^>]*href="(#[a-z0-9-]+)"/g)].map(m => m[1].slice(1)))];
const ids = new Set([...html.matchAll(/\bid="([a-z0-9-]+)"/g)].map(m => m[1]));
const missing = anchorHrefs.filter(id => !ids.has(id));
if (missing.length === 0) {
  ok(`كل الروابط الداخلية (${anchorHrefs.length}) ليها هدف موجود`);
} else {
  fail(`روابط داخلية هدفها مش موجود: ${missing.map(x => '#' + x).join(', ')}`);
}

// ---------- 8) صفر id مكرر ----------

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
