// m.bizhelp.kr — 정적 페이지 + 상담 신청 API. 접수는 on.bizhelp.kr과 같은 D1(bizhelp-leads)에 쌓여 db.bizhelp.kr에서 본다.
// 주문·결제(/order, /admin)는 orders.js. 같은 D1의 orders 테이블을 쓴다.
import templates from './templates.json';
import { orderRoutes } from './orders.js';
import { withRef } from './partners.js';
import { freeRoutes } from './free.js';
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

async function lead(request, env, url) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readSmallBody(request);
  if (raw === null) return json({ error: '문의 내용이 너무 길어요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  if (body?.website) return json({ ok: true }); // 봇용 숨김 칸
  const phone = clip(body?.phone, 30);
  if (!/^[0-9+\-\s()]{9,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) {
    return json({ error: '연락처를 정확히 적어 주세요.' }, 400);
  }
  const email = clip(body?.email, 100);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: '이메일 형식을 확인해 주세요.' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `lead:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  await env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(clip(body?.name, 50), phone, email, clip(body?.message, 1000), clip(body?.page, 200)).run();
  return json({ ok: true });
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
    const res = await route(request, env, ctx, url);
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
    if (url.pathname === '/api/lead') {
      return request.method === 'POST' ? lead(request, env, url) : json({ error: '허용되지 않은 요청이에요.' }, 405);
    }
    const free = await freeRoutes(request, env, url, ctx, readSmallBody); // 무료 원페이지(/free, /api/free, /p/<슬러그>)
    if (free) return free;
    // 템플릿 목록은 홈에 있다
    if (url.pathname === '/templates' || url.pathname === '/templates/') return Response.redirect(new URL('/#templates', url), 302);
    const order = await orderRoutes(request, env, url, templates, ctx);
    if (order) return withRef(request, env, url, ctx, order);
    return withRef(request, env, url, ctx, await env.ASSETS.fetch(request)); // ?ref= 로 온 홈·템플릿에 추천 쿠키
}
