// 간편로그인(카카오·네이버·구글·애플) → free_members 가입·로그인. 키를 넣은 곳만 /free에 버튼이 나온다.
// 흐름: /auth/<p>/start → 제공자 동의 화면 → /auth/<p>/callback
//   · 가입된 계정이면 쿠키(fm)를 내주고 /free#f (바로 2단계)
//   · 처음이면 서명한 임시 쿠키(op, 20분)에 프로필을 담아 /free?join=1#su → 약관 동의(POST /api/free/signup, social:true) 뒤 가입
// 제공자 콘솔에 등록할 Redirect URI: https://m.bizhelp.kr/auth/<kakao|naver|google|apple>/callback
// 비밀값(wrangler secret put): AUTH_SECRET(임시 쿠키 서명, 필수), KAKAO_CLIENT_ID(REST API 키)·KAKAO_CLIENT_SECRET(콘솔에서 켰을 때만),
//   NAVER_CLIENT_ID·NAVER_CLIENT_SECRET, GOOGLE_CLIENT_ID·GOOGLE_CLIENT_SECRET,
//   APPLE_CLIENT_ID(Services ID)·APPLE_TEAM_ID·APPLE_KEY_ID·APPLE_PRIVATE_KEY(.p8 파일 내용)
// 테이블: sql/free-social.sql
const enc = new TextEncoder();
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = (s) => b64u(enc.encode(s));
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MEMBER_COOKIE = 'fm';
const STATE_COOKIE = 'oa'; // <제공자>.<state>, 10분
const PENDING_COOKIE = 'op'; // 약관 동의 전 프로필, 20분
const PENDING_MS = 20 * 60_000;

export const PROVIDERS = {
  kakao: { label: '카카오', ready: (e) => !!e.KAKAO_CLIENT_ID },
  naver: { label: '네이버', ready: (e) => !!(e.NAVER_CLIENT_ID && e.NAVER_CLIENT_SECRET) },
  google: { label: 'Google', ready: (e) => !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET) },
  apple: { label: 'Apple', ready: (e) => !!(e.APPLE_CLIENT_ID && e.APPLE_TEAM_ID && e.APPLE_KEY_ID && e.APPLE_PRIVATE_KEY) },
};
// 화면에 낼 버튼 순서. 서명 키가 없으면 전부 끈다
export const socialProviders = (env) => (env.AUTH_SECRET ? Object.keys(PROVIDERS).filter((p) => PROVIDERS[p].ready(env)) : []);

/* ---------- 쿠키 ---------- */
export const cookieOf = (request, key) => (request.headers.get('cookie') || '').split(/;\s*/).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]).find(([k]) => k === key)?.[1] || '';
export const memberCookie = (token) => `${MEMBER_COOKIE}=${token}; Path=/; Max-Age=${60 * 60 * 24 * 180}; HttpOnly; Secure; SameSite=Lax`;
export const CLEAR_MEMBER = `${MEMBER_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export const CLEAR_PENDING = `${PENDING_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
// 애플은 콜백이 다른 사이트에서 오는 POST라 SameSite=Lax 쿠키가 실려 오지 않는다
const stateCookie = (p, v, age) => `${STATE_COOKIE}=${v}; Path=/auth; Max-Age=${age}; HttpOnly; Secure; SameSite=${p === 'apple' ? 'None' : 'Lax'}`;

/* ---------- 서명(임시 쿠키) ---------- */
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg))));
}
export async function seal(env, obj) {
  const body = b64uStr(JSON.stringify(obj));
  return `${body}.${await hmac(env.AUTH_SECRET, body)}`;
}
export async function unseal(env, v, now = Date.now()) {
  const [body, sig] = String(v || '').split('.');
  if (!body || !sig || !env.AUTH_SECRET) return null;
  const want = await hmac(env.AUTH_SECRET, body);
  if (sig.length !== want.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= sig.charCodeAt(i) ^ want.charCodeAt(i);
  if (diff) return null;
  try {
    const o = JSON.parse(new TextDecoder().decode(unb64u(body)));
    return o && o.exp > now ? o : null;
  } catch { return null; }
}
// 로그인은 했지만 아직 약관 동의 전인 프로필
export const pendingOf = (request, env) => unseal(env, cookieOf(request, PENDING_COOKIE));

/* ---------- 제공자 ---------- */
// 휴대폰만 남긴다(+82 10-1234-5678 → 010-1234-5678). 아니면 빈 값
export function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('82')) d = '0' + d.slice(2);
  return /^01[016789]\d{7,8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}` : '';
}
export function normProfile(raw) {
  const email = clip(raw?.email, 100).toLowerCase();
  const ok = EMAIL_RE.test(email);
  return { sub: clip(String(raw?.sub ?? ''), 120), email: ok ? email : '', verified: ok && raw?.verified === true, name: clip(raw?.name, 50), phone: normPhone(raw?.phone) };
}

export function authUrl(p, env, redirect, state) {
  const q = (base, o) => `${base}?${new URLSearchParams(o)}`;
  if (p === 'kakao') return q('https://kauth.kakao.com/oauth/authorize', { response_type: 'code', client_id: env.KAKAO_CLIENT_ID, redirect_uri: redirect, state });
  if (p === 'naver') return q('https://nid.naver.com/oauth2.0/authorize', { response_type: 'code', client_id: env.NAVER_CLIENT_ID, redirect_uri: redirect, state });
  if (p === 'google') return q('https://accounts.google.com/o/oauth2/v2/auth', { response_type: 'code', client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, state, scope: 'openid email profile', prompt: 'select_account' });
  return q('https://appleid.apple.com/auth/authorize', { response_type: 'code', response_mode: 'form_post', client_id: env.APPLE_CLIENT_ID, redirect_uri: redirect, state, scope: 'name email' });
}

const postForm = (u, o) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8', accept: 'application/json' }, body: new URLSearchParams(o) }).then((r) => r.json());
const getJson = (u, token) => fetch(u, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } }).then((r) => r.json());
// 토큰 주소에서 TLS로 직접 받은 id_token이라 서명 검사 없이 내용만 읽는다(OIDC Core 3.1.3.7)
const jwtBody = (t) => JSON.parse(new TextDecoder().decode(unb64u(String(t).split('.')[1] || '')));
const need = (v, what) => { if (!v) throw new Error(what); return v; };

// 애플 client_secret: Services ID 키(.p8)로 서명한 5분짜리 JWT
export async function appleSecret(env, now = Math.floor(Date.now() / 1000)) {
  const head = b64uStr(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID }));
  const body = b64uStr(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env.APPLE_CLIENT_ID }));
  const der = Uint8Array.from(atob(String(env.APPLE_PRIVATE_KEY).replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}

// 인증 코드 → 프로필 { sub, email, verified, name, phone }
async function fetchProfile(p, env, q, redirect) {
  const code = q.get('code');
  if (p === 'kakao') {
    const t = await postForm('https://kauth.kakao.com/oauth/token', { grant_type: 'authorization_code', client_id: env.KAKAO_CLIENT_ID, redirect_uri: redirect, code, ...(env.KAKAO_CLIENT_SECRET && { client_secret: env.KAKAO_CLIENT_SECRET }) });
    const u = await getJson('https://kapi.kakao.com/v2/user/me', need(t.access_token, `kakao token: ${t.error_description || t.error}`));
    const a = u.kakao_account || {};
    return { sub: u.id, email: a.email, verified: a.is_email_valid === true && a.is_email_verified === true, name: a.name || a.profile?.nickname || u.properties?.nickname, phone: a.phone_number };
  }
  if (p === 'naver') {
    const t = await postForm('https://nid.naver.com/oauth2.0/token', { grant_type: 'authorization_code', client_id: env.NAVER_CLIENT_ID, client_secret: env.NAVER_CLIENT_SECRET, code, state: q.get('state') });
    const u = (await getJson('https://openapi.naver.com/v1/nid/me', need(t.access_token, `naver token: ${t.error_description || t.error}`))).response || {};
    return { sub: u.id, email: u.email, verified: false, name: u.name || u.nickname, phone: u.mobile }; // 네이버가 주는 건 '연락처 이메일'이라 계정마다 고유하지 않다. 다른 회원에 자동으로 붙이지 않는다
  }
  if (p === 'google') {
    const t = await postForm('https://oauth2.googleapis.com/token', { grant_type: 'authorization_code', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect, code });
    const c = jwtBody(need(t.id_token, `google token: ${t.error_description || t.error}`));
    return { sub: c.sub, email: c.email, verified: c.email_verified === true, name: c.name };
  }
  const t = await postForm('https://appleid.apple.com/auth/token', { grant_type: 'authorization_code', client_id: env.APPLE_CLIENT_ID, client_secret: await appleSecret(env), redirect_uri: redirect, code });
  const c = jwtBody(need(t.id_token, `apple token: ${t.error_description || t.error}`));
  let name = '';
  try { const n = JSON.parse(q.get('user') || '{}').name || {}; name = `${n.lastName || ''}${n.firstName || ''}`; } catch {} // 이름은 첫 로그인 때만 온다
  return { sub: c.sub, email: c.email, verified: c.email_verified === true || c.email_verified === 'true', name };
}

/* ---------- 라우트 ---------- */
function go(url, path, cookies = []) {
  const res = new Response(null, { status: 302, headers: { location: new URL(path, url.origin).toString(), 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  for (const c of cookies) res.headers.append('set-cookie', c);
  return res;
}
const back = (url, why, cookies, nx) => go(url, nx ? `${nx}&login=${why}` : `/free?login=${why}#su`, cookies);
// 시안 결제 화면(/order?plan=sian...)에서 로그인하면 끝나고 그 화면으로 돌아온다(2026-12-08). 다른 주소는 받지 않는다
const NEXT_COOKIE = 'nx';
const safeNext = (v) => { try { v = decodeURIComponent(v || ''); } catch { return ''; } return /^\/order\?[\w=&%.-]{1,200}$/.test(v) ? v : ''; };
const nextCookie = (p, v, age) => `${NEXT_COOKIE}=${v}; Path=/auth; Max-Age=${age}; HttpOnly; Secure; SameSite=${p === 'apple' ? 'None' : 'Lax'}`;

export async function authRoutes(request, env, url) {
  const m = url.pathname.match(/^\/auth\/(kakao|naver|google|apple)\/(start|callback)$/);
  if (!m) return null;
  const [, p, step] = m;
  const nx = step === 'start' ? safeNext(url.searchParams.get('next')) : safeNext(cookieOf(request, NEXT_COOKIE));
  if (!env.LEADS || !socialProviders(env).includes(p)) return back(url, 'off', [], nx);
  const redirect = `${url.origin}/auth/${p}/callback`;
  if (step === 'start') {
    const state = rnd(24);
    return go(url, authUrl(p, env, redirect, state), [stateCookie(p, `${p}.${state}`, 600), nextCookie(p, nx ? encodeURIComponent(nx) : '', nx ? 900 : 0)]);
  }
  const clear = stateCookie(p, '', 0);
  const clearNx = nextCookie(p, '', 0);
  let q = url.searchParams;
  if (request.method === 'POST') { // 애플 form_post
    q = new URLSearchParams();
    try { for (const [k, v] of await request.formData()) if (typeof v === 'string') q.set(k, v); } catch {}
  }
  if (q.get('error') || !q.get('code')) return back(url, 'cancel', [clear, clearNx], nx);
  const state = q.get('state') || '';
  if (!state || cookieOf(request, STATE_COOKIE) !== `${p}.${state}`) return back(url, 'retry', [clear, clearNx], nx);
  let prof;
  try {
    prof = normProfile(await fetchProfile(p, env, q, redirect));
    need(prof.sub, `${p}: 회원 고유값 없음`);
  } catch (e) {
    console.error('social login', p, String(e?.message || e).slice(0, 300));
    return back(url, 'fail', [clear, clearNx], nx);
  }
  const db = env.LEADS;
  let member = await db.prepare('SELECT m.token FROM free_identities i JOIN free_members m ON m.id = i.member_id WHERE i.provider = ? AND i.sub = ?').bind(p, prof.sub).first();
  if (!member && prof.email && prof.verified) { // 이메일로 먼저 가입했던 회원이면 이 계정을 붙인다
    const row = await db.prepare('SELECT id, token FROM free_members WHERE email = ?').bind(prof.email).first();
    if (row) {
      await db.prepare('INSERT OR IGNORE INTO free_identities (provider, sub, member_id, email) VALUES (?, ?, ?, ?)').bind(p, prof.sub, row.id, prof.email).run();
      member = row;
    }
  }
  if (member) return go(url, nx || '/free?login=ok#f', [clear, clearNx, CLEAR_PENDING, memberCookie(member.token)]);
  const op = await seal(env, { p, sub: prof.sub, email: prof.email, v: prof.verified, name: prof.name, phone: prof.phone, exp: Date.now() + PENDING_MS });
  return go(url, nx || '/free?join=1#su', [clear, clearNx, `${PENDING_COOKIE}=${op}; Path=/; Max-Age=${PENDING_MS / 1000}; HttpOnly; Secure; SameSite=Lax`]);
}

// 동의 화면 입력 검사. pend는 pendingOf 결과
export function parseSocialSignup(b, pend) {
  const name = clip(b?.name, 50) || clip(pend?.name, 50);
  if (!name) return { error: '이름 또는 업체명을 적어 주세요.' };
  // 제공자가 확인해 준 이메일은 그대로 쓰고, 아니면(네이버 연락처 이메일·애플 미제공) 직접 고친 값을 받는다
  const typed = clip(b?.email, 100).toLowerCase();
  const email = pend?.email && pend?.v ? pend.email : typed || pend?.email || '';
  if (!EMAIL_RE.test(email)) return { error: '이메일을 정확히 적어 주세요.' };
  if (b?.terms !== true) return { error: '필수 약관에 동의해 주세요.' };
  return { data: { name, phone: normPhone(pend?.phone), email, marketing: b?.marketing === true ? 1 : 0, trusted: !!(pend?.email && pend?.v) } };
}
