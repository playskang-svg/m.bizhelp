// node --test scripts/free.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSlug, toSlug, SLUG_RE, parseFree, isLive, renderPage, freeMail, delayMin, CATS } from '../free.js';
import { regionOf } from '../free-ui.js';

const ok = { name: '온담 한식당', cat: 'etc', tagline: '집밥 맛집', phone: '010-1234-5678', email: 'A@b.com', agree: true };

test('업종: 필수이고 목록에 있는 값만, 모든 업종에 기본 문구와 안내 3칸', () => {
  assert.match(parseFree({ ...ok, cat: '' }).error, /업종/);
  assert.match(parseFree({ ...ok, cat: 'toString' }).error, /업종/);
  assert.match(parseFree({ ...ok, cat: 'food' }).error, /유료/);
  for (const c of Object.values(CATS)) assert.ok(c.label && c.about && c.pts.length === 3 && c.pts.every(([t, d]) => t && d));
});

test('소개를 비우면 업종 기본 문구가 들어가고, 쓰면 고객 문구가 우선', () => {
  const row = { slug: 'k3x9a', name: '온담', cat: 'food', tagline: 't', about: '', phone: '010-1234-5678', addr: '', img1: null, img2: null };
  const h = renderPage(row, 'https://m.bizhelp.kr');
  assert.ok(h.includes('온담입니다. ' + CATS.food.about) && h.includes('이용 안내') && h.includes('메뉴·가격'));
  const h2 = renderPage({ ...row, about: '직접 쓴 소개' }, 'https://m.bizhelp.kr');
  assert.ok(h2.includes('직접 쓴 소개') && !h2.includes(CATS.food.about));
});

test('주소: 한글은 소리 나는 대로 로마자', () => {
  const cases = { '온담 한식당': 'ondam-hansikdang', '한국어': 'hangugeo', '신라': 'silla', '종로': 'jongno', '국물': 'gungmul', '설날': 'seollal', '독립': 'dongnip', '수리남': 'surinam', '천안 맛집': 'cheonan-matjip', '꽃집': 'kkotjip', '좋아': 'joa', 'Y 인테리어!': 'y-interieo' };
  for (const [k, v] of Object.entries(cases)) assert.equal(toSlug(k), v, k);
  assert.ok(SLUG_RE.test('ondam') && !SLUG_RE.test('abc') && !SLUG_RE.test('-abcd') && !SLUG_RE.test('a'.repeat(31)));
});

test('주소: 비어 있으면 업체명+무작위, 직접 적으면 소리대로 바꿔 검사', () => {
  assert.match(makeSlug('온담 한식당'), /^ondam-hansikdang-[a-z2-9]{5}$/);
  assert.match(makeSlug('!!'), /^[a-z2-9]{5}$/);
  assert.notEqual(makeSlug('온담'), makeSlug('온담'));
  assert.equal(parseFree({ ...ok, slug: '온담 집' }).data.slug, 'ondam-jip');
  assert.equal(parseFree(ok).data.slug, '');
  const bad = parseFree({ ...ok, slug: '꽃' }); // kkot = 4자는 통과, 3자 이하는 거부
  assert.equal(bad.data.slug, 'kkot');
  assert.equal(parseFree({ ...ok, slug: '!!!' }).field, 'slug');
});

test('검색 설정: 무료는 색인·canonical·OG·LocalBusiness, demo는 noindex', () => {
  const row = { slug: 'ondam', name: '온담', cat: 'etc', tagline: '천안 집밥', about: '집밥 </script><script>x', phone: '010-1234-5678', addr: '충남 천안시 서북구 두정로 1', img1: 'x', created_at: '2026-12-02 01:00:00' };
  const h = renderPage(row, 'https://m.bizhelp.kr');
  assert.ok(h.includes('index,follow') && !h.includes('noindex'));
  assert.ok(h.includes('<link rel="canonical" href="https://m.bizhelp.kr/p/ondam">'));
  assert.ok(h.includes('<title>온담 - 천안 집밥</title>') && h.includes('og:image" content="https://m.bizhelp.kr/p/ondam/img/1'));
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(ld['@graph'][0]['@type'], 'LocalBusiness');
  assert.equal(ld['@graph'][0].address.addressLocality, '천안시 서북구');
  assert.ok(!/<\/script><script>x/.test(h)); // 소개 글이 JSON-LD를 깨지 않는다
  assert.ok(renderPage({ ...row, plan: 'demo' }, 'https://m.bizhelp.kr').includes('content="noindex"'));
  assert.equal(regionOf('서울 강남구 역삼동'), '강남구');
});

test('검색 설정: 유료형은 업종 타입·지역 키워드·sameAs·WebPage, 광고 링크 없음', () => {
  const row = { slug: 'ondam', name: '온담', cat: 'food', plan: 'pro', tagline: '집밥 맛집', about: '', phone: '010-1234-5678', addr: '충남 천안시 서북구 두정로 1', img1: 'x', links: JSON.stringify(['https://instagram.com/ondam']), created_at: '2026-12-02 01:00:00' };
  const h = renderPage(row, 'https://m.bizhelp.kr');
  const g = JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  assert.equal(g[0]['@type'], 'Restaurant');
  assert.deepEqual(g[0].sameAs, ['https://instagram.com/ondam']);
  assert.equal(g[1]['@type'], 'WebPage');
  assert.ok(h.includes('천안시 서북구 음식점·카페') && h.includes('name="keywords"') && h.includes('rel="preload"'));
  assert.ok(!h.includes('#upgrade') && !h.includes('무료형'));
});

test('입력 검사: 필수·형식·동의', () => {
  assert.equal(parseFree(ok).data.email, 'a@b.com');
  assert.match(parseFree({ ...ok, name: ' ' }).error, /업체명/);
  assert.match(parseFree({ ...ok, tagline: '' }).error, /한 줄/);
  assert.match(parseFree({ ...ok, phone: '123' }).error, /연락처/);
  assert.match(parseFree({ ...ok, email: 'x' }).error, /이메일/);
  assert.match(parseFree({ ...ok, agree: false }).error, /동의/);
});

test('이미지: JPEG base64만, 크기 제한, 최대 3장', () => {
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  assert.equal(parseFree({ ...ok, images: [jpg, jpg, jpg] }).data.imgs.filter(Boolean).length, 3);
  assert.ok(parseFree({ ...ok, images: ['data:image/svg+xml;base64,PHN2Zz4='] }).error);
  assert.ok(parseFree({ ...ok, images: ['data:image/jpeg;base64,AAAA'] }).error); // JPEG 시작 바이트가 아님
  assert.ok(parseFree({ ...ok, images: ['data:image/jpeg;base64,/9j/' + 'A'.repeat(420_000)] }).error);
});

test('공개 시각', () => {
  assert.equal(isLive({ publish_at: '2026-11-10 10:00:00' }, Date.parse('2026-11-10T10:00:00Z')), true);
  assert.equal(isLive({ publish_at: '2026-11-10 10:00:01' }, Date.parse('2026-11-10T10:00:00Z')), false);
  assert.equal(delayMin({}), 10);
  assert.equal(delayMin({ FREE_DELAY_MIN: '0' }), 0);
  assert.equal(delayMin({ FREE_DELAY_MIN: 'x' }), 10);
});

test('페이지: 사용자 입력은 이스케이프, 사진·주소 없으면 해당 블록 생략', () => {
  const row = { slug: 'k3x9a', name: '<b>x</b>', tagline: '"t"', about: '<script>alert(1)</script>', phone: '010-1234-5678', addr: '', img1: null, img2: null };
  const h = renderPage(row, 'https://m.bizhelp.kr');
  assert.ok(!h.includes('<script>alert') && !h.includes('<b>x</b>'));
  assert.ok(h.includes('tel:01012345678') && !h.includes('지도 보기') && !h.includes('/img/'));
  const h2 = renderPage({ ...row, addr: '천안시', img1: 'x', img2: 'y' }, 'https://m.bizhelp.kr');
  assert.ok(h2.includes('/p/k3x9a/img/1') && h2.includes('/p/k3x9a/img/2') && h2.includes('지도 보기'));
});

test('메일: 제목·본문에 주소, 금지어(응원) 없음', () => {
  const m = freeMail({ name: '온담', email: 'a@b.com' }, 'https://m.bizhelp.kr/p/k3x9a');
  assert.match(m.subject, /온담/);
  for (const s of [m.text, m.html]) { assert.ok(s.includes('https://m.bizhelp.kr/p/k3x9a')); assert.ok(!s.includes('응원')); }
});

test('링크: 주소만 붙여도 정리되고, 위험한 주소는 거부, 중복은 하나로, 최대 4개', () => {
  const r = parseFree({ ...ok, links: ['instagram.com/ondam', 'https://instagram.com/ondam', ' ', 'blog.naver.com/abc'] });
  assert.deepEqual(r.data.links, ['https://instagram.com/ondam', 'https://blog.naver.com/abc']);
  assert.match(parseFree({ ...ok, links: ['javascript:alert(1)'] }).error, /링크/);
  assert.match(parseFree({ ...ok, links: ['ftp://a.b.com'] }).error, /링크/);
  assert.equal(parseFree({ ...ok, links: ['a.com', 'b.com', 'c.com', 'd.com', 'e.com'] }).data.links.length, 4);
  assert.deepEqual(parseFree(ok).data.links, []);
});

test('페이지: 링크 이름·문자 버튼(휴대폰만)', () => {
  const row = { slug: 'k3x9a', name: '온담', cat: 'food', tagline: 't', about: 'a', phone: '010-1234-5678', addr: '', links: JSON.stringify(['https://instagram.com/ondam', 'https://ondam.co.kr/', 'javascript:alert(1)']), img1: null, img2: null };
  const h = renderPage(row, 'https://m.bizhelp.kr');
  assert.ok(h.includes('인스타그램') && h.includes('홈페이지') && h.includes('sms:01012345678') && !h.includes('javascript:alert'));
  assert.ok(!renderPage({ ...row, phone: '02-123-4567' }, 'https://m.bizhelp.kr').includes('sms:'));
  assert.ok(renderPage({ ...row, links: 'not json' }, 'https://m.bizhelp.kr').includes('온담')); // 깨진 값에도 페이지는 열린다
});

test('간편가입: 이름·휴대폰·이메일·필수 동의, 광고성 수신은 따로', async () => {
  const { parseSignup } = await import('../free.js');
  const base = { name: '홍길동', phone: '010-1234-5678', email: 'A@B.com', terms: true };
  assert.deepEqual(parseSignup(base).data, { name: '홍길동', phone: '010-1234-5678', email: 'a@b.com', marketing: 0 });
  assert.equal(parseSignup({ ...base, marketing: true }).data.marketing, 1);
  assert.match(parseSignup({ ...base, terms: false }).error, /필수/);
  assert.match(parseSignup({ ...base, phone: '041-555-1234' }).error, /휴대폰/);
  assert.match(parseSignup({ ...base, name: ' ' }).error, /이름/);
});

test('무료 페이지 아래에 유료형 전환 링크', () => {
  const h = renderPage({ slug: 'k3x9a', name: '온담', cat: 'food', tagline: 't', about: '', phone: '010-1234-5678', addr: '' }, 'https://m.bizhelp.kr');
  assert.ok(h.includes('/free?up=k3x9a#upgrade'));
});

test('간편로그인: 키를 넣은 제공자만 버튼이 나오고, 없으면 이메일 폼 그대로', async () => {
  const { socialProviders } = await import('../auth.js');
  const { formPage } = await import('../free-ui.js');
  assert.deepEqual(socialProviders({ KAKAO_CLIENT_ID: 'k' }), []); // 서명 키 없으면 전부 끔
  assert.deepEqual(socialProviders({ AUTH_SECRET: 's', KAKAO_CLIENT_ID: 'k', NAVER_CLIENT_ID: 'n', GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 'x' }), ['kakao', 'google']);
  const on = await formPage(0, ['kakao', 'naver', 'google', 'apple']).text();
  for (const p of ['kakao', 'naver', 'google', 'apple']) assert.ok(on.includes(`href="/auth/${p}/start"`), p);
  assert.ok(on.includes('<details class="em"') && on.includes('id="su-soc"'));
  const off = await formPage(0).text();
  assert.ok(!off.includes('/auth/') && !off.includes('<details class="em"') && off.includes('id="sname"'));
});

test('간편로그인: 임시 쿠키는 서명·만료를 확인하고, 프로필은 정리해서 쓴다', async () => {
  const { seal, unseal, normProfile, normPhone, parseSocialSignup, authUrl, cookieOf } = await import('../auth.js');
  const env = { AUTH_SECRET: 'test-secret' };
  const v = await seal(env, { p: 'kakao', sub: '1', name: '홍길동', exp: Date.now() + 1000 });
  assert.equal((await unseal(env, v)).name, '홍길동');
  assert.equal(await unseal(env, v.slice(0, -2) + 'xx'), null); // 서명 다름
  assert.equal(await unseal({ AUTH_SECRET: 'other' }, v), null);
  assert.equal(await unseal(env, v, Date.now() + 5000), null); // 만료
  assert.equal(await unseal(env, ''), null);
  assert.equal(normPhone('+82 10-1234-5678'), '010-1234-5678');
  assert.equal(normPhone('041-555-1234'), '');
  assert.deepEqual(normProfile({ sub: 123, email: ' A@B.com ', verified: true, name: ' 길동 ', phone: '01012345678' }), { sub: '123', email: 'a@b.com', verified: true, name: '길동', phone: '010-1234-5678' });
  assert.deepEqual(normProfile({ sub: 'x', email: 'bad', verified: true }), { sub: 'x', email: '', verified: false, name: '', phone: '' });
  // 동의 화면: 제공자가 준 이메일이 우선, 없으면 직접 적은 이메일. 필수 동의 없으면 거절
  const pend = { p: 'kakao', sub: '1', email: 'a@b.com', v: true, name: '길동' };
  assert.deepEqual(parseSocialSignup({ terms: true, email: 'evil@x.com' }, pend).data, { name: '길동', phone: '', email: 'a@b.com', marketing: 0, trusted: true });
  assert.equal(parseSocialSignup({ terms: true, name: '온담', email: 'C@D.com', marketing: true }, { p: 'apple', sub: '2' }).data.email, 'c@d.com');
  assert.equal(parseSocialSignup({ terms: true, name: '온담', email: 'c@d.com' }, { p: 'apple', sub: '2' }).data.trusted, false);
  assert.equal(parseSocialSignup({ terms: true, email: 'New@x.com' }, { p: 'naver', sub: '3', email: 'old@x.com', v: false, name: '김' }).data.email, 'new@x.com'); // 확인 안 된 이메일은 고칠 수 있다
  assert.equal(parseSocialSignup({ terms: true }, { p: 'naver', sub: '3', email: 'old@x.com', v: false, name: '김' }).data.email, 'old@x.com');
  assert.match(parseSocialSignup({ terms: false }, pend).error, /필수/);
  assert.match(parseSocialSignup({ terms: true }, { p: 'apple', sub: '2', name: '김' }).error, /이메일/);
  const u = new URL(authUrl('google', { GOOGLE_CLIENT_ID: 'cid' }, 'https://m.bizhelp.kr/auth/google/callback', 'st'));
  assert.equal(u.searchParams.get('redirect_uri'), 'https://m.bizhelp.kr/auth/google/callback');
  assert.equal(u.searchParams.get('state'), 'st');
  assert.equal(new URL(authUrl('apple', { APPLE_CLIENT_ID: 'kr.bizhelp.m' }, 'https://m.bizhelp.kr/auth/apple/callback', 'st')).searchParams.get('response_mode'), 'form_post');
  assert.equal(cookieOf(new Request('https://x/', { headers: { cookie: 'a=1; op=abc.def==; fm=zz' } }), 'op'), 'abc.def==');
});

test('간편로그인: 시작은 제공자로 보내며 state 쿠키를 심고, state가 다르면 돌려보낸다', async () => {
  const { authRoutes } = await import('../auth.js');
  const env = { AUTH_SECRET: 's', KAKAO_CLIENT_ID: 'rest-key', LEADS: {} };
  const at = (path, init) => authRoutes(new Request(`https://m.bizhelp.kr${path}`, init), env, new URL(`https://m.bizhelp.kr${path}`));
  const start = await at('/auth/kakao/start');
  assert.equal(start.status, 302);
  const loc = new URL(start.headers.get('location'));
  assert.equal(loc.origin + loc.pathname, 'https://kauth.kakao.com/oauth/authorize');
  assert.equal(loc.searchParams.get('client_id'), 'rest-key');
  assert.match(start.headers.get('set-cookie'), new RegExp(`^oa=kakao\\.${loc.searchParams.get('state')}; Path=/auth; .*HttpOnly; Secure; SameSite=Lax`));
  assert.ok((await at('/auth/kakao/callback?code=c&state=nope', { headers: { cookie: 'oa=kakao.other' } })).headers.get('location').endsWith('/free?login=retry#su'));
  assert.ok((await at('/auth/kakao/callback?error=access_denied')).headers.get('location').endsWith('/free?login=cancel#su'));
  assert.ok((await at('/auth/naver/start')).headers.get('location').endsWith('/free?login=off#su')); // 키 없는 제공자
  assert.equal(await at('/auth/kakao/other'), null);
});

test('간편로그인: 애플 client_secret은 ES256 JWT', async () => {
  const { appleSecret } = await import('../auth.js');
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----`;
  const jwt = await appleSecret({ APPLE_CLIENT_ID: 'kr.bizhelp.m', APPLE_TEAM_ID: 'TEAM', APPLE_KEY_ID: 'KID', APPLE_PRIVATE_KEY: pem }, 1000);
  const [h, b, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'KID' });
  assert.deepEqual(JSON.parse(Buffer.from(b, 'base64url')), { iss: 'TEAM', iat: 1000, exp: 1300, aud: 'https://appleid.apple.com', sub: 'kr.bizhelp.m' });
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${b}`)));
});

test('샘플 예시(/free 휴대폰): 검색 제외로 그려지고, 고객은 그 주소를 못 쓴다', async () => {
  const { DEMOS } = await import('../free.js');
  for (const [slug, d] of Object.entries(DEMOS)) {
    const h = renderPage(d.row, 'https://m.bizhelp.kr');
    assert.match(h, /name="robots" content="noindex"/);
    assert.ok(h.includes(`/p/${slug}/img/1`) && h.includes('이용 안내') && h.includes('인스타그램'));
    assert.ok(d.imgs[1] && d.imgs[2]);
    assert.equal(parseFree({ ...ok, slug }).field, 'slug');
  }
});
