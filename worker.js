// m.bizhelp.kr — 정적 페이지 + 상담 신청 API. 접수는 on.bizhelp.kr과 같은 D1(bizhelp-leads)에 쌓여 db.bizhelp.kr에서 본다.
// 주문·결제(/order, /admin)는 orders.js. 같은 D1의 orders 테이블을 쓴다.
import templates from './templates.json' with { type: 'json' };
import sians from './sians.json' with { type: 'json' };
import { orderRoutes } from './orders.js';
import { withRef } from './partners.js';
import { freeRoutes } from './free.js';
import { prdRoutes } from './prd.js';
import { chatRoutes } from './chat.js';
import { seoCheckRoutes } from './seo-check.js';
import { trafficRoutes, injectTracker } from './traffic.js';
import { gaTag } from './ga4.js';
export { FreeMailer } from './free.js'; // Durable Object(wrangler.jsonc FREE_MAILER)

const MAX_BODY_BYTES = 12_000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex',
    },
  });
}

async function readSmallBody(request, max = MAX_BODY_BYTES) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

// 업체 사이트별 문의 알림 메일(2026-12-10): 페이지 주소에 들어 있는 표시 → 받는 사람들·발신 이름·제목. Apps Script mail은 받는 사람 1명씩이라 따로 보낸다
// 한주소오피스(adbles.com/hanjuso-office/apply 접수, page에 hanjuso-office 포함)는 애드블스 대표 메일로 알린다(2026-12-23)
const LEAD_MAIL = {
  '/h/eoullim/': { tos: ['mirandapark@kakao.com', 'playskang@gmail.com'], name: '어울림마당 홈페이지', subject: '[비즈헬프] 어울림마당 출강 문의' },
  'hanjuso-office': { tos: ['contact@adbles.com'], name: '한주소오피스', subject: '[애드블스] 한주소오피스 상담 접수' },
};
async function lead(request, env, url, ctx) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readSmallBody(request);
  if (raw === null) return json({ error: '문의 내용이 너무 길어요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  if (body?.website) return json({ ok: true }); // 봇용 숨김 칸
  // 연락은 이메일로만 받는다(2026-12-08). 옛 화면에서 전화번호가 오면 그대로 남기되 필수는 아니다.
  const email = clip(body?.email, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '답장 받을 이메일을 정확히 적어 주세요.' }, 400);
  const phone = clip(body?.phone, 30);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `lead:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  await env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(clip(body?.name, 50), phone, email, clip(body?.message, 1000), clip(body?.page, 200)).run();
  const page = clip(body?.page, 200), mail = Object.entries(LEAD_MAIL).find(([k]) => page.includes(k))?.[1];
  if (mail && env.FORM_URL && env.FORM_SECRET) {
    const tos = mail.tos, name = clip(body?.name, 50), msg = clip(body?.message, 1000);
    const pageUrl = /^https?:\/\//.test(page) ? page : page.startsWith('/') ? `https://m.bizhelp.kr${page}` : `https://${page}`;
    const text = [msg, '', `담당자: ${name || '-'}`, `이메일: ${email}`, `전화: ${phone || '-'}`, `페이지: ${pageUrl}`].join('\n');
    const send = Promise.all(tos.map((to) => fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to, replyTo: email, name: mail.name, subject: `${mail.subject} · ${name || email}`, text, html: `<div style="font:15px/1.7 sans-serif">${text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/\n/g, '<br>')}</div>` }) }).then((r) => r.json()).catch((e) => ({ ok: false, error: String(e) }))))
      .then((rs) => rs.forEach((r, i) => { if (!r?.ok) console.error('lead mail', tos[i], r?.error); }));
    if (ctx) ctx.waitUntil(send); else await send;
  }
  return json({ ok: true });
}

// 템플릿 상담 팝업 접수(2026-12-24): 회원가입·로그인 없이 바로 입력, 휴대전화·이메일 필수.
// PRD 형태로 정리해 contact@adbles.com 으로 메일(Apps Script FORM_URL/FORM_SECRET 재사용)하고 leads에도 남긴다.
// web.adbles.com은 프록시(ORIGIN_HOST=m.bizhelp.kr)라 Origin이 web.adbles.com으로 오므로 두 도메인을 허용한다.
const TEMPLATE_LEAD_ORIGINS = new Set(['https://web.adbles.com', 'https://m.bizhelp.kr']);
async function templateLead(request, env, url, ctx) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  const origin = request.headers.get('origin');
  if (origin !== url.origin && !TEMPLATE_LEAD_ORIGINS.has(origin)) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readSmallBody(request, 20_000);
  if (raw === null) return json({ error: '문의 내용이 너무 길어요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  if (body?.website) return json({ ok: true }); // 봇용 숨김 칸
  const v = (k, n) => clip(body?.[k], n);
  const company = v('company', 80), manager = v('manager', 50);
  const phone = v('phone', 20), email = v('email', 100);
  if (!company) return json({ error: '회사/가게명을 적어 주세요.' }, 400);
  if (!manager) return json({ error: '담당자 성함을 적어 주세요.' }, 400);
  const digits = phone.replace(/\D/g, '');
  if (!(digits.length >= 10 && digits.length <= 11 && digits.startsWith('01'))) return json({ error: '문의받을 휴대전화를 정확히 적어 주세요.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '문의받을 이메일을 정확히 적어 주세요.' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `lead:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const tplCode = v('tplCode', 60), tplName = v('tplName', 80), tplCat = v('tplCat', 40);
  const rows = [
    ['선택 템플릿', tplName ? `${tplName}${tplCat ? ` · ${tplCat}` : ''} (${tplCode})` : tplCode || '미정'],
    ['회사/가게명', company],
    ['담당자', manager],
    ['휴대전화', phone],
    ['이메일', email],
    ['업종', v('industry', 60)],
    ['지역', v('region', 60)],
    ['원하는 도메인', v('domain', 100)],
    ['필요한 페이지', v('pages', 200)],
    ['문구·사진 보유 여부', v('assets', 60)],
    ['참고 사이트', v('refSite', 200)],
    ['원하는 기능', v('features', 200)],
    ['일정', v('schedule', 60)],
    ['예산 범위', v('budget', 60)],
    ['기타 요청', v('etc', 1000)],
  ];
  const prd = ['[템플릿 상담 PRD]', ...rows.map(([k, val]) => `${k}: ${val || '-'}`)].join('\n');
  const page = v('page', 200) || `web.adbles.com/templates/${tplCode}`;
  await env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(`${company} / ${manager}`.slice(0, 50), phone, email, prd.slice(0, 4000), page).run();
  let mailed = false;
  if (env.FORM_URL && env.FORM_SECRET) {
    const subject = `[템플릿 상담] ${tplName || tplCode || '템플릿 미정'} · ${company}`;
    const html = `<div style="font:15px/1.7 sans-serif">${prd.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/\n/g, '<br>')}</div>`;
    const send = fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to: 'contact@adbles.com', replyTo: email, name: '애드블스 웹솔루션', subject, text: prd, html }) })
      .then((r) => r.json()).then((r) => { if (!r?.ok) console.error('template lead mail', r?.error); })
      .catch((e) => console.error('template lead mail', String(e)));
    mailed = true;
    if (ctx) ctx.waitUntil(send); else await send;
  } else {
    console.error('template lead mail skipped: FORM_URL/FORM_SECRET 없음');
  }
  return json({ ok: true, mailed });
}

// 업체별 시안(sians.json). status 'preview': /sian/<슬러그>/ 에서 결제 띠와 함께 미리보기(검색 제외).
// 결제 후 status를 'live'로 바꾸고 배포하면 m.bizhelp.kr/<슬러그>/ (domain을 넣으면 그 도메인에서도)로 띠·시안 문구 없이 열린다.
// 맞춤 도메인은 wrangler.jsonc routes에 { pattern: "도메인", custom_domain: true }를 더해야 한다.
async function sianRoute(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const byDomain = sians.find((s) => s.status === 'live' && s.domain && (url.hostname === s.domain || url.hostname === `www.${s.domain}`));
  const m = url.pathname.match(/^\/(sian\/)?([a-z0-9-]+)\/?$/);
  const s = byDomain || (m && sians.find((x) => x.slug === m[2]));
  if (!s) return null;
  if (!byDomain && m[1]) { // /sian/<슬러그>/
    if (s.status === 'live') return Response.redirect(new URL(`/${s.slug}/`, url), 301);
    if (!url.pathname.endsWith('/')) return Response.redirect(new URL(`/sian/${s.slug}/`, url), 301);
    const res = await env.ASSETS.fetch(new Request(new URL(`/sian/${s.slug}/`, url), request));
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex, nofollow');
    return out;
  }
  if (!byDomain && s.status !== 'live') return null; // 아직 안 연 시안은 /<슬러그> 로 열지 않는다
  if (byDomain && url.pathname !== '/') return null; // 이미지·자산은 그대로
  if (!byDomain && !url.pathname.endsWith('/')) return Response.redirect(new URL(`/${s.slug}/`, url), 301);
  const res = await env.ASSETS.fetch(new Request(new URL(`/sian/${s.slug}/`, url), request));
  return new HTMLRewriter()
    .on('script[data-sian-bar]', { element: (e) => e.remove() })
    .on('[data-sian-note]', { element: (e) => e.remove() })
    .on('meta[name="robots"]', { element: (e) => e.setAttribute('content', 'index,follow') })
    .on('title', { text: (t) => { t.replace(t.text.replace(' (홈페이지 시안)', '')); } })
    .transform(new Response(res.body, { status: res.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } }));
}

const HSTS = 'max-age=31536000'; // 하위 도메인 전체(includeSubDomains)는 다른 bizhelp 사이트 확인 전이라 걸지 않는다

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // http로 오면 https로(존 설정 "Always Use HTTPS"를 바꿀 권한이 없어 워커에서 한다. run_worker_first: true)
    if (url.protocol === 'http:' && !env.DEV) { // 로컬 wrangler dev는 --var DEV:1 로 http 그대로
      url.protocol = 'https:';
      return new Response(null, { status: 301, headers: { location: url.toString(), 'strict-transport-security': HSTS } });
    }
    const res = gaTag(request, url, injectTracker(request, url, await route(request, env, ctx, url))); // GA4 태그(ga4.js) + 자체 수집 // 유입 분석 수집 스크립트(/traffic)
    const out = new Response(res.body, res);
    out.headers.set('strict-transport-security', HSTS);
    return out;
  },
};

async function route(request, env, ctx, url) {
    // 홍보용 짧은 주소: partner.bizhelp.kr/<경로> → m.bizhelp.kr/partner/<경로> (로그인·추천 쿠키를 한 도메인에 두려고 화면은 m에만)
    if (url.hostname === 'partner.bizhelp.kr' || url.hostname === 'partners.bizhelp.kr') { // s 붙여 치는 경우도 받는다
      const rest = url.pathname.replace(/^\/+|\/+$/g, '');
      return Response.redirect(`https://m.bizhelp.kr/partner${rest ? '/' + rest : ''}${url.search}`, 301);
    }
    const tr = await trafficRoutes(request, env, url, ctx); // 유입 분석(/t.js, /t, /traffic)
    if (tr) return tr;
    if (url.pathname === '/api/lead') {
      return request.method === 'POST' ? lead(request, env, url, ctx) : json({ error: '허용되지 않은 요청이에요.' }, 405);
    }
    if (url.pathname === '/api/template-lead') {
      return request.method === 'POST' ? templateLead(request, env, url, ctx) : json({ error: '허용되지 않은 요청이에요.' }, 405);
    }
    const chat = await chatRoutes(request, env, url); // 상담 채팅(/api/chat/*, /admin/chat)
    if (chat) return chat;
    const seo = await seoCheckRoutes(request, env, url, ctx, readSmallBody); // 검색 진단(/api/seo-check)
    if (seo) return seo;
    const prd = await prdRoutes(request, env, url, ctx, readSmallBody); // 홈페이지 PRD 마법사(/free, /api/prd, /prd/<token>, /h/<슬러그>)
    if (prd) return prd;
    const free = await freeRoutes(request, env, url, ctx, readSmallBody); // 무료 원페이지(/free, /api/free, /p/<슬러그>)
    if (free) return free;
    const sian = await sianRoute(request, env, url);
    if (sian) return sian;
    // 템플릿 목록은 홈에 있다
    if (url.pathname === '/templates' || url.pathname === '/templates/') return Response.redirect(new URL('/#templates', url), 302);
    const order = await orderRoutes(request, env, url, templates, ctx);
    if (order) return withRef(request, env, url, ctx, order);
    return withRef(request, env, url, ctx, await env.ASSETS.fetch(request)); // ?ref= 로 온 홈·템플릿에 추천 쿠키
}
