// 블로그 → 웹사이트형 템플릿. 블로그 글 하나의 내용을 거의 그대로 살려 업체 홈페이지처럼 보여 준다.
// 사용: node scripts/blog-site.mjs blog-sites/<슬러그>.json  → public/b/<슬러그>/index.html (사진은 같은 폴더에 미리 넣어 둔다)
// 데이터 형식은 blog-sites/surinam-sj5e7.json 참고. 원문 블로그와 글이 겹치므로 noindex로 둔다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const file = process.argv[2];
if (!file) throw new Error('사용: node scripts/blog-site.mjs blog-sites/<슬러그>.json');
const d = JSON.parse(readFileSync(file, 'utf8'));
const slug = basename(file, '.json');
const root = join(dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const out = join(root, 'public', 'b', slug);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tel = d.phone.replace(/\D/g, '');
const url = `https://m.bizhelp.kr/b/${slug}/`;
const paras = (ps) => ps.map((p) => `<p>${esc(p)}</p>`).join('');
const fig = (img, cap, cls = '') => (img ? `<figure class="${cls}"><img src="${esc(img)}" alt="${esc(cap)}" loading="${cls === 'hero-img' ? 'eager' : 'lazy'}" decoding="async"><figcaption>▲ ${esc(cap)}</figcaption></figure>` : '');

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(d.name)} | ${esc(d.headline)}</title>
<meta name="description" content="${esc(d.summary)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(d.name)} | ${esc(d.headline)}">
<meta property="og:description" content="${esc(d.summary)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}${esc(d.ogImage)}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/b/blog-site.css">
<style>:root{--accent:${esc(d.color)}}</style>
</head>
<body>
<header class="top">
  <a class="brand" href="#top">${esc(d.name)}</a>
  <nav>${d.sections.map((s, i) => `<a href="#s${i + 1}">${esc(s.nav)}</a>`).join('')}</nav>
  <a class="top-call" href="tel:${tel}">전화 상담</a>
</header>

<main id="top">
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow">${esc(d.area)}</p>
      <h1>${esc(d.headline)}</h1>
      <p class="lead">${esc(d.summary)}</p>
      <div class="cta">
        <a class="btn" href="tel:${tel}">${esc(d.phone)} 전화하기</a>
        <a class="btn ghost" href="sms:${tel}">문자 문의</a>
      </div>
      <ul class="badges">${d.badges.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    </div>
    ${fig(d.heroImage, d.heroCaption, 'hero-img')}
  </section>

  <section class="services" aria-label="서비스">
    ${d.services.map(([t, s]) => `<div><strong>${esc(t)}</strong><span>${esc(s)}</span></div>`).join('')}
  </section>

  <section class="intro">
    <p class="note">💡 핵심 한 줄 요약</p>
    <p class="intro-lead">${esc(d.oneLine)}</p>
    ${paras(d.intro)}
  </section>

  <nav class="toc" aria-label="목차">
    <p>이런 증상이라면 먼저 읽어 보세요</p>
    <ol>${d.sections.map((s, i) => `<li><a href="#s${i + 1}">${esc(s.title)}</a></li>`).join('')}</ol>
  </nav>

  ${d.sections.map((s, i) => `<section class="article${i % 2 ? ' flip' : ''}" id="s${i + 1}">
    <div class="article-text">
      <p class="num">${String(i + 1).padStart(2, '0')}</p>
      <h2>${esc(s.title)}</h2>
      ${paras(s.body)}
      ${s.tip ? `<p class="tip">✅ ${esc(s.tip)}</p>` : ''}
    </div>
    ${fig(s.img, s.cap)}
  </section>`).join('\n  ')}

  <section class="check">
    <h2>전화 전에 이것만 봐 두세요</h2>
    <ul>${d.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
  </section>

  <section class="tools">
    <h2>상태에 맞춰 장비를 고릅니다</h2>
    <div>${d.tools.map(([t, s]) => `<div><strong>${esc(t)}</strong><span>${esc(s)}</span></div>`).join('')}</div>
  </section>

  <section class="areas">
    <h2>방문 지역</h2>
    <p>${esc(d.areaNote)}</p>
    <ul>${d.areas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
  </section>

  <section class="contact" id="contact">
    ${fig(d.bannerImage, d.bannerCaption, 'banner')}
    <h2>${esc(d.contactTitle)}</h2>
    ${paras(d.contact)}
    <div class="cta">
      <a class="btn" href="tel:${tel}">${esc(d.phone)} 전화하기</a>
      <a class="btn ghost" href="sms:${tel}">문자 문의</a>
      <button class="btn ghost" type="button" id="share">링크 공유</button>
    </div>
  </section>
</main>

<footer>
  <p>${esc(d.name)} · ${esc(d.phone)}</p>
  ${d.source ? `<p><a href="${esc(d.source)}" rel="noopener" target="_blank">원문 블로그 글 보기</a></p>` : ''}
  <p class="made">이 페이지는 <a href="https://m.bizhelp.kr/">비즈헬프 홈페이지 제작</a>으로 만들었어요.</p>
</footer>

<a class="dock" href="tel:${tel}">📞 ${esc(d.phone)} 바로 전화</a>

<script>
document.getElementById('share').addEventListener('click', async () => {
  const data = { title: document.title, url: location.href };
  try { if (navigator.share) return await navigator.share(data); await navigator.clipboard.writeText(location.href); alert('주소를 복사했어요.'); } catch {}
});
</script>
</body>
</html>
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
console.log('wrote', join(out, 'index.html'));
