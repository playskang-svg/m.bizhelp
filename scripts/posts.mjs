// posts/*.html → public/posts/<slug>/index.html, public/posts/index.html, posts-index.json(사이트맵용)
//   node scripts/posts.mjs
// 각 글 파일 맨 앞 <!--{ JSON }--> 에 slug, title, h1, desc, keywords, date, cover, coverAlt, faq 를 둔다.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'posts');
const OUT = path.join(ROOT, 'public', 'posts');
const ORIGIN = 'https://m.bizhelp.kr';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const posts = [];
for (const f of (await fs.readdir(SRC)).filter((f) => f.endsWith('.html')).sort()) {
  const raw = await fs.readFile(path.join(SRC, f), 'utf8');
  const m = raw.match(/^<!--(\{[\s\S]*?\})-->\s*/);
  if (!m) throw new Error(`${f}: 맨 앞 <!--{...}--> 정보가 없어요`);
  posts.push({ ...JSON.parse(m[1]), body: raw.slice(m[0].length) });
}
posts.sort((a, b) => (a.date < b.date ? 1 : -1));
// 카테고리: 글 정보의 cats(배열). 없으면 '홈페이지'.
const CATS = ['마케팅', 'SEO', 'AEO', 'GEO', '홈페이지'];
for (const p of posts) p.cats = (p.cats?.length ? p.cats : ['홈페이지']).filter((c) => CATS.includes(c));

const head = (o) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)} | 비즈헬프 웹솔루션</title>
<meta name="description" content="${esc(o.desc)}">
<link rel="canonical" href="${ORIGIN}${o.path}">
<meta property="og:type" content="${o.type || 'article'}">
<meta property="og:site_name" content="비즈헬프 웹솔루션">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.desc)}">
<meta property="og:url" content="${ORIGIN}${o.path}">
<meta property="og:image" content="${ORIGIN}${esc(o.og || '/img/og-home.jpg')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="비즈헬프 웹솔루션 블로그" href="${ORIGIN}/posts/rss.xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/posts.css?v=2">
${o.ld || ''}
</head>
<body>
<header class="ph-top"><div class="ph-in"><a class="ph-brand" href="/"><span class="ph-mark" aria-hidden="true"></span>비즈헬프 <span>웹솔루션</span></a>
<nav aria-label="주요 메뉴"><a href="/posts/"${o.type === 'website' ? ' aria-current="page"' : ''}>블로그</a><a href="/#templates">템플릿</a><a href="/#sians">업체 시안</a><a href="/#price">가격</a><a class="ph-cta" href="/#contact">상담 신청</a></nav></div></header>`;

const FREE = `<aside class="free-box"><p class="free-k">SEO 최적화 웹사이트, 무료 제작</p><p>검색에 잘 걸리게 짜인 우리 업체 소개 페이지를 무료로 먼저 만들어 보세요. 업체 정보와 사진만 넣으면 돼요.</p><a class="btn" href="/free">무료로 만들기</a></aside>`;
const FOOT = `<footer class="ph-foot"><div class="ph-in"><p>운영 애드블스 · 대표 박서희 · 사업자등록번호 479-93-02093</p><p><a href="/terms">이용약관</a> · <a href="/privacy">개인정보처리방침</a> · <a href="https://bizhelp.kr/">bizhelp.kr</a></p></div></footer>
</body>
</html>
`;
const ymd = (d) => d.replace(/-/g, '.');

await fs.mkdir(OUT, { recursive: true });
for (const p of posts) {
  const url = `/posts/${p.slug}/`;
  const ld = `<script type="application/ld+json">${JSON.stringify([
    { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.desc, datePublished: p.date, dateModified: p.date, image: ORIGIN + p.cover, mainEntityOfPage: ORIGIN + url, keywords: p.keywords.join(', '), author: { '@type': 'Organization', name: '비즈헬프 웹솔루션' }, publisher: { '@type': 'Organization', name: '애드블스', url: 'https://bizhelp.kr/' } },
    ...(p.faq?.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
  ]).replace(/</g, '\\u003c')}</script>`;
  const faq = p.faq?.length ? `<section class="faq"><h2>자주 묻는 질문</h2>${p.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>` : '';
  // 함께 볼 글: 같은 분류에서 먼저 고르고(slug 순서로 고정된 자리부터 돌아가며), 모자라면 최신 글
  const same = posts.filter((x) => x !== p && x.cats.some((c) => p.cats.includes(c)));
  const start = same.length ? [...p.slug].reduce((a, ch) => a + ch.charCodeAt(0), 0) % same.length : 0;
  const picks = [...same.slice(start), ...same.slice(0, start)].slice(0, 4);
  for (const x of posts) if (picks.length < 4 && x !== p && !picks.includes(x)) picks.push(x);
  const others = picks.map((x) => `<li><a href="/posts/${x.slug}/">${esc(x.title)}</a></li>`).join('');
  const html = `${head({ ...p, path: url, og: p.cover, ld })}
<main class="post">
<article>
<p class="crumb"><a href="/posts/">블로그</a> · ${p.cats.map((c) => `<a href="/posts/?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join('·')} · <time datetime="${p.date}">${ymd(p.date)}</time></p>
<h1>${p.h1 || esc(p.title)}</h1>
<figure class="cover"><img src="${esc(p.cover)}" width="1280" height="800" alt="${esc(p.coverAlt)}" fetchpriority="high"></figure>
${p.body}
${faq}
${FREE}
${others ? `<nav class="more" aria-label="다른 글"><h2>함께 보면 좋은 글</h2><ul>${others}</ul></nav>` : ''}
</article>
</main>
${FOOT}`;
  await fs.mkdir(path.join(OUT, p.slug), { recursive: true });
  await fs.writeFile(path.join(OUT, p.slug, 'index.html'), html);
}

const list = posts.map((p) => `<li data-cat="${esc(p.cats.join(' '))}"><a href="/posts/${p.slug}/"><img src="${esc(p.cover)}" width="640" height="400" alt="" loading="lazy"><span class="l-c">${p.cats.map(esc).join(' · ')}</span><span class="l-t">${esc(p.title)}</span><span class="l-d">${esc(p.desc)}</span><time datetime="${p.date}">${ymd(p.date)}</time></a></li>`).join('\n');
await fs.writeFile(path.join(OUT, 'index.html'), `${head({ title: '블로그 · 마케팅, SEO·AEO·GEO 검색 노출 이야기', desc: '마케팅과 SEO·AEO·GEO 최신 흐름을 공식 자료로 확인해 사장님 눈높이로 정리해요. 홈페이지 제작비용, 네이버·구글 AI 검색 노출까지.', path: '/posts/', type: 'website' })}
<main class="post list">
<h1>블로그</h1>
<p class="lede">마케팅, SEO, AEO, GEO. 요즘 많이 찾는 검색 노출 이야기를 공식 자료로 확인해서 쉽게 풀어 써요.</p>
<nav class="cats" aria-label="분류"><a href="/posts/" data-c="">전체</a>${CATS.filter((c) => posts.some((p) => p.cats.includes(c))).map((c) => `<a href="/posts/?cat=${encodeURIComponent(c)}" data-c="${esc(c)}">${esc(c)}</a>`).join('')}</nav>
<ul class="plist">
${list}
</ul>
<script>(()=>{const c=new URLSearchParams(location.search).get('cat')||'';document.querySelectorAll('.cats a').forEach(a=>{if(a.dataset.c===c)a.setAttribute('aria-current','page')});if(c)document.querySelectorAll('.plist li').forEach(li=>{li.hidden=!li.dataset.cat.split(' ').includes(c)})})()</script>
${FREE}
</main>
${FOOT}`);

// RSS(네이버 서치어드바이저 제출용): 최신 50편
const rfc = (d) => new Date(d + 'T09:00:00+09:00').toUTCString();
const x = (s) => esc(s).replace(/'/g, '&apos;');
await fs.writeFile(path.join(OUT, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>비즈헬프 웹솔루션 블로그</title>
<link>${ORIGIN}/posts/</link>
<description>홈페이지 문제와 해결 방법, SEO·AEO·GEO 검색 노출 정보</description>
<language>ko</language>
<lastBuildDate>${rfc(posts[0]?.date || '2026-12-11')}</lastBuildDate>
${posts.slice(0, 50).map((p) => `<item><title>${x(p.title)}</title><link>${ORIGIN}/posts/${p.slug}/</link><guid>${ORIGIN}/posts/${p.slug}/</guid><description>${x(p.desc)}</description>${p.cats.map((c) => `<category>${x(c)}</category>`).join('')}<pubDate>${rfc(p.date)}</pubDate></item>`).join('\n')}
</channel>
</rss>
`);

await fs.writeFile(path.join(ROOT, 'posts-index.json'), JSON.stringify(posts.map((p) => ({ slug: p.slug, date: p.date })), null, 2) + '\n');
console.log(`글 ${posts.length}편 → public/posts/`);
