// 검색 진단(SEO·AEO·GEO) API: POST /api/seo-check { url } → 점수 3개 + 항목별 결과(통과/주의/실패)와 고칠 내용.
// 페이지 HTML 1장 + robots.txt + sitemap + llms.txt만 읽는다(최대 1.5MB, 8초). 결과는 10분 캐시.
// 화면은 public/seo-check.js, 수정 신청은 /api/lead(이메일만 받음)로 남는다.

const UA = 'Mozilla/5.0 (compatible; BizhelpSEOCheck/1.0; +https://m.bizhelp.kr/#seo-check)';
const MAX_HTML = 1_500_000;
// AI 답변·검색용 로봇(막히면 AI 답변에 인용 불가). 학습용 로봇(GPTBot·ClaudeBot·Google-Extended)은 막아도 인용과 무관해 참고로만 적는다.
const AI_SEARCH_BOTS = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Claude-User', 'Googlebot', 'Bingbot', 'Yeti'];
const AI_TRAIN_BOTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot'];
const PLATFORMS = [
  [/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)tistory\.com$/, '티스토리'], [/(^|\.)blogspot\.com$/, '블로그스팟'],
  [/(^|\.)modoo\.at$/, '네이버 모두'], [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)smartstore\.naver\.com$/, '스마트스토어'],
  [/(^|\.)wixsite\.com$/, 'Wix'], [/(^|\.)cafe\.naver\.com$/, '네이버 카페'], [/(^|\.)place\.naver\.com$/, '네이버 플레이스'],
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

// 사설망·로컬 주소는 막는다
function unsafeHost(h) {
  h = h.toLowerCase();
  if (!h.includes('.') || h === 'localhost' || /\.(local|internal|localhost|lan|home|corp)$/.test(h)) return true;
  if (h.startsWith('[') || h.includes(':')) return true; // IPv6 리터럴
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return true;
  }
  return false;
}

export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) return null;
  if (unsafeHost(u.hostname)) return null;
  u.hash = '';
  return u;
}

async function get(url, { timeout = 8000, max = MAX_HTML, accept = 'text/html,*/*' } = {}) {
  let cur = url;
  for (let hop = 0; hop < 5; hop++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    let res;
    const t0 = Date.now();
    try {
      res = await fetch(cur.toString(), { redirect: 'manual', signal: ctl.signal, headers: { 'user-agent': UA, accept, 'accept-language': 'ko-KR,ko;q=0.9' } });
    } catch (e) {
      clearTimeout(t);
      return { ok: false, error: e?.name === 'AbortError' ? 'timeout' : 'network' };
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get('location')) {
      clearTimeout(t);
      const next = normalizeUrl(new URL(res.headers.get('location'), cur).toString());
      if (!next) return { ok: false, error: 'redirect' };
      cur = next;
      continue;
    }
    // 크기 제한을 두고 읽는다
    const reader = res.body?.getReader();
    const chunks = [];
    let size = 0;
    if (reader) {
      while (true) {
        let r;
        try { r = await reader.read(); } catch { break; }
        if (r.done) break;
        size += r.value.byteLength;
        chunks.push(r.value);
        if (size > max) { try { await reader.cancel(); } catch {} break; }
      }
    }
    clearTimeout(t);
    const bytes = new Uint8Array(Math.min(size, max));
    let off = 0;
    for (const c of chunks) { const part = c.subarray(0, Math.max(0, bytes.length - off)); bytes.set(part, off); off += part.length; if (off >= bytes.length) break; }
    const ct = res.headers.get('content-type') || '';
    const cs = (ct.match(/charset=([\w-]+)/i) || [])[1] || 'utf-8';
    let text;
    try { text = new TextDecoder(cs).decode(bytes); } catch { text = new TextDecoder().decode(bytes); }
    return { ok: res.ok, status: res.status, url: cur, text, size, ms: Date.now() - t0, ct, headers: res.headers };
  }
  return { ok: false, error: 'redirect' };
}

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null; };
function metas(html) {
  const out = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const k = (attr(tag, 'name') || attr(tag, 'property') || attr(tag, 'http-equiv') || '').toLowerCase();
    if (k && !(k in out)) out[k] = (attr(tag, 'content') || '').trim();
  }
  return out;
}
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const strip = (s) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const len = (s) => [...(s || '')].length;

function jsonLdTypes(html) {
  const types = new Set();
  let sameAs = false, dates = false, faqCount = 0;
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { types.add('(읽을 수 없는 JSON-LD)'); continue; }
    const walk = (n) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      const t = n['@type'];
      (Array.isArray(t) ? t : t ? [t] : []).forEach((x) => types.add(String(x)));
      if (n.sameAs) sameAs = true;
      if (n.datePublished || n.dateModified) dates = true;
      if ((t === 'FAQPage' || (Array.isArray(t) && t.includes('FAQPage'))) && Array.isArray(n.mainEntity)) faqCount += n.mainEntity.length;
      Object.values(n).forEach((v) => typeof v === 'object' && walk(v));
    };
    walk(data);
  }
  return { types: [...types], sameAs, dates, faqCount };
}

// robots.txt에서 해당 봇이 / 전체를 막는지
function robotsBlocks(txt, bot) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const line of txt.split(/\r?\n/)) {
    const l = line.replace(/#.*/, '').trim();
    const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') {
      if (!lastWasAgent || !cur) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (k === 'disallow' || k === 'allow')) cur.rules.push([k, v]);
    }
  }
  const pick = groups.find((g) => g.agents.includes(bot.toLowerCase())) || groups.find((g) => g.agents.includes('*'));
  if (!pick) return false;
  const dis = pick.rules.some(([k, v]) => k === 'disallow' && v === '/');
  const allowRoot = pick.rules.some(([k, v]) => k === 'allow' && (v === '/' || v === '/$'));
  return dis && !allowRoot;
}

// 각 항목: cat(seo|aeo|geo), w(가중치), st(pass|warn|fail), label, now(지금 상태), fix(고치는 내용), gain(좋아지는 점), pkg(basic|plus)
export async function diagnose(target) {
  const page = await get(target);
  if (!page.ok && !page.text) return { error: page.error === 'timeout' ? '사이트가 8초 안에 응답하지 않았어요.' : '사이트에 접속하지 못했어요. 주소를 확인해 주세요.' };
  const html = page.text || '';
  const final = page.url;
  const origin = final.origin;
  const platform = (PLATFORMS.find(([re]) => re.test(final.hostname)) || [])[1] || null;

  const [robots, llms] = await Promise.all([
    get(new URL('/robots.txt', origin), { timeout: 5000, max: 200_000, accept: 'text/plain' }),
    get(new URL('/llms.txt', origin), { timeout: 5000, max: 200_000, accept: 'text/plain' }),
  ]);
  const robotsTxt = robots.ok && !/<html/i.test(robots.text.slice(0, 500)) ? robots.text : '';
  const smUrls = [...robotsTxt.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]);
  let sitemapOk = false;
  for (const s of [smUrls[0], new URL('/sitemap.xml', origin).toString(), new URL('/sitemap_index.xml', origin).toString()].filter(Boolean).slice(0, 2)) {
    const u = normalizeUrl(s);
    if (!u) continue;
    const r = await get(u, { timeout: 5000, max: 300_000, accept: 'application/xml,text/xml' });
    if (r.ok && /<(urlset|sitemapindex)\b/i.test(r.text)) { sitemapOk = true; break; }
  }
  const llmsOk = llms.ok && len(llms.text.trim()) > 30 && !/<html/i.test(llms.text.slice(0, 500));

  const head = (html.match(/<head\b[\s\S]*?<\/head>/i) || [html])[0];
  const body = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const meta = metas(head);
  const title = strip((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const desc = meta.description || '';
  const h1s = [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => strip(m[1])).filter(Boolean);
  const h2s = [...body.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => strip(m[1])).filter(Boolean);
  const qHeads = h2s.filter((h) => /\?$|까요$|나요$|인가요$|뭔가요$|무엇|어떻게|왜 /.test(h)).length;
  const imgs = body.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((t) => { const a = attr(t, 'alt'); return a === null || (a.trim() === '' && !/role=["']?presentation/i.test(t)); }).length;
  const text = strip(body.replace(/<(nav|footer)\b[\s\S]*?<\/\1>/gi, ' '));
  const textLen = len(text);
  const scriptBytes = (html.match(/<script\b[\s\S]*?<\/script>/gi) || []).reduce((n, s) => n + s.length, 0);
  const canonical = (head.match(/<link\b[^>]*rel\s*=\s*["']?canonical[^>]*>/i) || [])[0];
  const lang = attr((html.match(/<html\b[^>]*>/i) || [''])[0], 'lang');
  const robotsMeta = (meta.robots || '') + ' ' + (page.headers?.get?.('x-robots-tag') || '');
  const ld = jsonLdTypes(html);
  const bizType = ld.types.find((t) => /Organization|LocalBusiness|Store|Restaurant|Clinic|Dentist|Physician|Corporation|ProfessionalService|HomeAndConstructionBusiness|AutoRepair|LegalService|Accounting|Hotel|LodgingBusiness|BeautySalon|EducationalOrganization|MedicalBusiness/i.test(t));
  const socialLinks = /href=["']https?:\/\/(www\.)?(instagram\.com|blog\.naver\.com|facebook\.com|youtube\.com|threads\.(net|com)|pf\.kakao\.com|naver\.me|map\.naver\.com|place\.map\.kakao)/i.test(html);
  const contactVisible = /0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}|1[5-9]\d{2}[-.\s]?\d{4}|mailto:|[가-힣]+(시|도)\s?[가-힣]+(구|군|시)\s?[가-힣0-9]+(로|길|동)/.test(html);
  const dated = ld.dates || /article:(published|modified)_time|<time\b/i.test(html);
  const blocked = robotsTxt ? AI_SEARCH_BOTS.filter((b) => robotsBlocks(robotsTxt, b)) : [];
  const trainBlocked = robotsTxt ? AI_TRAIN_BOTS.filter((b) => robotsBlocks(robotsTxt, b)) : [];
  const aiInputNo = /content-signal:[^\n]*ai-input\s*=\s*no/i.test(robotsTxt);
  const allBlocked = robotsTxt && robotsBlocks(robotsTxt, 'Googlebot');
  const lists = /<(ul|ol|table|dl)\b/i.test(body);
  const jsOnly = textLen < 150 && scriptBytes > 20_000;

  const C = [];
  const add = (cat, w, st, label, now, fix, gain, pkg = 'basic') => C.push({ cat, w, st, label, now, fix, gain, pkg });
  const tl = len(title), dl = len(desc);

  // SEO
  add('seo', 3, final.protocol === 'https:' ? 'pass' : 'fail', '보안 연결(HTTPS)', final.protocol === 'https:' ? 'https로 열려요' : 'http로 열려요(주소창에 "주의 요함")', 'SSL 인증서를 붙이고 http를 https로 넘겨요', '검색 순위 신호이고, 방문자가 "안전하지 않음" 경고를 보지 않아요');
  add('seo', 3, !tl ? 'fail' : tl < 10 || tl > 60 ? 'warn' : 'pass', '페이지 제목(title)', tl ? `${tl}자 · "${title.slice(0, 60)}"` : '제목이 없어요', '지역·업종·핵심 서비스가 들어간 25~45자 제목으로 바꿔요', '검색 결과에 보이는 첫 줄이라 클릭률이 바로 달라져요');
  add('seo', 3, !dl ? 'fail' : dl < 40 || dl > 160 ? 'warn' : 'pass', '검색 설명(description)', dl ? `${dl}자` : '설명이 없어요', '무엇을·어디서·왜 우리인지 담은 80~120자 설명을 써요', '검색 결과 둘째 줄을 검색엔진이 아무 문장으로 채우지 않아요');
  add('seo', 2, h1s.length === 1 ? 'pass' : h1s.length === 0 ? 'fail' : 'warn', '대표 제목(H1)', h1s.length ? `${h1s.length}개 · "${h1s[0].slice(0, 40)}"` : '없어요', '페이지마다 핵심 키워드가 든 H1을 하나만 둬요', '검색엔진이 이 페이지의 주제를 정확히 읽어요');
  add('seo', 2, /width\s*=\s*device-width/i.test(meta.viewport || '') ? 'pass' : 'fail', '모바일 화면 대응', meta.viewport ? '설정돼 있어요' : '모바일 설정이 없어요', '모바일 뷰포트를 넣고 휴대폰 화면을 손봐요', '구글은 모바일 화면 기준으로 순위를 매겨요');
  add('seo', 2, canonical ? 'pass' : 'warn', '대표 주소(canonical)', canonical ? '있어요' : '없어요', '페이지마다 대표 주소를 지정해요', 'www·http 등 같은 페이지가 여러 주소로 나뉘어 점수가 흩어지지 않아요');
  add('seo', 3, /noindex/i.test(robotsMeta) || allBlocked ? 'fail' : 'pass', '검색 허용', /noindex/i.test(robotsMeta) ? 'noindex로 검색에서 빠져 있어요' : allBlocked ? 'robots.txt가 검색로봇을 막고 있어요' : '검색로봇이 들어올 수 있어요', '검색 차단 설정을 풀어요', '막혀 있으면 아무리 고쳐도 검색에 안 나와요');
  add('seo', 2, robotsTxt ? 'pass' : 'warn', 'robots.txt', robotsTxt ? '있어요' : '없어요', 'robots.txt를 만들고 사이트맵 위치를 적어요', '검색로봇이 어디를 읽을지 바로 알아요');
  add('seo', 3, sitemapOk ? 'pass' : 'fail', '사이트맵(sitemap.xml)', sitemapOk ? '있어요' : '찾지 못했어요', '사이트맵을 만들어 구글 서치콘솔·네이버 서치어드바이저에 제출해요', '새 페이지가 빨리 검색에 들어가요');
  const ver = !!(meta['naver-site-verification'] || meta['google-site-verification']);
  add('seo', 2, meta['naver-site-verification'] && meta['google-site-verification'] ? 'pass' : ver ? 'warn' : 'warn', '네이버·구글 등록 흔적', [meta['google-site-verification'] && '구글', meta['naver-site-verification'] && '네이버'].filter(Boolean).join('·') + (ver ? ' 확인 태그 있음' : '확인 태그를 못 찾았어요(다른 방식으로 등록했을 수도 있어요)'), '구글 서치콘솔·네이버 서치어드바이저에 사이트를 등록하고 소유 확인을 해요', '한국은 네이버 등록이 안 되면 네이버 검색 노출이 거의 없어요');
  add('seo', 1, meta['og:title'] && meta['og:image'] ? 'pass' : 'warn', '공유 미리보기(OG)', meta['og:image'] ? '있어요' : '카톡·SNS 공유 이미지가 없어요', '공유용 제목·설명·이미지(1200×630)를 넣어요', '카톡으로 보낼 때 썸네일 카드가 떠서 눌러 볼 확률이 올라가요');
  add('seo', 1, !imgs.length || noAlt / imgs.length <= 0.2 ? 'pass' : 'warn', '이미지 설명(alt)', imgs.length ? `이미지 ${imgs.length}장 중 ${noAlt}장 설명 없음` : '이미지 없음', '사진마다 무엇인지 짧은 설명을 붙여요', '이미지 검색에 걸리고 시각장애인 접근성도 좋아져요');
  add('seo', 1, lang ? 'pass' : 'warn', '언어 표시(lang)', lang ? `lang="${lang}"` : '없어요', '<html lang="ko">를 넣어요', '한국어 페이지로 정확히 분류돼요');
  add('seo', 2, page.ms < 2500 && page.size < 800_000 ? 'pass' : 'warn', '첫 응답 속도', `${(page.ms / 1000).toFixed(1)}초 · ${Math.round(page.size / 1024)}KB`, '이미지를 줄이고 캐시·CDN을 붙여요', '느리면 방문자가 기다리지 않고 나가요');

  // AEO(질문에 바로 답이 뽑히는 구조)
  add('aeo', 3, ld.types.length ? 'pass' : 'fail', '구조화 데이터(JSON-LD)', ld.types.length ? ld.types.slice(0, 5).join(', ') : '없어요', '업종에 맞는 Schema(업체·서비스·FAQ)를 넣어요', '검색엔진과 AI가 업체 정보를 표처럼 정확히 읽어요', 'plus');
  add('aeo', 3, ld.faqCount >= 2 || qHeads >= 2 ? 'pass' : 'fail', '자주 묻는 질문(FAQ)', ld.faqCount ? `FAQ ${ld.faqCount}개(구조화)` : qHeads ? `질문형 소제목 ${qHeads}개` : '질문과 답 형태의 내용이 없어요', '고객이 실제로 묻는 질문 5개와 2~3줄 답을 쓰고 FAQ 구조화까지 넣어요', '"○○ 가격 얼마예요?" 같은 질문에 우리 답이 뽑혀 나와요', 'plus');
  add('aeo', 2, h2s.length >= 3 ? 'pass' : h2s.length ? 'warn' : 'fail', '소제목 구조(H2·H3)', `${h2s.length}개`, '서비스·가격·절차·위치처럼 주제별 소제목으로 나눠요', '검색엔진이 문단을 잘라 답으로 쓰기 쉬워져요', 'plus');
  add('aeo', 1, lists ? 'pass' : 'warn', '목록·표', lists ? '있어요' : '없어요', '가격표·준비물·절차를 목록이나 표로 정리해요', '요약 답변(스니펫)에 그대로 뽑혀요', 'plus');
  add('aeo', 2, textLen >= 600 ? 'pass' : textLen >= 250 ? 'warn' : 'fail', '읽을 수 있는 본문 양', `약 ${textLen.toLocaleString()}자`, '사진만 있는 화면에 설명 글을 더해요(업체 소개·서비스·지역)', '글이 있어야 검색엔진이 무엇을 하는 곳인지 알아요', 'plus');

  // GEO(ChatGPT·Gemini·Perplexity 같은 AI 답변에 인용되는 구조)
  add('geo', 3, jsOnly ? 'fail' : 'pass', 'AI가 읽을 수 있는 화면', jsOnly ? '내용이 자바스크립트로만 그려져 로봇이 글을 거의 못 읽어요' : 'HTML에 글이 들어 있어요', '본문을 HTML에 직접 넣는 방식(서버 렌더링·정적 페이지)으로 바꿔요', 'AI 검색 로봇은 대부분 자바스크립트를 실행하지 않아요', 'plus');
  add('geo', 3, blocked.length ? 'fail' : aiInputNo ? 'warn' : 'pass', 'AI 검색로봇 허용', blocked.length ? `막힘: ${blocked.join(', ')}` : aiInputNo ? 'AI 답변용 사용(ai-input)을 거부해 두었어요' : '검색·AI 답변 로봇이 들어올 수 있어요' + (trainBlocked.length ? ` (학습용 ${trainBlocked.join('·')}만 막힘: 괜찮아요)` : ''), 'robots.txt에서 ChatGPT·Claude·Perplexity 검색로봇을 열어요', '막혀 있으면 AI 답변에 우리 사이트가 인용될 수 없어요', 'plus');
  add('geo', 2, llmsOk ? 'pass' : 'warn', 'llms.txt', llmsOk ? '있어요' : '없어요', '업체 요약·대표 페이지 목록을 담은 llms.txt를 만들어요', 'AI가 사이트 핵심을 한 장으로 파악해요(새 표준, 효과는 아직 지켜보는 중)', 'plus');
  add('geo', 3, bizType ? 'pass' : 'fail', '업체 정보 구조화(Organization·LocalBusiness)', bizType || '없어요', '상호·주소·전화·영업시간·대표 서비스를 구조화 데이터로 넣어요', 'AI가 "○○동 ○○ 추천"에 업체를 정확히 붙여 답해요', 'plus');
  add('geo', 2, ld.sameAs || socialLinks ? 'pass' : 'warn', '외부 채널 연결(sameAs)', ld.sameAs ? '구조화로 연결돼 있어요' : socialLinks ? '링크는 있어요' : '블로그·플레이스·SNS 연결이 없어요', '네이버 플레이스·블로그·인스타를 sameAs로 묶어요', '같은 업체라는 근거가 쌓여 AI·검색 신뢰도가 올라가요', 'plus');
  add('geo', 2, contactVisible ? 'pass' : 'warn', '연락처·주소 글자 표기', contactVisible ? '있어요' : '이미지로만 있거나 없어요', '상호·주소·연락처를 글자로 모든 페이지 아래에 둬요', 'AI와 지도 검색이 업체 정보를 맞춰 봐요', 'plus');
  add('geo', 1, dated ? 'pass' : 'warn', '작성·수정 날짜', dated ? '있어요' : '없어요', '글과 페이지에 작성·수정 날짜를 표시해요', 'AI는 최신 정보를 더 인용해요', 'plus');

  const score = (cat) => {
    const xs = C.filter((c) => c.cat === cat);
    const tot = xs.reduce((n, c) => n + c.w, 0);
    const got = xs.reduce((n, c) => n + (c.st === 'pass' ? c.w : c.st === 'warn' ? c.w / 2 : 0), 0);
    return Math.round((got / tot) * 100);
  };
  const scores = { seo: score('seo'), aeo: score('aeo'), geo: score('geo') };
  scores.total = Math.round((scores.seo + scores.aeo + scores.geo) / 3);
  return {
    url: final.toString(), host: final.hostname, status: page.status, platform, title: title.slice(0, 80),
    scores, checks: C, checkedAt: new Date().toISOString(),
  };
}

// 구글 공식 측정값: PageSpeed Insights API v5(모바일, Lighthouse + 실제 사용자 CrUX). 비밀값 PSI_KEY(Google Cloud 프로젝트 bizhelp-login,
// 키 이름 'm.bizhelp seo-check PageSpeed', PageSpeed Insights API만 허용). 한 번에 15~40초 걸려 화면은 자체 진단을 먼저 보여 주고 뒤에 채운다. 1시간 캐시.
const PSI_AUDITS = ['largest-contentful-paint', 'first-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index'];
async function psi(target, env) {
  const q = new URLSearchParams({ url: target.toString(), strategy: 'mobile', locale: 'ko' });
  ['performance', 'seo', 'accessibility', 'best-practices'].forEach((c) => q.append('category', c));
  if (env.PSI_KEY) q.set('key', env.PSI_KEY);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 70_000);
  let res, d;
  try {
    res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: ctl.signal });
    d = await res.json();
  } catch (e) {
    return { error: e?.name === 'AbortError' ? '구글 측정이 너무 오래 걸려 멈추었어요.' : '구글 측정 서버에 연결하지 못했어요.' };
  } finally { clearTimeout(t); }
  if (!res.ok || !d?.lighthouseResult) {
    const msg = d?.error?.message || '';
    return { error: /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|unable to process/i.test(msg) ? '구글이 이 페이지를 열지 못했어요(보안 확인 화면·차단 가능성).' : res.status === 429 ? '구글 측정 한도에 걸렸어요. 잠시 뒤 다시 해 주세요.' : '구글 측정값을 받지 못했어요.' };
  }
  const lh = d.lighthouseResult;
  const cats = {};
  for (const [k, v] of Object.entries(lh.categories || {})) cats[k] = v.score == null ? null : Math.round(v.score * 100);
  const lab = {};
  for (const id of PSI_AUDITS) { const a = lh.audits?.[id]; if (a) lab[id] = { title: a.title, value: a.displayValue || '', score: a.score }; }
  // 점수를 깎는 항목(속도 개선 기회 + SEO 실패) 상위 5개
  const refs = (cat) => (lh.categories?.[cat]?.auditRefs || []).map((r) => r.id);
  const issues = [];
  for (const cat of ['seo', 'performance']) {
    for (const id of refs(cat)) {
      const a = lh.audits?.[id];
      if (!a || a.score == null || a.score >= 0.9 || a.scoreDisplayMode === 'informative' || a.scoreDisplayMode === 'notApplicable' || a.scoreDisplayMode === 'manual' || PSI_AUDITS.includes(id)) continue;
      const save = a.details?.overallSavingsMs ? ` (약 ${(a.details.overallSavingsMs / 1000).toFixed(1)}초 단축 가능)` : '';
      issues.push({ cat, title: a.title, value: (a.displayValue || '') + save, score: a.score });
    }
  }
  // 수치(절감 시간·용량)가 있는 항목을 앞에, SEO 실패는 항상 앞에
  issues.sort((a, b) => (a.cat === 'seo' ? 0 : 1) - (b.cat === 'seo' ? 0 : 1) || (a.value ? 0 : 1) - (b.value ? 0 : 1) || a.score - b.score);
  const fieldSrc = d.loadingExperience?.metrics ? d.loadingExperience : d.originLoadingExperience?.metrics ? d.originLoadingExperience : null;
  const F = fieldSrc?.metrics || {};
  const fm = (k) => F[k] ? { p75: F[k].percentile, cat: F[k].category } : null;
  const field = fieldSrc ? {
    scope: fieldSrc === d.loadingExperience && d.loadingExperience.id === d.id ? 'page' : 'origin',
    overall: fieldSrc.overall_category || null,
    lcp: fm('LARGEST_CONTENTFUL_PAINT_MS'), inp: fm('INTERACTION_TO_NEXT_PAINT'), cls: fm('CUMULATIVE_LAYOUT_SHIFT_SCORE'),
  } : null;
  return {
    url: lh.finalDisplayedUrl || lh.finalUrl || target.toString(), strategy: 'mobile', cats, lab, issues: issues.slice(0, 6), field,
    fetchedAt: lh.fetchTime, report: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(target.toString())}&form_factor=mobile`,
  };
}

export async function seoCheckRoutes(request, env, url, ctx, readSmallBody) {
  if (url.pathname === '/api/seo-check/psi') return psiRoute(request, env, url, ctx, readSmallBody);
  if (url.pathname !== '/api/seo-check') return null;
  if (request.method !== 'POST') return json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (!env.DEV && request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readSmallBody(request, 2000);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  const target = normalizeUrl(body?.url);
  if (!target) return json({ error: '홈페이지 주소를 확인해 주세요. 예) mysite.co.kr' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `seo:${ip}` });
    if (!success) return json({ error: '1분에 5번까지 진단할 수 있어요. 잠시 뒤 다시 해 주세요.' }, 429);
  }
  const cache = caches.default;
  const key = new Request(`https://m.bizhelp.kr/__seo-cache/${encodeURIComponent(target.toString())}`);
  const hit = await cache.match(key);
  if (hit) return json(await hit.json());
  const out = await diagnose(target);
  if (out.error) return json(out, 422);
  ctx?.waitUntil?.(cache.put(key, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } })));
  return json(out);
}

async function psiRoute(request, env, url, ctx, readSmallBody) {
  if (request.method !== 'POST') return json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (!env.DEV && request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  let body;
  try { body = JSON.parse((await readSmallBody(request, 2000)) || '{}'); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  const target = normalizeUrl(body?.url);
  if (!target) return json({ error: '주소를 확인해 주세요.' }, 400);
  const cache = caches.default;
  const key = new Request(`https://m.bizhelp.kr/__psi-cache/${encodeURIComponent(target.toString())}`);
  const hit = await cache.match(key);
  if (hit) return json(await hit.json());
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `psi:${ip}` });
    if (!success) return json({ error: '구글 측정은 1분에 5번까지예요.' }, 429);
  }
  const out = await psi(target, env);
  if (out.error) return json(out, 502);
  ctx?.waitUntil?.(cache.put(key, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } })));
  return json(out);
}
