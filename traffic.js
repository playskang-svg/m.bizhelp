// 유입 분석: 방문 수집(/t.js → POST /t)과 분석 화면(/traffic, 관리 비밀번호).
// 표: sql/traffic.sql (D1 bizhelp-leads). 자체 수집 탭 + GA4 분석 탭(ga4.js, 서비스계정으로 GA4 Data API 조회).
// 수집 대상: 이 워커가 내보내는 HTML 페이지 전부(관리 화면 제외). 봇·관리자 본인 방문은 뺀다.
import { adminToken } from './orders.js';
import { ga4Report, GA_UI, GA_JS } from './ga4.js';

const SKIP_PATH = /^\/(admin|traffic|prd\/|api\/|t$|t\.js)/;
const BOT = /bot|crawl|spider|slurp|yeti|daumoa|headless|lighthouse|pagespeed|preview|facebookexternalhit|kakaotalk-scrap|curl|wget|python|axios|node-fetch|go-http/i;

// 응답이 HTML이면 수집 스크립트를 붙인다
export function injectTracker(request, url, res) {
  if (request.method !== 'GET' || res.status !== 200 || SKIP_PATH.test(url.pathname)) return res;
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  return new HTMLRewriter().on('body', { element(e) { e.append('<script src="/t.js" defer></script>', { html: true }); } }).transform(res);
}

const TJS = `(()=>{try{if(navigator.webdriver||localStorage.getItem('mb_notrack'))return;let v=localStorage.getItem('mb_vid');if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem('mb_vid',v)}
const q=new URLSearchParams(location.search);const send=o=>{o.v=v;const b=JSON.stringify(o);if(!(navigator.sendBeacon&&navigator.sendBeacon('/t',b)))fetch('/t',{method:'POST',body:b,keepalive:true})};
send({k:'pv',p:location.pathname,r:document.referrer,us:q.get('utm_source'),um:q.get('utm_medium'),uc:q.get('utm_campaign')});
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a,button');if(!a)return;const h=a.getAttribute('href')||'';
if(!(/^(\\/free|\\/order|\\/partner|mailto:|tel:|https?:\\/\\/on\\.bizhelp|https?:\\/\\/pf\\.kakao|#contact)/.test(h)||/\\/sian\\/.*req/.test(h)||a.matches('.btn-primary,.pill,.sd-order,[data-open],[type=submit]')))return;
const t=(a.innerText||a.getAttribute('aria-label')||'').replace(/\\s+/g,' ').trim().slice(0,40);send({k:'click',p:location.pathname,l:t+(h&&h[0]!=='#'?' → '+h.replace(/^https?:\\/\\//,'').slice(0,50):'')})},true)}catch(e){}})();`;

const kst = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3);
const utc = (d) => d.toISOString().replace('T', ' ').slice(0, 19);
const clip = (s, n) => (s == null ? '' : String(s)).slice(0, n);

function classify(refUrl, host, us, um) {
  if (us) {
    const m = (um || '').toLowerCase();
    return { source: clip(us, 40), medium: /cpc|ad|paid|광고/.test(m) ? '광고' : /sns|social/.test(m) ? 'SNS' : /email|mail/.test(m) ? '메일' : clip(um || 'UTM', 20) };
  }
  if (!refUrl) return { source: '직접 방문', medium: '직접' };
  const h = refUrl.hostname.replace(/^www\.|^m\./, '');
  if (refUrl.hostname === host) return { source: '내부 이동', medium: '내부' };
  const R = [
    [/^search\.naver\.com|^naver\.com$/, '네이버 검색', '검색'], [/blog\.naver\.com/, '네이버 블로그', 'SNS'], [/cafe\.naver\.com/, '네이버 카페', 'SNS'], [/smartstore|shopping\.naver/, '네이버 쇼핑', '추천'], [/naver\.com/, '네이버', '검색'],
    [/google\./, '구글', '검색'], [/daum\.net/, '다음', '검색'], [/bing\.com/, '빙', '검색'], [/yahoo\.|zum\.com|nate\.com/, '기타 검색', '검색'],
    [/kakao\.com|kakaocdn|kakao\.co/, '카카오', 'SNS'], [/instagram\.com/, '인스타그램', 'SNS'], [/facebook\.com|fb\.com|fb\.me/, '페이스북', 'SNS'], [/threads\.(net|com)/, '스레드', 'SNS'], [/youtube\.com|youtu\.be/, '유튜브', 'SNS'], [/(t\.co|x\.com|twitter\.com)$/, 'X(트위터)', 'SNS'], [/tistory\.com/, '티스토리', 'SNS'], [/blogspot\.com|blogger\.com/, '블로그스팟', 'SNS'], [/daangn\.com/, '당근', 'SNS'],
    [/chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google|claude\.ai|copilot\.microsoft/, 'AI 검색', 'AI'],
    [/bizhelp\.kr|jeakyung\.com|noluga\.com|pinda\.kr|tipspedia\.kr|adbles\.com/, h, '내 사이트'],
  ];
  for (const [re, s, m] of R) if (re.test(h)) return { source: s, medium: m };
  return { source: h, medium: '추천' };
}

function device(ua) {
  const d = /iPad|Tablet/i.test(ua) ? '태블릿' : /Mobi|Android|iPhone/i.test(ua) ? '모바일' : 'PC';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /NAVER\(inapp/i.test(ua) ? '네이버앱' : /Instagram/i.test(ua) ? '인스타그램' : /FBAN|FBAV/i.test(ua) ? '페이스북' : /Threads/i.test(ua) ? '스레드' : /DaumApps/i.test(ua) ? '다음앱' : /SamsungBrowser/i.test(ua) ? '삼성 인터넷' : '';
  return { device: d, app };
}

async function sha(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function collect(request, env, url, ctx) {
  const ua = request.headers.get('user-agent') || '';
  if (BOT.test(ua) || !env.LEADS) return new Response(null, { status: 204 });
  const raw = await request.text();
  if (raw.length > 2000) return new Response(null, { status: 204 });
  let b; try { b = JSON.parse(raw); } catch { return new Response(null, { status: 204 }); }
  const host = url.hostname, path = clip(b.p, 200) || '/';
  if (SKIP_PATH.test(path)) return new Response(null, { status: 204 });
  let ref = null; try { ref = b.r ? new URL(b.r) : null; } catch {}
  const now = new Date(), k = kst(now);
  const kind = b.k === 'click' ? 'click' : 'pv';
  const c = classify(ref, host, clip(b.us, 40), clip(b.um, 30));
  const entry = kind === 'pv' && c.medium !== '내부' ? 1 : 0;
  const term = ref && /search\.naver\.com|naver\.com/.test(ref.hostname) ? clip(ref.searchParams.get('query') || ref.searchParams.get('q'), 60) : ref && /daum\.net/.test(ref.hostname) ? clip(ref.searchParams.get('q'), 60) : '';
  const { device: dev, app } = device(ua);
  const vid = await sha(`${env.AUTH_SECRET || 'mb'}:${clip(b.v, 60) || (request.headers.get('cf-connecting-ip') || '') + ua}`);
  const job = env.LEADS.prepare('INSERT INTO traffic_hits (ts, day, hour, kind, host, path, entry, ref_host, source, medium, campaign, term, device, app, country, vid, label) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(utc(now), k.toISOString().slice(0, 10), k.getUTCHours(), kind, host, path, entry, ref ? clip(ref.hostname, 80) : '', c.source, c.medium, clip(b.uc, 60), term, dev, app, clip(request.cf?.country, 4), vid, kind === 'click' ? clip(b.l, 100) : '')
    .run()
    .then(() => (Math.random() < 0.01 ? env.LEADS.prepare("DELETE FROM traffic_hits WHERE ts < datetime('now', '-400 days')").run() : null))
    .catch(() => {});
  ctx.waitUntil(job);
  return new Response(null, { status: 204 });
}

/* ---------- 분석 ---------- */
function rangeOf(q) {
  const n = Math.min(365, Math.max(1, parseInt(q.get('days') || '7', 10) || 7));
  const k = kst();
  const startK = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - (n - 1))); // 한국 자정
  const since = new Date(startK.getTime() - 9 * 3600e3);
  const prev = new Date(since.getTime() - n * 864e5);
  return { n, since: utc(since), until: utc(new Date()), prev: utc(prev) };
}

async function analyze(env, q) {
  const { n, since, until, prev } = rangeOf(q);
  const scope = q.get('scope') === 'all' ? '' : " AND path NOT LIKE '/h/%' AND path NOT LIKE '/p/%'";
  const W = `ts >= ?1 AND ts < ?2${scope}`;
  const all = async (sql, ...a) => (await env.LEADS.prepare(sql).bind(...a).all()).results || [];
  const one = async (sql, ...a) => (await env.LEADS.prepare(sql).bind(...a).first()) || {};
  const pv = `kind='pv' AND ${W}`;
  const [tot, prevTot, daily, sources, media, landing, pages, refs, camps, terms, devs, apps, hours, clicks, recent, live] = await Promise.all([
    one(`SELECT COUNT(*) pv, COUNT(DISTINCT vid) uv, IFNULL(SUM(entry),0) se FROM traffic_hits WHERE ${pv}`, since, until),
    one(`SELECT COUNT(*) pv, COUNT(DISTINCT vid) uv, IFNULL(SUM(entry),0) se FROM traffic_hits WHERE ${pv}`, prev, since),
    all(`SELECT day, COUNT(DISTINCT vid) uv, COUNT(*) pv, IFNULL(SUM(entry),0) se FROM traffic_hits WHERE ${pv} GROUP BY day ORDER BY day`, since, until),
    all(`SELECT source, medium, COUNT(*) n, COUNT(DISTINCT vid) uv FROM traffic_hits WHERE ${pv} AND entry=1 GROUP BY source, medium ORDER BY n DESC LIMIT 20`, since, until),
    all(`SELECT medium, COUNT(*) n FROM traffic_hits WHERE ${pv} AND entry=1 GROUP BY medium ORDER BY n DESC`, since, until),
    all(`SELECT path, COUNT(*) n FROM traffic_hits WHERE ${pv} AND entry=1 GROUP BY path ORDER BY n DESC LIMIT 15`, since, until),
    all(`SELECT path, COUNT(*) pv, COUNT(DISTINCT vid) uv FROM traffic_hits WHERE ${pv} GROUP BY path ORDER BY pv DESC LIMIT 15`, since, until),
    all(`SELECT ref_host, COUNT(*) n FROM traffic_hits WHERE ${pv} AND entry=1 AND ref_host <> '' GROUP BY ref_host ORDER BY n DESC LIMIT 15`, since, until),
    all(`SELECT source, medium, campaign, COUNT(*) n FROM traffic_hits WHERE ${pv} AND entry=1 AND campaign <> '' GROUP BY source, medium, campaign ORDER BY n DESC LIMIT 15`, since, until),
    all(`SELECT term, source, COUNT(*) n FROM traffic_hits WHERE ${pv} AND term <> '' GROUP BY term, source ORDER BY n DESC LIMIT 20`, since, until),
    all(`SELECT device, COUNT(DISTINCT vid) n FROM traffic_hits WHERE ${pv} GROUP BY device ORDER BY n DESC`, since, until),
    all(`SELECT app, COUNT(DISTINCT vid) n FROM traffic_hits WHERE ${pv} AND app <> '' GROUP BY app ORDER BY n DESC`, since, until),
    all(`SELECT hour, COUNT(*) n FROM traffic_hits WHERE ${pv} GROUP BY hour ORDER BY hour`, since, until),
    all(`SELECT label, COUNT(*) n, COUNT(DISTINCT vid) uv FROM traffic_hits WHERE kind='click' AND ${W} GROUP BY label ORDER BY n DESC LIMIT 20`, since, until),
    all(`SELECT ts, path, source, device, app FROM traffic_hits WHERE kind='pv'${scope} ORDER BY id DESC LIMIT 25`),
    one(`SELECT COUNT(DISTINCT vid) n FROM traffic_hits WHERE kind='pv' AND ts >= ?1${scope}`, utc(new Date(Date.now() - 30 * 60e3))),
  ]);
  // 전환: 신청서·주문·문의·상담 (테이블이 없으면 0)
  const cnt = async (sql) => { try { return (await env.LEADS.prepare(sql).bind(since, until).first())?.n || 0; } catch { return 0; } };
  const conv = {
    prd: await cnt('SELECT COUNT(*) n FROM prd_requests WHERE created_at >= ?1 AND created_at < ?2'),
    orders: await cnt('SELECT COUNT(*) n FROM orders WHERE created_at >= ?1 AND created_at < ?2'),
    paid: await cnt("SELECT COUNT(*) n FROM orders WHERE status = 'paid' AND created_at >= ?1 AND created_at < ?2"),
    leads: await cnt('SELECT COUNT(*) n FROM leads WHERE created_at >= ?1 AND created_at < ?2'),
    chats: await cnt("SELECT COUNT(*) n FROM chat_threads WHERE site = 'm' AND created_at >= ?1 AND created_at < ?2"),
  };
  const insights = insight({ n, tot, prevTot, sources, media, landing, pages, devs, apps, clicks, hours, conv });
  return { n, since, until, scope: scope ? 'site' : 'all', tot, prevTot, daily, sources, media, landing, pages, refs, camps, terms, devs, apps, hours, clicks, recent, live: live.n || 0, conv, insights, at: utc(kst()).slice(0, 16) };
}

function insight(d) {
  const out = [], pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const uv = d.tot.uv || 0, puv = d.prevTot.uv || 0, se = d.tot.se || 0;
  if (!uv) return ['아직 수집된 방문이 없어요. 수집은 이 화면을 연 시점부터 쌓여요. 하루 이틀 뒤에 다시 보세요.'];
  if (puv) { const g = pct(uv - puv, puv); out.push(`방문자 ${uv.toLocaleString()}명, 직전 ${d.n}일(${puv.toLocaleString()}명)보다 ${g >= 0 ? g + '% 늘었어요' : -g + '% 줄었어요'}.`); }
  else out.push(`방문자 ${uv.toLocaleString()}명, 페이지 보기 ${(d.tot.pv || 0).toLocaleString()}회 (1인당 ${(d.tot.pv / uv).toFixed(1)}쪽).`);
  const s = d.sources[0];
  if (s && se) out.push(`가장 큰 유입은 '${s.source}'(${s.medium})로 유입의 ${pct(s.n, se)}%예요.`);
  const by = Object.fromEntries(d.media.map((m) => [m.medium, m.n]));
  const search = by['검색'] || 0, sns = by['SNS'] || 0, direct = by['직접'] || 0;
  if (se) out.push(`검색 ${pct(search, se)}% · SNS ${pct(sns, se)}% · 직접 ${pct(direct, se)}% · 광고 ${pct(by['광고'] || 0, se)}%.`);
  if (se >= 20 && pct(search, se) < 20) out.push('검색 유입 비중이 낮아요. 블로그·매거진 글에서 m.bizhelp.kr로 거는 링크와 검색 등록을 늘리면 좋아요.');
  if (direct && pct(direct, se) > 60) out.push('직접 방문이 대부분이에요. 카톡·메일로 공유한 링크에 utm_source를 붙이면 어디서 왔는지 나눠 볼 수 있어요.');
  const l = d.landing[0]; if (l) out.push(`가장 많이 들어오는 첫 페이지는 ${l.path} 이에요(${l.n}회).`);
  const mob = d.devs.find((x) => x.device === '모바일'); if (mob) out.push(`모바일 비율 ${pct(mob.n, uv)}%${d.apps[0] ? `, 앱 안 브라우저는 ${d.apps[0].app}가 가장 많아요` : ''}.`);
  const top = [...d.hours].sort((a, b) => b.n - a.n)[0]; if (top) out.push(`방문이 가장 많은 시간대는 ${top.hour}시예요. 글·광고 노출을 이 시간 전후로 맞추면 좋아요.`);
  const c = d.conv, total = c.prd + c.orders + c.leads + c.chats;
  out.push(total ? `같은 기간 신청서 ${c.prd} · 주문 ${c.orders}(결제 ${c.paid}) · 문의 ${c.leads} · 상담 ${c.chats}건, 방문자 대비 전환율 ${((total / uv) * 100).toFixed(1)}%.` : '같은 기간 신청·주문·문의·상담은 아직 없어요. 신청 버튼 클릭 수와 첫 페이지를 같이 보세요.');
  const ck = d.clicks.reduce((a, x) => a + x.n, 0); if (ck) out.push(`신청·상담 버튼 클릭 ${ck}회. 가장 많이 누른 버튼: ${d.clicks[0].label}.`);
  return out;
}

/* ---------- 화면 ---------- */
const page = (body) => new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>유입 분석 · m.bizhelp.kr</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>
:root{--ink:#14161a;--sub:#6b7280;--line:#e7e8ec;--bg:#f6f6f3;--ac:#ff5a1f;--ok:#0f9d58;--bad:#d93025}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 "Pretendard Variable",Pretendard,system-ui,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:22px 16px 60px}header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:16px}h1{font-size:22px;margin:0;letter-spacing:-.02em}h1 small{font-size:13px;color:var(--sub);font-weight:500;margin-left:6px}
.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.bar button,.bar select{font:inherit;font-size:14px;border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 13px;cursor:pointer}.bar button.on{background:var(--ink);color:#fff;border-color:var(--ink)}.bar .up{background:var(--ac);color:#fff;border-color:var(--ac);font-weight:700}
.meta{font-size:13px;color:var(--sub)}.grid{display:grid;gap:12px}.k{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}.two{grid-template-columns:repeat(auto-fit,minmax(340px,1fr))}
.card{background:#fff;border-radius:16px;padding:16px 18px;box-shadow:0 0 0 1px var(--line)}.card h2{font-size:15px;margin:0 0 10px}.kv b{display:block;font-size:26px;letter-spacing:-.02em}.kv span{font-size:13px;color:var(--sub)}.d{font-size:12px;font-weight:700}.d.up{color:var(--ok)}.d.dn{color:var(--bad)}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:6px 4px;border-bottom:1px solid #f0f0f2;text-align:left;vertical-align:top}th{font-size:12px;color:var(--sub);font-weight:600}td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}td .bg{height:4px;background:#ffe2d6;border-radius:4px;margin-top:3px}td .bg i{display:block;height:4px;background:var(--ac);border-radius:4px}
.chart{display:flex;align-items:flex-end;gap:3px;height:160px;padding-top:6px}.chart div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-width:0}.chart i{display:block;width:100%;background:var(--ac);border-radius:4px 4px 0 0;min-height:1px}.chart s{display:block;width:100%;background:#ffd2bf;border-radius:4px 4px 0 0;text-decoration:none}.chart small{font-size:10px;color:var(--sub);margin-top:3px;white-space:nowrap}
ul.ins{margin:0;padding-left:18px}ul.ins li{margin:3px 0}.live{display:inline-flex;align-items:center;gap:6px;font-size:13px}.live:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 3px #d9f5e5}
.empty{color:var(--sub);font-size:13px}.tabs{display:flex;gap:6px;margin:0 0 12px}.tabs button{font:inherit;font-size:15px;font-weight:700;border:0;background:transparent;padding:8px 14px;border-radius:10px;cursor:pointer;color:var(--sub)}.tabs button.on{background:#fff;color:var(--ink);box-shadow:0 0 0 1px var(--line)}section[hidden]{display:none}.mt{margin-top:12px}code{background:#f1f1f4;padding:1px 5px;border-radius:5px;font-size:13px}
</style></head><body><div class="wrap">${body}</div></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

const APP = `<header><h1>유입 분석 <small>m.bizhelp.kr</small></h1>
<div class="bar" id="rng"><button data-d="1">오늘</button><button data-d="7" class="on">7일</button><button data-d="30">30일</button><button data-d="90">90일</button>
<select id="scope"><option value="site">본 사이트만</option><option value="all">고객 사이트(/h) 포함</option></select><button class="up" id="up">업데이트</button></div></header>
<nav class="tabs" id="tabs"><button data-t="ga" class="on">GA4 분석</button><button data-t="own">자체 수집</button></nav>
${GA_UI}
<section id="own" hidden>
<p class="meta"><span class="live" id="live">지금 0명</span> · <span id="at">불러오는 중…</span> · 1분마다 자동 업데이트 · 이 브라우저의 방문은 집계에서 빠져요</p>
<div class="grid k" id="kpi"></div>
<div class="card mt"><h2>분석 요약</h2><ul class="ins" id="ins"></ul></div>
<div class="card mt"><h2>날짜별 방문자 <span class="meta">(진한 막대: 방문자, 연한 막대: 페이지 보기)</span></h2><div class="chart" id="chart"></div></div>
<div class="grid two mt"><div class="card"><h2>유입 경로</h2><div id="sources"></div></div><div class="card"><h2>유입 매체</h2><div id="media"></div></div>
<div class="card"><h2>처음 들어온 페이지</h2><div id="landing"></div></div><div class="card"><h2>많이 본 페이지</h2><div id="pages"></div></div>
<div class="card"><h2>신청·상담 버튼 클릭</h2><div id="clicks"></div></div><div class="card"><h2>추천 사이트(리퍼러)</h2><div id="refs"></div></div>
<div class="card"><h2>검색어 (네이버·다음에서 알 수 있을 때)</h2><div id="terms"></div></div><div class="card"><h2>캠페인 (utm)</h2><div id="camps"></div><p class="meta">링크 끝에 <code>?utm_source=instagram&amp;utm_medium=sns&amp;utm_campaign=12월이벤트</code>를 붙이면 여기서 나눠 보여요.</p></div>
<div class="card"><h2>기기 · 앱</h2><div id="devs"></div></div><div class="card"><h2>시간대</h2><div class="chart" id="hours" style="height:110px"></div></div></div>
<div class="card mt"><h2>최근 방문</h2><div id="recent"></div></div>
</section>
<script>
localStorage.setItem('mb_notrack','1');
let D=7,S='site',T;const $=id=>document.getElementById(id),E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]),N=n=>(n||0).toLocaleString('ko-KR');
const tbl=(rows,cols,max)=>rows&&rows.length?'<table><tr>'+cols.map(c=>'<th'+(c.n?' class=n':'')+'>'+c.h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+cols.map((c,i)=>{const v=c.f?c.f(r):r[c.k];if(c.n)return '<td class=n>'+N(v)+'</td>';return '<td>'+E(v)+(i===0&&max?'<div class=bg><i style="width:'+Math.max(2,Math.round((r[max]/Math.max(...rows.map(x=>x[max])))*100))+'%"></i></div>':'')+'</td>'}).join('')+'</tr>').join('')+'</table>':'<p class=empty>아직 없어요</p>';
const delta=(a,b)=>{if(!b)return '';const g=Math.round((a-b)/b*100);return '<span class="d '+(g>=0?'up':'dn')+'">'+(g>=0?'▲':'▼')+Math.abs(g)+'%</span>'};
async function load(){$('up').disabled=true;$('up').textContent='불러오는 중…';try{const r=await fetch('/traffic/api?days='+D+'&scope='+S,{cache:'no-store'});if(r.status===401){location.reload();return}const d=await r.json();draw(d)}catch(e){$('at').textContent='불러오지 못했어요: '+e.message}$('up').disabled=false;$('up').textContent='업데이트'}
function draw(d){const t=d.tot,p=d.prevTot,c=d.conv,cv=c.prd+c.orders+c.leads+c.chats;
$('live').textContent='지금 '+d.live+'명(30분)';$('at').textContent=d.at+' 기준 · 최근 '+d.n+'일';
$('kpi').innerHTML=[['방문자',t.uv,p.uv],['유입(세션)',t.se,p.se],['페이지 보기',t.pv,p.pv],['1인당 페이지',t.uv?(t.pv/t.uv).toFixed(1):0,null],['신청·주문·문의·상담',cv,null],['전환율',t.uv?(cv/t.uv*100).toFixed(1)+'%':'0%',null]].map(([l,v,pv])=>'<div class="card kv"><span>'+l+'</span><b>'+(typeof v==='number'?N(v):v)+'</b>'+(pv!=null?delta(v||0,pv)+' <span>직전 '+N(pv)+'</span>':'')+'</div>').join('');
$('ins').innerHTML=d.insights.map(x=>'<li>'+E(x)+'</li>').join('');
const days=[];const m=Object.fromEntries(d.daily.map(x=>[x.day,x]));const k=new Date(Date.now()+9*36e5);for(let i=d.n-1;i>=0;i--){const x=new Date(Date.UTC(k.getUTCFullYear(),k.getUTCMonth(),k.getUTCDate()-i)).toISOString().slice(0,10);days.push(m[x]||{day:x,uv:0,pv:0})}
const mx=Math.max(1,...days.map(x=>x.pv));$('chart').innerHTML=days.map(x=>'<div title="'+x.day+' 방문자 '+x.uv+' · 페이지 '+x.pv+'"><s style="height:'+((x.pv-x.uv)/mx*140)+'px"></s><i style="height:'+(x.uv/mx*140)+'px"></i><small>'+(d.n<=31?x.day.slice(5).replace('-','/'):'')+'</small></div>').join('');
$('sources').innerHTML=tbl(d.sources,[{h:'경로',k:'source'},{h:'매체',k:'medium'},{h:'유입',k:'n',n:1},{h:'방문자',k:'uv',n:1}],'n');
$('media').innerHTML=tbl(d.media,[{h:'매체',k:'medium'},{h:'유입',k:'n',n:1},{h:'비율',f:r=>Math.round(r.n/Math.max(1,t.se)*100)+'%'}],'n');
$('landing').innerHTML=tbl(d.landing,[{h:'페이지',k:'path'},{h:'유입',k:'n',n:1}],'n');
$('pages').innerHTML=tbl(d.pages,[{h:'페이지',k:'path'},{h:'보기',k:'pv',n:1},{h:'방문자',k:'uv',n:1}],'pv');
$('clicks').innerHTML=tbl(d.clicks,[{h:'버튼',k:'label'},{h:'클릭',k:'n',n:1},{h:'사람',k:'uv',n:1}],'n');
$('refs').innerHTML=tbl(d.refs,[{h:'사이트',k:'ref_host'},{h:'유입',k:'n',n:1}],'n');
$('terms').innerHTML=tbl(d.terms,[{h:'검색어',k:'term'},{h:'곳',k:'source'},{h:'유입',k:'n',n:1}],'n');
$('camps').innerHTML=tbl(d.camps,[{h:'캠페인',k:'campaign'},{h:'출처',f:r=>r.source+' / '+r.medium},{h:'유입',k:'n',n:1}],'n');
$('devs').innerHTML=tbl(d.devs.concat(d.apps.map(a=>({device:'앱: '+a.app,n:a.n}))),[{h:'구분',k:'device'},{h:'방문자',k:'n',n:1}],'n');
const hm=Object.fromEntries(d.hours.map(x=>[x.hour,x.n])),hx=Math.max(1,...d.hours.map(x=>x.n));$('hours').innerHTML=Array.from({length:24},(_,h)=>'<div title="'+h+'시 '+(hm[h]||0)+'"><i style="height:'+((hm[h]||0)/hx*90)+'px"></i><small>'+(h%3?'':h)+'</small></div>').join('');
$('recent').innerHTML=tbl(d.recent,[{h:'시각(한국)',f:r=>{const x=new Date(r.ts.replace(' ','T')+'Z');return new Date(x.getTime()+9*36e5).toISOString().slice(5,16).replace('T',' ')}},{h:'페이지',k:'path'},{h:'경로',k:'source'},{h:'기기',f:r=>r.device+(r.app?' · '+r.app:'')}])}
$('rng').addEventListener('click',e=>{const b=e.target.closest('button[data-d]');if(!b)return;D=+b.dataset.d;document.querySelectorAll('#rng button[data-d]').forEach(x=>x.classList.toggle('on',x===b));load();gaLoad()});
$('scope').onchange=e=>{S=e.target.value;load()};$('up').onclick=()=>{load();gaLoad()};load();gaLoad();T=setInterval(()=>{if(!document.hidden){load();gaLoad()}},60000);
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-t]');if(!b)return;document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));$('ga').hidden=b.dataset.t!=='ga';$('own').hidden=b.dataset.t!=='own';$('scope').style.display=b.dataset.t==='own'?'':'none'});$('scope').style.display='none';
${GA_JS}
</script>`;

async function authed(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const tk = await adminToken(env);
  return (request.headers.get('cookie') || '').split(/;\s*/).some((c) => c === `mbt=${tk}` || c === `mba=${tk}`);
}

export async function trafficRoutes(request, env, url, ctx) {
  const p = url.pathname;
  if (p === '/t.js') return new Response(TJS, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  if (p === '/t') return request.method === 'POST' ? collect(request, env, url, ctx) : new Response(null, { status: 405 });
  if (p !== '/traffic' && !p.startsWith('/traffic/')) return null;
  if (p === '/traffic/login' && request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return new Response('forbidden', { status: 403 });
    const f = await request.formData();
    const pwIn = f.get('password');
    if (!env.ADMIN_PASSWORD || !pwIn || (pwIn !== env.ADMIN_PASSWORD && pwIn !== env.TRAFFIC_PASSWORD)) return page('<div class="card"><p>비밀번호가 맞지 않아요. <a href="/traffic">다시</a></p></div>');
    return new Response(null, { status: 303, headers: { location: '/traffic', 'set-cookie': `mbt=${await adminToken(env)}; Path=/traffic; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` } });
  }
  const ok = await authed(request, env);
  if (p === '/traffic/api') {
    if (!ok) return new Response(JSON.stringify({ error: 'login' }), { status: 401, headers: { 'content-type': 'application/json' } });
    try { return new Response(JSON.stringify(await analyze(env, url.searchParams)), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }); }
    catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: { 'content-type': 'application/json' } }); }
  }
  if (p === '/traffic/ga') {
    if (!ok) return new Response(JSON.stringify({ error: 'login' }), { status: 401, headers: { 'content-type': 'application/json' } });
    try { return new Response(JSON.stringify(await ga4Report(env, url.searchParams)), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }); }
    catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 500, headers: { 'content-type': 'application/json' } }); }
  }
  if (!ok) return page('<h1 style="font-size:22px">유입 분석</h1><form method="post" action="/traffic/login" class="card" style="max-width:420px"><label for="pw">관리 비밀번호</label><input type="password" id="pw" name="password" autocomplete="current-password" style="width:100%;font:inherit;padding:12px;border:1px solid #e4e6ea;border-radius:10px;margin:8px 0 12px"><button style="font:inherit;padding:10px 18px;border:0;border-radius:10px;background:#14161a;color:#fff">들어가기</button></form>');
  return page(APP);
}
