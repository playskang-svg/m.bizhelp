// GA4 유입 분석(2026-12-10): 사이트 전체에 GA4 태그·전환 이벤트를 붙이고(gaTag), /traffic 의 'GA4 분석' 탭 데이터를 만든다(ga4Report).
// 속성: 비즈헬프 계정(408625830) > m.bizhelp.kr 속성 568936276, 측정 ID G-N9NTT1V7V3.
// env: GA_SA_JSON(서비스계정 bizhelp-traffic 키 JSON, 시크릿), GA4_PROPERTY(기본 568936276)
export const GA_ID = 'G-N9NTT1V7V3';
const DEF_PROPERTY = '568936276';
// 주요 이벤트(전환). GA4 관리에서도 '주요 이벤트'로 표시해 둔다
export const KEY_EVENTS = ['generate_lead', 'order_create', 'begin_checkout', 'sign_up', 'chat_start'];
const FUNNEL = [
  ['cta_click', '신청·상담 버튼 클릭'], ['form_start', '양식 입력 시작'], ['begin_checkout', '결제 화면 진입'],
  ['generate_lead', '신청·문의 완료'], ['order_create', '주문 생성'],
];

/* ---------- 태그 ---------- */
// 고객 사이트(/h/, /p/)와 관리 화면에는 붙이지 않는다. 관리자 본인(localStorage mb_notrack)은 보내지 않는다.
const SKIP = /^\/(admin|traffic|api\/|h\/|p\/|prd\/|t$|t\.js)/;
// 검색엔진 소유확인(2026-12-11): 구글 서치콘솔(psaksg, URL 접두어 https://m.bizhelp.kr/)·네이버 서치어드바이저(stillsk)·빙(계정 공통 토큰)
const VERIFY = '<meta name="google-site-verification" content="ebbsPBVf8YPzzbfOeK6E3tkf5au44bfbmEaxtvdBU90"><meta name="naver-site-verification" content="5228d53c42a22f4ebd7b59f1259e68b893b4586d"><meta name="msvalidate.01" content="86415BFFA0E8468FBD1D2BF2EEAB94C2">';
// Microsoft Clarity 프로젝트 zra5i8l5pm (psaksg, 2026-12-11)
export const CLARITY_ID = 'zra5i8l5pm';
const SNIPPET = VERIFY + `<script>(function(){try{if(navigator.webdriver||localStorage.getItem('mb_notrack'))return}catch(e){}
(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,'clarity','script','${CLARITY_ID}');
var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtag/js?id=${GA_ID}';document.head.appendChild(s);
window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${GA_ID}');
var ev=function(n,p){try{gtag('event',n,p||{})}catch(e){}};
if(/^\\/order/.test(location.pathname)){var q=new URLSearchParams(location.search);ev('begin_checkout',{plan:(q.get('plan')||'pro')+(q.get('tier')?'_'+q.get('tier'):''),currency:'KRW'})}
var MAP=[[/^\\/api\\/lead$/,'generate_lead','contact'],[/^\\/api\\/prd$/,'generate_lead','prd'],[/^\\/api\\/partner$/,'generate_lead','partner'],[/^\\/api\\/order$/,'order_create','order'],[/^\\/api\\/free\\/signup$/,'sign_up','free'],[/^\\/api\\/chat\\/start$/,'chat_start','chat']];
var F=window.fetch;if(F)window.fetch=function(u,o){var p=F.apply(this,arguments);try{var m=(o&&o.method||'GET').toUpperCase(),path=new URL(typeof u==='string'?u:u.url,location.href).pathname;
if(m==='POST')MAP.forEach(function(x){if(x[0].test(path))p.then(function(r){if(r.ok)r.clone().json().then(function(j){if(j&&j.error)return;var v=j&&(j.amount||j.total);ev(x[1],v?{form_type:x[2],value:v,currency:'KRW'}:{form_type:x[2]})}).catch(function(){ev(x[1],{form_type:x[2]})})})})}catch(e){}return p};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a,button');if(!a)return;var h=a.getAttribute('href')||'';
if(!(/^(\\/free|\\/order|\\/partner|mailto:|tel:|sms:|https?:\\/\\/on\\.bizhelp|https?:\\/\\/pf\\.kakao|#contact)/.test(h)||a.matches('.btn-primary,.pill,.sd-order,[data-open],[type=submit]')))return;
ev('cta_click',{cta_text:(a.innerText||a.getAttribute('aria-label')||'').replace(/\\s+/g,' ').trim().slice(0,60),link_url:h.slice(0,100)})},true)})();</script>`;

export function gaTag(request, url, res) {
  if (request.method !== 'GET' || res.status !== 200 || SKIP.test(url.pathname)) return res;
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  return new HTMLRewriter().on('head', { element(e) { e.append(SNIPPET, { html: true }); } }).transform(res);
}

/* ---------- 서비스계정 토큰 ---------- */
const b64u = (buf) => {
  const bytes = typeof buf === 'string' ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
let tk = { v: '', exp: 0 };
async function token(env) {
  if (tk.v && Date.now() < tk.exp) return tk.v;
  if (!env.GA_SA_JSON) throw new Error('GA_SA_JSON 시크릿이 없어요');
  const sa = JSON.parse(env.GA_SA_JSON), now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${b64u(sig)}` });
  const j = await r.json();
  if (!j.access_token) throw new Error(`GA 토큰 발급 실패: ${j.error || r.status}`);
  tk = { v: j.access_token, exp: Date.now() + 50 * 60e3 };
  return tk.v;
}
async function gpost(env, path, body) {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${env.GA4_PROPERTY || DEF_PROPERTY}${path}`, { method: 'POST', headers: { authorization: `Bearer ${await token(env)}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `GA HTTP ${r.status}`);
  return j;
}
// 행을 {차원이름: 값, 지표이름: 숫자} 객체로
const objs = (rep) => {
  const dh = (rep.dimensionHeaders || []).map((h) => h.name), mh = (rep.metricHeaders || []).map((h) => h.name);
  return (rep.rows || []).map((r) => {
    const o = {};
    dh.forEach((n, i) => { o[n] = r.dimensionValues[i].value; });
    mh.forEach((n, i) => { o[n] = Number(r.metricValues[i].value); });
    return o;
  });
};
const D = (...n) => n.map((name) => ({ name }));
const desc = (metricName) => [{ metric: { metricName }, desc: true }];

/* ---------- 보고서 ---------- */
const cache = new Map();
export async function ga4Report(env, q) {
  const n = Math.min(365, Math.max(1, parseInt(q.get('days') || '7', 10) || 7));
  const ck = `r${n}`, hit = cache.get(ck);
  if (hit && Date.now() - hit.at < 55e3) return hit.v;
  const cur = [{ startDate: n === 1 ? 'today' : `${n - 1}daysAgo`, endDate: 'today' }];
  const prev = { startDate: `${2 * n - 1}daysAgo`, endDate: `${n}daysAgo` };
  const keyFilter = { filter: { fieldName: 'eventName', inListFilter: { values: KEY_EVENTS } } };
  const notMine = { notExpression: { filter: { fieldName: 'pageReferrer', stringFilter: { matchType: 'CONTAINS', value: 'm.bizhelp.kr' } } } };
  const batch = (requests) => gpost(env, ':batchRunReports', { requests }).then((j) => (j.reports || []).map(objs));
  const rt = (dims, metrics, limit = 10) => gpost(env, ':runRealtimeReport', { dimensions: D(...dims), metrics: D(...metrics), limit }).then(objs);
  const [b1, b2, b3, b4, rtTot, rtPages, rtSrc, rtEvents, rtMin] = await Promise.all([
    batch([
      { dateRanges: [cur[0], prev], metrics: D('activeUsers', 'newUsers', 'sessions', 'engagedSessions', 'engagementRate', 'averageSessionDuration', 'screenPageViews', 'keyEvents', 'eventCount', 'bounceRate') },
      { dateRanges: n === 1 ? [{ startDate: '6daysAgo', endDate: 'today' }] : cur, dimensions: D('date'), metrics: D('activeUsers', 'sessions', 'screenPageViews', 'keyEvents'), orderBys: [{ dimension: { dimensionName: 'date' } }], limit: 400 },
      { dateRanges: cur, dimensions: D('sessionDefaultChannelGroup'), metrics: D('sessions', 'activeUsers', 'engagementRate', 'averageSessionDuration', 'keyEvents'), orderBys: desc('sessions'), limit: 20 },
      { dateRanges: cur, dimensions: D('sessionSourceMedium'), metrics: D('sessions', 'activeUsers', 'engagementRate', 'averageSessionDuration', 'keyEvents'), orderBys: desc('sessions'), limit: 30 },
      { dateRanges: cur, dimensions: D('landingPage'), metrics: D('sessions', 'engagementRate', 'bounceRate', 'averageSessionDuration', 'keyEvents'), orderBys: desc('sessions'), limit: 25 },
    ]),
    batch([
      { dateRanges: cur, dimensions: D('pagePath'), metrics: D('screenPageViews', 'activeUsers', 'userEngagementDuration', 'keyEvents'), orderBys: desc('screenPageViews'), limit: 25 },
      { dateRanges: cur, dimensions: D('eventName'), metrics: D('eventCount', 'totalUsers'), orderBys: desc('eventCount'), limit: 40 },
      { dateRanges: cur, dimensions: D('deviceCategory'), metrics: D('activeUsers', 'sessions', 'engagementRate', 'keyEvents'), orderBys: desc('activeUsers') },
      { dateRanges: cur, dimensions: D('newVsReturning'), metrics: D('activeUsers', 'sessions', 'engagementRate', 'keyEvents') },
      { dateRanges: cur, dimensions: D('region', 'city'), metrics: D('activeUsers', 'sessions'), orderBys: desc('activeUsers'), limit: 15 },
    ]),
    batch([
      { dateRanges: cur, dimensions: D('hour'), metrics: D('sessions'), orderBys: [{ dimension: { dimensionName: 'hour' } }], limit: 24 },
      { dateRanges: cur, dimensions: D('sessionCampaignName', 'sessionSourceMedium'), metrics: D('sessions', 'keyEvents'), orderBys: desc('sessions'), limit: 20 },
      { dateRanges: cur, dimensions: D('eventName', 'sessionSourceMedium'), metrics: D('eventCount'), dimensionFilter: keyFilter, orderBys: desc('eventCount'), limit: 30 },
      { dateRanges: cur, dimensions: D('pageReferrer'), metrics: D('sessions'), dimensionFilter: notMine, orderBys: desc('sessions'), limit: 15 },
      { dateRanges: cur, dimensions: D('operatingSystem', 'browser'), metrics: D('activeUsers'), orderBys: desc('activeUsers'), limit: 10 },
    ]),
    batch([
      { dateRanges: cur, dimensions: D('customEvent:cta_text'), metrics: D('eventCount', 'totalUsers'), dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'cta_click' } } }, orderBys: desc('eventCount'), limit: 20 },
      { dateRanges: cur, dimensions: D('customEvent:form_type', 'eventName'), metrics: D('eventCount'), dimensionFilter: keyFilter, orderBys: desc('eventCount'), limit: 20 },
    ]).catch(() => [[], []]), // 맞춤 측정기준이 아직 반영 전이면 빈 표
    rt([], ['activeUsers']),
    rt(['unifiedScreenName'], ['activeUsers', 'screenPageViews']),
    rt(['deviceCategory', 'city'], ['activeUsers']),
    rt(['eventName'], ['eventCount'], 20),
    rt(['minutesAgo'], ['activeUsers'], 30),
  ]);
  const [sum, daily, channels, sources, landing] = b1;
  const [pages, events, devices, nvr, cities] = b2;
  const [hours, campaigns, keyBySource, referrers, os] = b3;
  const [ctas, forms] = b4;
  const tot = sum.find((r) => r.dateRange === 'date_range_0') || sum[0] || {}, ptot = sum.find((r) => r.dateRange === 'date_range_1') || {};
  const ev = Object.fromEntries(events.map((e) => [e.eventName, e]));
  const funnel = [['page_view', '방문(페이지 본 사람)'], ...FUNNEL].map(([k, l]) => ({ k, l, users: ev[k]?.totalUsers || (k === 'page_view' ? tot.activeUsers || 0 : 0), count: ev[k]?.eventCount || 0 }));
  const v = {
    n, at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '), property: env.GA4_PROPERTY || DEF_PROPERTY, id: GA_ID,
    tot, ptot, daily, channels, sources, landing, pages, events, devices, nvr, cities, hours, campaigns, keyBySource, referrers, os, ctas, forms, funnel,
    rt: { users: rtTot[0]?.activeUsers || 0, pages: rtPages, src: rtSrc, events: rtEvents, minutes: rtMin },
  };
  v.insights = insight(v);
  cache.set(ck, { at: Date.now(), v });
  return v;
}

function insight(d) {
  const out = [], t = d.tot, p = d.ptot, pct = (a, b) => (b ? Math.round((a / b) * 100) : 0), N = (x) => Math.round(x || 0).toLocaleString('ko-KR');
  if (!t.sessions) return [`GA4(${d.id})는 2026-12-10부터 모으기 시작했어요. 표준 보고서는 보통 몇 시간 늦게 채워지고, 실시간(위)은 바로 보여요. 오늘 저녁이나 내일 다시 보세요.`];
  const g = (a, b) => (b ? `${a >= b ? '▲' : '▼'}${Math.abs(pct(a - b, b))}%` : '비교 없음');
  out.push(`최근 ${d.n}일 사용자 ${N(t.activeUsers)}명(신규 ${N(t.newUsers)}), 세션 ${N(t.sessions)}회. 직전 같은 기간 대비 사용자 ${g(t.activeUsers, p.activeUsers)}, 세션 ${g(t.sessions, p.sessions)}.`);
  out.push(`참여율 ${(t.engagementRate * 100).toFixed(0)}%(10초 넘게 머물렀거나 2쪽 이상 본 세션), 평균 세션 ${Math.round(t.averageSessionDuration)}초, 세션당 ${(t.screenPageViews / t.sessions).toFixed(1)}쪽.`);
  const ke = t.keyEvents || 0;
  out.push(ke ? `주요 이벤트(신청·주문·가입·상담 등) ${N(ke)}건, 세션 대비 ${((ke / t.sessions) * 100).toFixed(1)}%.` : '이 기간 주요 이벤트(신청·주문·가입·상담)는 0건이에요. 아래 깔때기에서 어디서 빠지는지 보세요.');
  const ch = d.channels, top = ch[0];
  if (top) out.push(`가장 큰 유입 채널은 '${chName(top.sessionDefaultChannelGroup)}'로 세션의 ${pct(top.sessions, t.sessions)}%예요.`);
  const org = ch.filter((c) => /Organic Search/.test(c.sessionDefaultChannelGroup)).reduce((a, c) => a + c.sessions, 0);
  if (t.sessions >= 20 && pct(org, t.sessions) < 20) out.push(`검색 유입이 ${pct(org, t.sessions)}%로 낮아요. 구글·네이버 검색 등록과 블로그·매거진 글의 링크를 늘리는 게 1순위예요.`);
  const ai = d.sources.filter((s) => /chatgpt|openai|perplexity|gemini|claude|copilot/i.test(s.sessionSourceMedium));
  if (ai.length) out.push(`AI 답변에서 들어온 세션 ${N(ai.reduce((a, s) => a + s.sessions, 0))}회(${ai.map((s) => s.sessionSourceMedium.split(' / ')[0]).join(', ')}).`);
  const good = d.sources.filter((s) => s.sessions >= 5).sort((a, b) => b.engagementRate - a.engagementRate)[0];
  if (good) out.push(`세션 5회 이상 경로 중 참여율이 가장 높은 곳은 ${good.sessionSourceMedium}(${(good.engagementRate * 100).toFixed(0)}%)예요. 이쪽 노출을 늘리면 효율이 좋아요.`);
  const weak = d.landing.filter((l) => l.sessions >= 5 && l.engagementRate < 0.4).sort((a, b) => b.sessions - a.sessions)[0];
  if (weak) out.push(`첫 페이지 ${weak.landingPage}는 세션 ${N(weak.sessions)}회인데 참여율 ${(weak.engagementRate * 100).toFixed(0)}%로 낮아요. 첫 화면 문구·속도·버튼 위치를 먼저 손보세요.`);
  const mob = d.devices.find((x) => x.deviceCategory === 'mobile');
  if (mob) out.push(`모바일 사용자 비율 ${pct(mob.activeUsers, t.activeUsers)}%${mob.engagementRate ? `, 모바일 참여율 ${(mob.engagementRate * 100).toFixed(0)}%` : ''}.`);
  const ret = d.nvr.find((x) => x.newVsReturning === 'returning');
  if (ret) out.push(`재방문 사용자 ${N(ret.activeUsers)}명(${pct(ret.activeUsers, t.activeUsers)}%). 다시 온 사람은 비교·결제 단계일 가능성이 커요.`);
  const f = d.funnel, drop = f.slice(1).map((s, i) => ({ s, prev: f[i] })).filter((x) => x.prev.users > 0).sort((a, b) => (a.s.users / a.prev.users) - (b.s.users / b.prev.users))[0];
  if (drop && drop.prev.users >= 5) out.push(`깔때기에서 가장 많이 빠지는 곳: '${drop.prev.l}' → '${drop.s.l}' (${N(drop.prev.users)}명 → ${N(drop.s.users)}명).`);
  const hr = [...d.hours].sort((a, b) => b.sessions - a.sessions)[0];
  if (hr) out.push(`세션이 가장 많은 시간은 ${Number(hr.hour)}시예요. 블로그·SNS 발행과 광고를 이 시간 전후에 맞추세요.`);
  const city = d.cities.filter((c) => c.city !== '(not set)')[0];
  if (city) out.push(`지역은 ${city.region} ${city.city}가 가장 많아요(${N(city.activeUsers)}명).`);
  return out;
}
const CH = { 'Organic Search': '자연 검색', Direct: '직접 방문', Referral: '추천 사이트', 'Organic Social': 'SNS', 'Paid Search': '검색 광고', 'Paid Social': 'SNS 광고', Email: '메일', Unassigned: '분류 안 됨', Display: '디스플레이 광고', 'Organic Video': '동영상', 'Cross-network': '여러 네트워크', 'Organic Shopping': '쇼핑' };
export const chName = (c) => CH[c] ? `${CH[c]}(${c})` : c;

/* ---------- 화면(탭) ---------- */
export const GA_UI = `<section id="ga">
<p class="meta"><span class="live" id="g-live">실시간 0명</span> · <span id="g-at">GA4 불러오는 중…</span> · 측정 ID <code>${GA_ID}</code></p>
<div class="grid k" id="g-kpi"></div>
<div class="card mt"><h2>GA4 분석 요약</h2><ul class="ins" id="g-ins"></ul></div>
<div class="grid two mt"><div class="card"><h2>실시간 · 지난 30분 분당 사용자</h2><div class="chart" id="g-min" style="height:90px"></div></div><div class="card"><h2>실시간 · 보고 있는 페이지</h2><div id="g-rtp"></div></div>
<div class="card"><h2>실시간 · 기기·도시</h2><div id="g-rts"></div></div><div class="card"><h2>실시간 · 이벤트(30분)</h2><div id="g-rte"></div></div></div>
<div class="card mt"><h2>날짜별 사용자·세션 <span class="meta">(진한 막대: 사용자, 연한 막대: 세션, 숫자: 주요 이벤트)</span></h2><div class="chart" id="g-chart"></div></div>
<div class="card mt"><h2>전환 깔때기 <span class="meta">(사람 수 기준, 이벤트를 한 번이라도 일으킨 사용자)</span></h2><div id="g-funnel"></div></div>
<div class="grid two mt"><div class="card"><h2>채널 그룹</h2><div id="g-ch"></div></div><div class="card"><h2>소스 / 매체</h2><div id="g-src"></div></div>
<div class="card"><h2>방문 페이지(첫 페이지)</h2><div id="g-land"></div></div><div class="card"><h2>많이 본 페이지</h2><div id="g-pages"></div></div>
<div class="card"><h2>주요 이벤트 · 어디서 왔나</h2><div id="g-kes"></div></div><div class="card"><h2>신청 종류(form_type)</h2><div id="g-forms"></div></div>
<div class="card"><h2>누른 버튼(cta_click)</h2><div id="g-cta"></div></div><div class="card"><h2>전체 이벤트</h2><div id="g-ev"></div></div>
<div class="card"><h2>추천한 페이지(리퍼러)</h2><div id="g-ref"></div></div><div class="card"><h2>캠페인(utm)</h2><div id="g-camp"></div></div>
<div class="card"><h2>기기 · 신규/재방문</h2><div id="g-dev"></div></div><div class="card"><h2>지역</h2><div id="g-city"></div></div>
<div class="card"><h2>OS · 브라우저</h2><div id="g-os"></div></div><div class="card"><h2>시간대별 세션</h2><div class="chart" id="g-hours" style="height:110px"></div></div></div>
<p class="meta mt">GA4 표준 보고서는 몇 시간 늦게 반영돼요. 실시간 칸은 바로 보여요. 같은 화면의 '자체 수집' 탭은 광고 차단과 상관없이 서버에서 센 숫자라 GA4보다 조금 많게 나올 수 있어요.</p>
</section>`;

export const GA_JS = `
const P=x=>((x||0)*100).toFixed(0)+'%',SEC=x=>{x=Math.round(x||0);return x>=60?Math.floor(x/60)+'분 '+(x%60)+'초':x+'초'};
const CHN=${JSON.stringify(CH)};
async function gaLoad(){try{const r=await fetch('/traffic/ga?days='+D,{cache:'no-store'});if(r.status===401){location.reload();return}const d=await r.json();if(d.error)throw new Error(d.error);gaDraw(d)}catch(e){$('g-at').textContent='GA4를 불러오지 못했어요: '+e.message}}
function gaDraw(d){const t=d.tot,p=d.ptot;$('g-live').textContent='실시간 '+d.rt.users+'명(30분)';$('g-at').textContent=d.at+' 기준 · 최근 '+d.n+'일 · 속성 '+d.property;
$('g-kpi').innerHTML=[['사용자',t.activeUsers,p.activeUsers],['신규 사용자',t.newUsers,p.newUsers],['세션',t.sessions,p.sessions],['참여 세션',t.engagedSessions,p.engagedSessions],['참여율',P(t.engagementRate),null,t.engagementRate,p.engagementRate],['평균 세션 시간',SEC(t.averageSessionDuration),null,t.averageSessionDuration,p.averageSessionDuration],['페이지 보기',t.screenPageViews,p.screenPageViews],['주요 이벤트',t.keyEvents,p.keyEvents],['전환율(주요/세션)',t.sessions?(t.keyEvents/t.sessions*100).toFixed(1)+'%':'0%',null],['이탈률',P(t.bounceRate),null]].map(([l,v,pv,a,b])=>'<div class="card kv"><span>'+l+'</span><b>'+(typeof v==='number'?N(v):v)+'</b>'+(pv!=null?delta(v||0,pv)+' <span>직전 '+N(pv)+'</span>':a!=null?delta(a||0,b||0):'')+'</div>').join('');
$('g-ins').innerHTML=d.insights.map(x=>'<li>'+E(x)+'</li>').join('');
const mm=Object.fromEntries(d.rt.minutes.map(x=>[+x.minutesAgo,x.activeUsers])),mx0=Math.max(1,...Object.values(mm));$('g-min').innerHTML=Array.from({length:30},(_,i)=>29-i).map(m=>'<div title="'+m+'분 전 '+(mm[m]||0)+'명"><i style="height:'+((mm[m]||0)/mx0*70)+'px"></i><small>'+(m%5?'':m)+'</small></div>').join('');
$('g-rtp').innerHTML=tbl(d.rt.pages,[{h:'페이지 제목',k:'unifiedScreenName'},{h:'사용자',k:'activeUsers',n:1},{h:'보기',k:'screenPageViews',n:1}],'activeUsers');
$('g-rts').innerHTML=tbl(d.rt.src,[{h:'기기',k:'deviceCategory'},{h:'도시',k:'city'},{h:'사용자',k:'activeUsers',n:1}],'activeUsers');
$('g-rte').innerHTML=tbl(d.rt.events,[{h:'이벤트',k:'eventName'},{h:'횟수',k:'eventCount',n:1}],'eventCount');
const dl=d.daily.map(x=>({day:x.date.slice(0,4)+'-'+x.date.slice(4,6)+'-'+x.date.slice(6),u:x.activeUsers,s:x.sessions,k:x.keyEvents})),mx=Math.max(1,...dl.map(x=>Math.max(x.u,x.s)));
$('g-chart').innerHTML=dl.length?dl.map(x=>'<div title="'+x.day+' 사용자 '+x.u+' · 세션 '+x.s+' · 주요 이벤트 '+x.k+'">'+(x.k?'<small style="color:#0f9d58;font-weight:700">'+x.k+'</small>':'')+'<s style="height:'+(Math.max(0,x.s-x.u)/mx*130)+'px"></s><i style="height:'+(x.u/mx*130)+'px"></i><small>'+(dl.length<=31?x.day.slice(5).replace('-','/'):'')+'</small></div>').join(''):'<p class=empty>아직 없어요</p>';
const f0=Math.max(1,d.funnel[0].users);$('g-funnel').innerHTML='<table><tr><th>단계</th><th class=n>사람</th><th class=n>이벤트</th><th class=n>첫 단계 대비</th><th class=n>앞 단계 대비</th></tr>'+d.funnel.map((s,i)=>'<tr><td>'+E(s.l)+' <span class=meta>'+s.k+'</span><div class=bg><i style="width:'+Math.max(2,Math.round(s.users/f0*100))+'%"></i></div></td><td class=n>'+N(s.users)+'</td><td class=n>'+N(s.count)+'</td><td class=n>'+Math.round(s.users/f0*100)+'%</td><td class=n>'+(i&&d.funnel[i-1].users?Math.round(s.users/d.funnel[i-1].users*100)+'%':'-')+'</td></tr>').join('')+'</table>';
const chn=c=>CHN[c]?CHN[c]+' ('+c+')':c;
$('g-ch').innerHTML=tbl(d.channels,[{h:'채널',f:r=>chn(r.sessionDefaultChannelGroup)},{h:'세션',k:'sessions',n:1},{h:'사용자',k:'activeUsers',n:1},{h:'참여율',f:r=>P(r.engagementRate)},{h:'주요',k:'keyEvents',n:1}],'sessions');
$('g-src').innerHTML=tbl(d.sources,[{h:'소스 / 매체',k:'sessionSourceMedium'},{h:'세션',k:'sessions',n:1},{h:'참여율',f:r=>P(r.engagementRate)},{h:'평균',f:r=>SEC(r.averageSessionDuration)},{h:'주요',k:'keyEvents',n:1}],'sessions');
$('g-land').innerHTML=tbl(d.landing,[{h:'첫 페이지',k:'landingPage'},{h:'세션',k:'sessions',n:1},{h:'참여율',f:r=>P(r.engagementRate)},{h:'이탈률',f:r=>P(r.bounceRate)},{h:'주요',k:'keyEvents',n:1}],'sessions');
$('g-pages').innerHTML=tbl(d.pages,[{h:'페이지',k:'pagePath'},{h:'보기',k:'screenPageViews',n:1},{h:'사용자',k:'activeUsers',n:1},{h:'1인 체류',f:r=>SEC(r.userEngagementDuration/Math.max(1,r.activeUsers))},{h:'주요',k:'keyEvents',n:1}],'screenPageViews');
$('g-kes').innerHTML=tbl(d.keyBySource,[{h:'이벤트',k:'eventName'},{h:'소스 / 매체',k:'sessionSourceMedium'},{h:'횟수',k:'eventCount',n:1}],'eventCount');
$('g-forms').innerHTML=tbl(d.forms,[{h:'종류',k:'customEvent:form_type'},{h:'이벤트',k:'eventName'},{h:'횟수',k:'eventCount',n:1}],'eventCount');
$('g-cta').innerHTML=tbl(d.ctas,[{h:'버튼 문구',k:'customEvent:cta_text'},{h:'클릭',k:'eventCount',n:1},{h:'사람',k:'totalUsers',n:1}],'eventCount');
$('g-ev').innerHTML=tbl(d.events,[{h:'이벤트',k:'eventName'},{h:'횟수',k:'eventCount',n:1},{h:'사람',k:'totalUsers',n:1}],'eventCount');
$('g-ref').innerHTML=tbl(d.referrers.filter(r=>r.pageReferrer&&r.pageReferrer!=='(not set)'),[{h:'리퍼러',k:'pageReferrer'},{h:'세션',k:'sessions',n:1}],'sessions');
$('g-camp').innerHTML=tbl(d.campaigns.filter(r=>!/^\\((not set|direct|organic|referral)\\)$/.test(r.sessionCampaignName)),[{h:'캠페인',k:'sessionCampaignName'},{h:'소스 / 매체',k:'sessionSourceMedium'},{h:'세션',k:'sessions',n:1},{h:'주요',k:'keyEvents',n:1}],'sessions');
$('g-dev').innerHTML=tbl(d.devices.map(r=>({g:{mobile:'모바일',desktop:'PC',tablet:'태블릿'}[r.deviceCategory]||r.deviceCategory,u:r.activeUsers,s:r.sessions,e:r.engagementRate,k:r.keyEvents})).concat(d.nvr.map(r=>({g:{new:'신규',returning:'재방문'}[r.newVsReturning]||r.newVsReturning,u:r.activeUsers,s:r.sessions,e:r.engagementRate,k:r.keyEvents}))),[{h:'구분',k:'g'},{h:'사용자',k:'u',n:1},{h:'세션',k:'s',n:1},{h:'참여율',f:r=>P(r.e)},{h:'주요',k:'k',n:1}],'u');
$('g-city').innerHTML=tbl(d.cities,[{h:'지역',f:r=>r.region+' '+r.city},{h:'사용자',k:'activeUsers',n:1},{h:'세션',k:'sessions',n:1}],'activeUsers');
$('g-os').innerHTML=tbl(d.os,[{h:'OS · 브라우저',f:r=>r.operatingSystem+' · '+r.browser},{h:'사용자',k:'activeUsers',n:1}],'activeUsers');
const hm=Object.fromEntries(d.hours.map(x=>[+x.hour,x.sessions])),hx=Math.max(1,...d.hours.map(x=>x.sessions));$('g-hours').innerHTML=Array.from({length:24},(_,h)=>'<div title="'+h+'시 '+(hm[h]||0)+'"><i style="height:'+((hm[h]||0)/hx*90)+'px"></i><small>'+(h%3?'':h)+'</small></div>').join('')}
`;
