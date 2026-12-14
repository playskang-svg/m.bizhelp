// 홈 '업종별 대표 화면'(#showcase)을 유료(P번호) 템플릿으로 채운다.
//   node scripts/home-showcase.mjs [png 폴더]   (png 폴더가 있으면 <slug>-d.png 로 -d2x.webp 도 만든다)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const P = path.join(ROOT, 'public', 'index.html');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates.json'), 'utf8'));
const pro = T.filter((t) => t.tier === 'pro');
const bySlug = Object.fromEntries(T.map((t) => [t.slug, t]));
const has = (f) => fs.existsSync(path.join(ROOT, 'public', 'img', 'shots', f));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 밝은 화면과 어두운 화면을 번갈아, 무료(영상 포함)와 유료를 섞어 보여 준다(2026-12-08 사용자: 어두운 템플릿만 보이지 않게).
const CH = [
  { name: '인테리어·시공', slug: 'p-interior', pick: (t) => /interior|home-service/.test(t.slug), text: '완공 사진과 시공 과정을 넓게 보여 주고, 평형별 견적 문의와 현장 상담 예약으로 이어져요.' },
  { name: '물류·기업', slug: 'p-logi', pick: (t) => t.cat === '기업형' || (t.inds || []).includes('logi'), text: '화물 조회창을 첫 화면에 두고, 입고부터 배송까지 단계를 차례로 보여 줘요. 연혁, 인증, 견적 문의가 이어져요.' },
  { name: '병원·뷰티', slug: 'p-dental', pick: (t) => t.cat === '병원·뷰티', text: '진료·시술 과정을 차례차례 보여 주고, 의료진, 시간표, 예약 버튼을 가까이 두었어요.' },
  { name: '인력·돌봄', slug: 'staff-agency', pick: (t) => t.cat === '인력·용역' || t.cat === '사회복지·돌봄', text: '새벽 현장 배차부터 출근, 정산까지. 어르신 수업과 주간보호, 방문요양 센터의 하루도 실제 장면처럼 보여 줘요.' },
  { name: '교육·키즈', slug: 'p-kids', pick: (t) => t.cat === '교육', text: '수업 시간표와 선생님, 체험 신청을 한 흐름으로 묶었어요. 아이 사진 앨범과 공지도 들어가요.' },
  { name: '음식·쇼핑', slug: 'p-cafe', pick: (t) => t.cat === '음식·숙박' || t.kind === 'shop', text: '메뉴와 공간, 상품 목록과 장바구니, 예약 시간대까지. 원두몰은 용량·분쇄 선택과 정기구독도 있어요.' },
];

const shots = process.argv[2];
if (shots) {
  const sharp = createRequire('C:/Window_DEV/github/bizhelp/package.json')('sharp');
  for (const c of CH) {
    const src = path.join(shots, `${c.slug}-d.png`);
    if (fs.existsSync(src)) await sharp(src).resize(1280, 800).webp({ quality: 80 }).toFile(path.join(ROOT, 'public', 'img', 'shots', `${c.slug}-d2x.webp`));
  }
}

let h = fs.readFileSync(P, 'utf8').replace(/\r\n/g, '\n');
const s0 = h.indexOf('<section class="sec showcase" id="showcase"');
const s1 = h.indexOf('</section>', s0);
let sec = h.slice(s0, s1);
sec = sec.replace(/<p class="eyebrow rv"><b>01<\/b>(<span class="ln" aria-hidden="true"><\/span>)[^<]*<\/p>/, `<p class="eyebrow rv"><b>01</b>$1업종별 대표 화면</p>`)
  .replace(/<h2 id="h-show" class="rv">[\s\S]*?<\/h2>/, '<h2 id="h-show" class="rv">살아 숨 쉬는 듯한 홈페이지,<br>업종마다 준비했어요</h2>')
  .replace(/(<p class="lead rv">)[\s\S]*?(<\/p>)/, '$1천천히 내려 보세요. 업종마다 다른 템플릿이 차례로 펼쳐져요.$2')
  .replace(/<em id="stage-name">[^<]*<\/em>/, `<em id="stage-name">${CH[0].name}</em>`);
sec = sec.replace(/<span>\/ \d+<\/span>/, `<span>/ ${String(CH.length).padStart(2, '0')}</span>`);
const lap = CH.map((c, i) => `<img class="scr${i ? '' : ' is-on'}" data-i="${i}" data-slug="${c.slug}" src="/img/shots/${c.slug}-d.webp"${has(`${c.slug}-d2x.webp`) ? ` srcset="/img/shots/${c.slug}-d.webp 640w, /img/shots/${c.slug}-d2x.webp 1280w" sizes="(min-width: 960px) 540px, (min-width: 640px) 360px, 80vw"` : ''} width="640" height="400" alt="" loading="lazy" decoding="async">`).join('\n              ');
const ph = CH.map((c, i) => `<img class="scr${i ? '' : ' is-on'}" data-i="${i}" src="/img/shots/${c.slug}-m.webp" width="300" height="650" alt="" loading="lazy" decoding="async">`).join('\n              ');
sec = sec.replace(/(<div class="laptop-glass">)[\s\S]*?(<\/div><\/div>\s*<div class="laptop-base">)/, `$1\n              ${lap}\n            $2`)
  .replace(/(<div class="phone-glass">)[\s\S]*?(\n\s*<\/div>\s*<\/div>)/, `$1\n              ${ph}$2`);
const chs = CH.map((c, i) => {
  const list = T.filter(c.pick).sort((a, b) => (b.tier === 'pro') - (a.tier === 'pro'));
  const f = bySlug[c.slug];
  return `<li class="chapter${i === 0 ? ' is-on' : ''}" data-i="${i}" data-name="${c.name}">
          <span class="ch-big" aria-hidden="true">0${i + 1}</span>
          <p class="ch-no"><span class="n">0${i + 1}</span><span>${list.length}종</span></p>
          <h3>${c.name}</h3>
          <p class="ch-text">${c.text}</p>
          <ul class="ch-names">${list.slice(0, 8).map((t) => `<li>${esc(t.title)}</li>`).join('')}</ul>
          <button type="button" class="ch-go" data-go="${esc(f.cat)}">${esc(f.title)} 미리보기<svg class="ic" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </li>`;
}).join('\n        ');
sec = sec.replace(/(<ol class="chapters"[^>]*>)[\s\S]*?(<\/ol>)/, `$1\n        ${chs}\n      $2`);
h = h.slice(0, s0) + sec + h.slice(s1);
fs.writeFileSync(P, h);
console.log('showcase:', CH.map((c) => `${c.name}=${c.slug}(${T.filter(c.pick).length})`).join(', '));
