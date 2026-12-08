// templates.json → 홈(public/index.html) 템플릿 카드·업종 칩·개수 문구를 다시 쓴다.
//   node scripts/home-cards.mjs
// 카드: <ul id="tpl-grid"> 안의 li.card 전부. 결제 전 선택이 제한되는 템플릿에는 자물쇠 표시.
// 썸네일 /img/shots/<slug>-d.webp(PC) · -m.webp(휴대폰)이 없으면 경고만 한다.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const P = path.join(ROOT, 'public', 'index.html');
const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates.json'), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { one: '한 페이지', multi: '여러 페이지', shop: '쇼핑몰', landing: '랜딩' };
const CAT_ORDER = ['기업형', '쇼핑몰', '병원·뷰티', '교육', '음식·숙박', '전문직·서비스', '사회복지·돌봄', '인력·용역', '포트폴리오'];
const free = list.filter((t) => t.tier !== 'pro'), pro = list.filter((t) => t.tier === 'pro');
// 메인은 유료 고급형을 먼저 보여 준다(유료 전부 → 무료), 각 묶음 안에서는 업종 순서
const base = [...list].sort((a, b) => ((b.tier === 'pro') - (a.tier === 'pro')) || (CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat)));
// 어두운 화면이 몰려 보이지 않게 각 묶음(유료·무료) 안에서 밝은 것·어두운 것을 번갈아 둔다(썸네일 평균 밝기 140 기준)
import { createRequire } from 'node:module';
const sharp = createRequire('C:/Window_DEV/github/bizhelp/package.json')('sharp');
const lum = {};
for (const t of list) { const f = path.join(ROOT, 'public', 'img', 'shots', `${t.slug}-d.webp`); if (!fs.existsSync(f)) { lum[t.slug] = 128; continue; } const st = await sharp(f).stats(); lum[t.slug] = st.channels.slice(0, 3).reduce((a, c, i) => a + c.mean * [0.299, 0.587, 0.114][i], 0); }
const mix = (arr) => { const L = arr.filter((t) => lum[t.slug] >= 140), D = arr.filter((t) => lum[t.slug] < 140), o = []; while (L.length || D.length) { if (L.length) o.push(L.shift()); if (D.length) o.push(D.shift()); } return o; };
const sorted = [...mix(base.filter((t) => t.tier === 'pro')), ...mix(base.filter((t) => t.tier !== 'pro'))];
const missing = [];
const card = (t) => {
  for (const s of ['d', 'm']) if (!fs.existsSync(path.join(ROOT, 'public', 'img', 'shots', `${t.slug}-${s}.webp`))) missing.push(`${t.slug}-${s}`);
  const isPro = t.tier === 'pro';
  return `      <li class="card${isPro ? ' is-pro' : ''}" data-cat="${esc(t.cat)}" data-kind="${esc(t.kind || 'one')}"${isPro ? ' data-tier="pro"' : ''}>
        <a class="card-dev" href="/templates/${t.slug}/" aria-label="${esc(t.name)} 템플릿 미리보기">
          <span class="bw"><span class="bw-bar" aria-hidden="true"><i></i><i></i><i></i><span class="bw-url">m.bizhelp.kr/templates/${t.slug}</span></span><span class="bw-img"><img src="/img/shots/${t.slug}-d.webp" width="640" height="400" alt="" loading="lazy" decoding="async"></span></span>
          <span class="ph" aria-hidden="true"><img src="/img/shots/${t.slug}-m.webp" width="300" height="650" alt="" loading="lazy" decoding="async"></span>${isPro ? '\n          <span class="tier-badge tier-lock" role="img" aria-label="결제 후 선택 가능"><svg class="ic" aria-hidden="true"><use href="#i-lock"/></svg></span>' : ''}
        </a>
        <div class="card-body">
          <p class="card-name">예시 업체 · ${esc(t.name)} <span class="kind-tag">${KIND[t.kind] || '한 페이지'}</span></p>
          <h3>${esc(t.title)}</h3>
          <p class="card-desc">${esc(t.desc)}</p>
          <p class="card-act"><a class="lk" href="/templates/${t.slug}/" tabindex="-1" aria-hidden="true">미리보기 <span aria-hidden="true">↗</span></a>${isPro ? `<a class="pill" href="/order?plan=tpl&amp;tpl=${t.slug}&amp;from=home">결제하고 이 디자인 쓰기</a>` : `<a class="pill" href="/?tpl=${t.slug}#contact">이 디자인으로 상담</a>`}</p>
        </div>
      </li>`;
};

let h = fs.readFileSync(P, 'utf8').replace(/\r\n/g, '\n');
const start = h.indexOf('<ul class="cards" id="tpl-grid">');
const empty = h.indexOf('<li class="card-empty" id="tpl-empty"', start);
if (start < 0 || empty < 0) throw new Error('카드 영역을 찾지 못했어요');
h = h.slice(0, start) + '<ul class="cards" id="tpl-grid">\n' + sorted.map(card).join('\n') + '\n      ' + h.slice(empty);

// 업종 칩
const cats = CAT_ORDER.filter((c) => list.some((t) => t.cat === c));
const chips = [`<button type="button" class="chip is-on" data-cat="all" aria-pressed="true">전체<span>${list.length}</span></button>`,
  ...cats.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="false">${esc(c)}<span>${list.filter((t) => t.cat === c).length}</span></button>`),
  `<button type="button" class="chip" data-cat="pro" aria-pressed="false" aria-label="결제 후 선택 가능한 템플릿 ${pro.length}종"><svg class="ic" aria-hidden="true"><use href="#i-lock"/></svg><span>${pro.length}</span></button>`];
h = h.replace(/(<div class="chips" role="group" aria-label="업종 고르기">)[\s\S]*?(\n\s*<\/div>)/, (m, a, b) => `${a}\n        ${chips.join('\n        ')}${b}`);

// 개수 문구: '템플릿 N종' 류
const N = list.length;
h = h.replace(/템플릿 \d+종/g, `템플릿 ${N}종`).replace(/\d+종 중 /g, `${N}종 중 `).replace(/(\d+)종을 보고 있어요/, `${N}종을 보고 있어요`).replace(/\d+종 모두 보기/, `${N}종 모두 보기`).replace(/<h2 id="h-tpl" class="rv">\d+종 모두,/, `<h2 id="h-tpl" class="rv">${N}종 모두,`);
fs.writeFileSync(P, h);
console.log(`카드 ${list.length}개(무료 ${free.length} · 유료 ${pro.length}), 업종 칩 ${cats.length + 2}개`);
if (missing.length) console.warn('썸네일 없음:', missing.join(', '));
