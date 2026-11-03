// templates.json → 홈(public/index.html)의 템플릿 카드·업종 칩 숫자·상담 폼 선택지·"N종" 문구를 다시 쓴다.
//   node scripts/gallery.mjs            (스크린샷 public/img/shots/<slug>-d.webp·-m.webp가 먼저 있어야 한다)
//   node scripts/gallery.mjs --check    바꾸지 않고 달라지는지만 보고
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const CHECK = process.argv.includes('--check');
const list = JSON.parse(await fs.readFile(path.join(ROOT, 'templates.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const N = list.length;

for (const t of list) for (const k of ['d', 'm']) if (!existsSync(path.join(PUB, 'img', 'shots', `${t.slug}-${k}.webp`))) console.warn('스크린샷 없음:', `${t.slug}-${k}.webp`);

const card = (t) => `      <li class="card" data-cat="${esc(t.cat)}">
        <a class="card-dev" href="/templates/${t.slug}/" aria-label="${esc(t.name)} 템플릿 미리보기">
          <span class="bw"><span class="bw-bar" aria-hidden="true"><i></i><i></i><i></i><span class="bw-url">m.bizhelp.kr/templates/${t.slug}</span></span><span class="bw-img"><img src="/img/shots/${t.slug}-d.webp" width="640" height="400" alt="" loading="lazy" decoding="async"></span></span>
          <span class="ph" aria-hidden="true"><img src="/img/shots/${t.slug}-m.webp" width="300" height="650" alt="" loading="lazy" decoding="async"></span>
        </a>
        <div class="card-body">
          <p class="card-name">예시 업체 · ${esc(t.name)}</p>
          <h3>${esc(t.title)}</h3>
          <p class="card-desc">${esc(t.desc)}</p>
          <p class="card-act"><a class="lk" href="/templates/${t.slug}/" tabindex="-1" aria-hidden="true">미리보기 <span aria-hidden="true">↗</span></a><a class="pill" href="/?tpl=${t.slug}#contact">이 디자인으로 상담</a></p>
        </div>
      </li>
`;

const p = path.join(PUB, 'index.html');
const raw = await fs.readFile(p, 'utf8');
const CRLF = raw.includes('\r\n');
const before = raw.replace(/\r\n/g, '\n');
let s = before;

// 1 카드 묶음: 첫 카드부터 "찾는 업종이 없어요"(없으면 "찾는 업종이 없나요" 타일) 앞까지
const a = s.indexOf('      <li class="card" data-cat=');
let b = s.indexOf('      <li class="card-empty"');
if (b < 0) b = s.indexOf('      <li class="card-cta"');
if (a < 0 || b < a) throw new Error('카드 영역을 찾지 못했어요');
s = s.slice(0, a) + list.map(card).join('') + s.slice(b);

// 2 칩 숫자 (새 업종은 마지막 칩 뒤에 더한다)
const counts = {};
for (const t of list) counts[t.cat] = (counts[t.cat] || 0) + 1;
s = s.replace(/(<button type="button" class="chip is-on" data-cat="all" aria-pressed="true">전체<span>)\d+(<\/span>)/, `$1${N}$2`);
for (const [cat, n] of Object.entries(counts)) {
  const re = new RegExp(`(<button type="button" class="chip" data-cat="${rx(cat)}" aria-pressed="false">${rx(cat)}<span>)\\d+(</span>)`);
  if (re.test(s)) s = s.replace(re, `$1${n}$2`);
  else {
    const chips = [...s.matchAll(/ *<button type="button" class="chip" data-cat="[^"]+" aria-pressed="false">[^<]+<span>\d+<\/span><\/button>\n/g)];
    const last = chips[chips.length - 1];
    s = s.slice(0, last.index + last[0].length) + `        <button type="button" class="chip" data-cat="${esc(cat)}" aria-pressed="false">${esc(cat)}<span>${n}</span></button>\n` + s.slice(last.index + last[0].length);
  }
}
// 쇼케이스 "N종 보기"
s = s.replace(/(class="ch-go"[^>]*data-go="([^"]+)"[^>]*>[^<]*?)\d+(종 보기)/g, (m, pre, cat, post) => (counts[cat] ? `${pre}${counts[cat]}${post}` : m));

// 3 상담 폼 선택지 (첫 "아직 안 골랐어요"는 남긴다)
s = s.replace(/(<select id="f-tpl" name="tpl">\s*<option value="">[^<]*<\/option>\n)[\s\S]*?(\n *<\/select>)/, (m, head, tail) => head + list.map((t) => `              <option value="${t.slug}">${esc(t.title)} (${esc(t.name)})</option>`).join('\n') + tail);

// 4 전체 개수 문구
for (const re of [/템플릿 (\d+)종/g, /(\d+)종 모두/g, /(\d+)종을 보고/g, /(\d+)종 중 /g, /(\d+)종에서 고르/g, /(\d+)종에서 골라/g]) s = s.replace(re, (m, n) => m.replace(n, String(N)));

if (s === before) console.log('바뀐 곳 없음');
else if (CHECK) {
  const bl = before.split('\n'), sl = s.split('\n');
  let first = -1; for (let i = 0; i < Math.max(bl.length, sl.length); i++) if (bl[i] !== sl[i]) { first = i; break; }
  console.log(`줄 수 ${bl.length} → ${sl.length}, 첫 차이 ${first + 1}번째 줄: ${(bl[first] || '').slice(0, 80)} → ${(sl[first] || '').slice(0, 80)}`);
} else {
  await fs.writeFile(p, CRLF ? s.replace(/\n/g, '\r\n') : s);
  console.log(`카드 ${N}장, 업종 ${Object.keys(counts).length}개 → public/index.html`);
}
