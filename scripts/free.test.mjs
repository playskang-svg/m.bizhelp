// node --test scripts/free.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSlug, parseFree, isLive, renderPage, freeMail, delayMin, CATS } from '../free.js';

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

test('slug: 한글만이면 무작위 5자, 영문이 있으면 앞에 붙는다', () => {
  assert.match(makeSlug('온담 한식당'), /^[a-z2-9]{5}$/);
  assert.match(makeSlug('Y Interior!'), /^y-interior-[a-z2-9]{5}$/);
  assert.notEqual(makeSlug('온담'), makeSlug('온담'));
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
