// templates.json → 템플릿 페이지 OG 태그, sitemap.xml
//   node scripts/build.mjs        (스크린샷은 먼저 scripts/shots.mjs로 만든다)
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const SITE = 'https://m.bizhelp.kr';
const list = JSON.parse(await fs.readFile(path.join(ROOT, 'templates.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const has = (p) => existsSync(path.join(PUB, p));

const missingPages = list.filter((t) => !has(`templates/${t.slug}/index.html`)).map((t) => t.slug);
if (missingPages.length) console.warn('템플릿 페이지 없음:', missingPages.join(', '));

// 홈(public/index.html)의 템플릿 카드·업종 칩 숫자·상담 폼 선택지는 2026-11-03 리디자인부터 직접 고친다.
// 템플릿을 더하면 그 세 곳과 쇼케이스를 함께 고칠 것.

// 템플릿 페이지마다 공유 미리보기(OG) — 이미 있으면 건드리지 않는다
let og = 0;
for (const t of list) {
  const p = path.join(PUB, 'templates', t.slug, 'index.html');
  if (!existsSync(p) || !has(`img/shots/${t.slug}-og.jpg`)) continue;
  let html = await fs.readFile(p, 'utf8');
  if (html.includes('property="og:image"')) continue;
  const tags = `<meta property="og:type" content="website">
<meta property="og:title" content="${esc(t.title)} 홈페이지 템플릿 · 비즈헬프">
<meta property="og:description" content="${esc(t.desc)}">
<meta property="og:url" content="${SITE}/templates/${t.slug}/">
<meta property="og:image" content="${SITE}/img/shots/${t.slug}-og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
`;
  html = html.replace(/<\/head>/i, `${tags}</head>`);
  await fs.writeFile(p, html);
  og++;
}

const today = new Date().toISOString().slice(0, 10);
await fs.writeFile(path.join(PUB, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE}/blog</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE}/detail</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE}/privacy</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE}/terms</loc><lastmod>${today}</lastmod></url>
</urlset>
`);

console.log(`템플릿 ${list.length}종, OG 태그 추가 ${og}곳`);
