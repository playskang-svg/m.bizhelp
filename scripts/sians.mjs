// sians.json → 홈(public/index.html)의 "업체별 시안" 카드 묶음을 다시 쓴다.
//   node scripts/sians.mjs
// 시안은 구매 전이라 첫 화면 미리보기만 만든다(전체 페이지는 결제 뒤 제작).
// 카드에 필요한 그림: shotD(PC 640x400), shotD2x(1280x800), shotM(휴대폰 300x650)
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const list = JSON.parse(await fs.readFile(path.join(ROOT, 'sians.json'), 'utf8')).filter((s) => s.status === 'preview' || s.status === 'work');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const card = (s) => `      <li class="sian" data-slug="${esc(s.slug)}"${s.status === 'work' ? ` data-url="${esc(s.url)}"` : ''}>
        <button type="button" class="sian-dev" data-open="${esc(s.slug)}" aria-label="${esc(s.name)} 시안 크게 보기">
          <span class="bw"><span class="bw-bar" aria-hidden="true"><i></i><i></i><i></i><span class="bw-url">${esc(s.url ? s.url.replace(/^https?:\/\//, '').replace(/\/$/, '') : 'm.bizhelp.kr/' + s.slug)}</span></span><span class="bw-img"><img src="${esc(s.shotD)}" width="640" height="400" alt="" loading="lazy" decoding="async"></span></span>
          <span class="ph" aria-hidden="true"><img src="${esc(s.shotM)}" width="300" height="650" alt="" loading="lazy" decoding="async"></span>
        </button>
        <div class="sian-body">
          <p class="sian-tag">${s.status === 'work' ? `<span>${esc(s.category || '개발')}</span><span>운영 중</span>` : '<span>제작 검토</span><span>시안 제안</span>'}</p>
          <h3>${esc(s.name)}</h3>
          <p class="sian-ind">${esc(s.industry)} · ${esc(s.region)}</p>
          ${s.status === 'work' ? `<p class="sian-price"><b>${esc(s.note || '실제 운영 사이트')}</b></p>` : '<p class="sian-price"><b>개발비 0원</b> · 월 49,000원(프리미엄)</p>'}
          <p class="sian-act"><button type="button" class="lk" data-open="${esc(s.slug)}">크게 보기</button>${s.status === 'work' ? `<a class="pill" href="${esc(s.url)}" target="_blank" rel="noopener">사이트 보기 ↗</a>` : `<a class="pill" href="/sian/${esc(s.slug)}/?req=1">제작 의뢰</a>`}</p>
        </div>
        <template class="sian-more">
          <p class="sm-sum">${esc(s.summary)}</p>
          <ul class="sm-hl">${(s.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
          <div class="sm-shots"><img src="${esc(s.shotD2x || s.shotD)}" width="1280" height="800" alt="${esc(s.name)} ${s.status === 'work' ? '홈페이지' : '홈페이지 시안'} PC 첫 화면"><img src="${esc(s.shotM)}" width="300" height="650" alt="${esc(s.name)} ${s.status === 'work' ? '홈페이지' : '홈페이지 시안'} 휴대폰 첫 화면"></div>${(s.extraShots || []).map((x) => `<figure class="sm-extra"><img src="${esc(x.src)}" width="1280" height="800" alt="${esc(x.alt)}" loading="lazy"><figcaption>${esc(x.cap || '')}</figcaption></figure>`).join('')}
        </template>
      </li>
`;

const p = path.join(ROOT, 'public', 'index.html');
const raw = await fs.readFile(p, 'utf8');
const nl = raw.includes('\r\n') ? '\r\n' : '\n';
const s = raw.replace(/\r\n/g, '\n');
const A = '      <!-- sians:start -->\n', B = '      <!-- sians:end -->';
const a = s.indexOf(A), b = s.indexOf(B);
if (a < 0 || b < 0) throw new Error('index.html에 sians:start/end 표시가 없어요');
const works = list.filter((x) => x.status === 'work'), previews = list.filter((x) => x.status === 'preview');
const group = (id, title, sub, items) => `      <div class="sians-group" id="${id}"><h3>${title}</h3><p>${sub}</p></div>\n      <ul class="sians-list">\n${items.map(card).join('')}      </ul>\n`;
const out = s.slice(0, a + A.length) + group('sians-work', '개발 및 운영 중', '직접 개발해 지금 운영 중인 사이트예요. 카테고리별로 최근 작업부터 보여 드려요.', works) + group('sians-preview', '제작 검토 및 시안 제안', '공개된 회사 정보를 바탕으로 제작을 검토하며 만든 시안이에요.', previews) + s.slice(b);
await fs.writeFile(p, out.replace(/\n/g, nl));
console.log(`운영 ${works.length} · 시안 ${previews.length} → public/index.html`);
