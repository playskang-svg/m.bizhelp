// templates.json → 홈의 히어로 화면 모음·템플릿 목록·상담 폼 선택지, 템플릿 페이지 OG 태그, sitemap.xml
//   node scripts/build.mjs        (스크린샷은 먼저 scripts/shots.mjs로 만든다)
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const SITE = 'https://m.bizhelp.kr';
const list = JSON.parse(await fs.readFile(path.join(ROOT, 'templates.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const shot = (slug, k) => `/img/shots/${slug}-${k}.webp`;
const has = (p) => existsSync(path.join(PUB, p));

const missingPages = list.filter((t) => !has(`templates/${t.slug}/index.html`)).map((t) => t.slug);
if (missingPages.length) console.warn('템플릿 페이지 없음:', missingPages.join(', '));

// 히어로: 템플릿마다 PC 화면과 휴대폰 화면 두 장, 6단에 번갈아 쌓는다
// 같은 템플릿 두 장이 옆 단에 붙지 않게, 두 번째 장은 거꾸로 된 순서로 넣는다
const frames = [
  ...list.map((t, i) => ({ t, k: i % 2 ? 'm' : 'd' })),
  ...[...list].reverse().map((t) => ({ t, k: list.indexOf(t) % 2 ? 'd' : 'm' })),
].filter(({ t, k }) => has(shot(t.slug, k)));
const cols = Array.from({ length: 6 }, () => []);
frames.forEach((f, i) => cols[i % 6].push(f));
let d = 0;
const hero = cols.map((col) => `    <div class="col">\n${col.map(({ t, k }) => {
  const [w, h] = k === 'd' ? [640, 400] : [300, 650];
  const lazy = d > 17 ? ' loading="lazy"' : '';
  return `      <a class="frame" href="/templates/${t.slug}/" style="--d:${d++ % 18}"><span class="clip"><img src="${shot(t.slug, k)}" width="${w}" height="${h}" alt="${esc(t.title)} 템플릿 ${k === 'd' ? 'PC' : '휴대폰'} 화면"${lazy}></span><span class="strip">${esc(t.title)}</span></a>`;
}).join('\n')}\n    </div>`).join('\n');

const gallery = list.map((t) => `    <li class="tpl" data-cat="${esc(t.cat)}">
      <a class="shot" href="/templates/${t.slug}/" aria-label="${esc(t.title)} 템플릿 미리보기"><img src="${shot(t.slug, 'd')}" width="640" height="400" alt="${esc(t.name)} ${esc(t.title)} 템플릿 첫 화면" loading="lazy"></a>
      <h3>${esc(t.title)} <span>· ${esc(t.name)}</span></h3>
      <p>${esc(t.desc)}</p>
      <div class="tpl-links"><a href="/templates/${t.slug}/">미리보기</a><a href="/?tpl=${t.slug}#contact">이 디자인으로 상담</a></div>
    </li>`).join('\n');

const opts = list.map((t) => `        <option value="${t.slug}">${esc(t.title)} (${esc(t.name)})</option>`).join('\n');

const put = (html, key, inner) => {
  const re = new RegExp(`(<!--${key}:start-->)[\\s\\S]*?(<!--${key}:end-->)`);
  if (!re.test(html)) throw new Error(`표시 없음: ${key}`);
  return html.replace(re, `$1\n${inner}\n$2`);
};
const indexPath = path.join(PUB, 'index.html');
let index = await fs.readFile(indexPath, 'utf8');
index = put(index, 'hero', hero);
index = put(index, 'gallery', gallery);
index = put(index, 'tplopts', opts);
index = index.replace(/템플릿 \d+종/g, `템플릿 ${list.length}종`).replace(/전체 \d+종/, `전체 ${list.length}종`).replace(/\d+종 중/g, `${list.length}종 중`);
await fs.writeFile(indexPath, index);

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
  <url><loc>${SITE}/privacy</loc><lastmod>${today}</lastmod></url>
</urlset>
`);

console.log(`템플릿 ${list.length}종, 히어로 화면 ${frames.length}장, OG 태그 추가 ${og}곳`);
