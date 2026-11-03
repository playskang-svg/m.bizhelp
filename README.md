# m.bizhelp.kr — 비즈헬프 홈페이지 제작

템플릿 25종에서 고르는 홈페이지 제작 서비스 사이트. 운영 애드블스.

- `public/index.html` + `home.css` + `home.js` 홈(2026-11-03 리디자인: 히어로 영상, 스크롤 쇼케이스, 템플릿 25종, 가격·3년 계산기, 상담 신청). 템플릿을 더하면 카드·칩 숫자·폼 선택지·쇼케이스를 직접 고친다.
- `worker.js` 상담 신청 API(`/api/lead` → D1 `bizhelp-leads`, 접수 내역은 db.bizhelp.kr), `orders.js`·`popbill.js` 주문·결제(/order, /admin)
- `brief.js` 내장 제작 의뢰서(`/request/<token>`, 결제 확인된 주문만) → D1 `briefs` → `/admin/brief/<번호>`에서 작업지시서 복사. 흐름 점검: `npx wrangler dev --port 8788` + `.dev.vars`(ADMIN_PASSWORD) 뒤 `node C:/Users/sgk76/ego/m-bizhelp-final-20261103/flow-test.mjs http://127.0.0.1:8788 <비밀번호>`
- `templates.json` 템플릿 목록. 템플릿 페이지는 `public/templates/<slug>/index.html` 한 파일씩
- `public/img/brand/` 히어로 영상·사진(MonoGPT Seedance 2.5 / Nano Banana Pro). 원본은 `scripts/brand-media.mjs`로 줄인다.
- 템플릿을 고치거나 더하면:
  1. ego-browser로 화면 찍기: `C:/Users/sgk76/ego/m-bizhelp-shots-20261103/round-01.mjs` (로컬 `npx serve -l 4730 public` 필요)
  2. `node scripts/shots.mjs <png 폴더>` → `public/img/shots/`
  3. `node scripts/build.mjs` → 템플릿 OG 태그·sitemap
  4. `node scripts/og-home.mjs` → 홈 공유 이미지
- 배포: `npx wrangler deploy` (수동)
