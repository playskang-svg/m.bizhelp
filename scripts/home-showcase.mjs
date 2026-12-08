// 홈 '업종별 대표 화면'(#showcase)을 유료 고급형(P번호) 템플릿으로 채운다.
//   node scripts/home-showcase.mjs [png 폴더]   (png 폴더가 있으면 <slug>-d.png 로 -d2x.webp 도 만든다)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const P = path.join(ROOT, 'public', 'index.html');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates.json'), 'utf8'));
const pro = T.filter((t) => t.tier === 'pro');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CH = [
  { name: '물류·운수', slug: 'p-logi', pick: (t) => (t.inds || []).includes('logi') || t.slug === 'p-corp-factory', text: '영상 위에 화물 조회창을 올리고, 입고부터 배송까지 다섯 단계를 스크롤에 맞춰 보여 줘요. 센터 목록과 운임 견적 폼까지 들어 있어요.' },
  { name: '기업형', slug: 'p-corp-ai', pick: (t) => t.cat === '기업형' || t.slug === 'p-corp-tax' || t.slug === 'p-law', text: '서버실·가공 현장 영상으로 첫 화면을 열고, 작동 방식과 공정을 스크롤로 풀어 줘요. 연혁, 인증, 도입 문의가 이어져요.' },
  { name: '쇼핑몰', slug: 'p-fashion', pick: (t) => t.kind === 'shop', text: '룩북 영상과 상품 목록, 상세, 장바구니 흐름까지 갖췄어요. 원두몰은 용량·분쇄 선택과 정기구독도 있어요.' },
  { name: '병원·뷰티', slug: 'p-dental', pick: (t) => t.cat === '병원·뷰티', text: '진료·시술 과정을 스크롤 영상으로 차례차례 보여 주고, 의료진, 시간표, 예약 버튼을 가까이 두었어요.' },
  { name: '음식·숙박', slug: 'p-dining', pick: (t) => t.cat === '음식·숙박', text: '코스가 완성되는 장면, 객실의 하루를 영상으로 보여 주고 예약 시간대·날짜 조회로 바로 이어져요.' },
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
sec = sec.replace(/<p class="eyebrow rv"><b>01<\/b>(<span class="ln" aria-hidden="true"><\/span>)[^<]*<\/p>/, `<p class="eyebrow rv"><b>01</b>$1유료 고급형 ${pro.length}종</p>`)
  .replace(/<h2 id="h-show" class="rv">[\s\S]*?<\/h2>/, '<h2 id="h-show" class="rv">영상이 움직이는 고급형,<br>업종마다 준비했어요</h2>')
  .replace(/(<p class="lead rv">)[\s\S]*?(<\/p>)/, '$1첫 화면 영상과 스크롤에 맞춰 넘어가는 장면까지 들어간 유료 템플릿이에요. 천천히 내려 보시면 업종별 고급형이 차례로 바뀌어요.$2')
  .replace(/<em id="stage-name">[^<]*<\/em>/, `<em id="stage-name">${CH[0].name}</em>`);
CH.forEach((c, i) => {
  sec = sec.replace(new RegExp(`(<img class="scr[^"]*" data-i="${i}" src=")/img/shots/[a-z0-9-]+-d\\.webp(" srcset=")/img/shots/[a-z0-9-]+-d\\.webp 640w, /img/shots/[a-z0-9-]+-d2x\\.webp 1280w`), `$1/img/shots/${c.slug}-d.webp$2/img/shots/${c.slug}-d.webp 640w, /img/shots/${c.slug}-d2x.webp 1280w`)
    .replace(new RegExp(`(<img class="scr[^"]*" data-i="${i}" src=")/img/shots/[a-z0-9-]+-m\\.webp`), `$1/img/shots/${c.slug}-m.webp`);
  const list = pro.filter(c.pick);
  const li = `<li class="chapter${i === 0 ? ' is-on' : ''}" data-i="${i}" data-name="${c.name}">
          <span class="ch-big" aria-hidden="true">0${i + 1}</span>
          <p class="ch-no"><span class="n">0${i + 1}</span><span>유료 ${list.length}종</span></p>
          <h3>${c.name}</h3>
          <p class="ch-text">${c.text}</p>
          <ul class="ch-names">${list.map((t) => `<li>${esc(t.code)} ${esc(t.title)}</li>`).join('')}</ul>
          <button type="button" class="ch-go" data-go="pro">유료 고급형 ${pro.length}종 보기<svg class="ic" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </li>`;
  sec = sec.replace(new RegExp(`<li class="chapter[^"]*" data-i="${i}"[\\s\\S]*?</li>\\n(?=\\s*(<li class="chapter|</ol>))`), li + '\n');
});
h = h.slice(0, s0) + sec + h.slice(s1);
fs.writeFileSync(P, h);
console.log('showcase:', CH.map((c) => `${c.name}=${c.slug}(${pro.filter(c.pick).length})`).join(', '));
