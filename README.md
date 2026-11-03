# m.bizhelp.kr — 비즈헬프 홈페이지 제작

템플릿 25종에서 고르는 홈페이지 제작 서비스 사이트. 운영 애드블스.

- `public/` 정적 사이트, `worker.js` 상담 신청 API(`/api/lead` → D1 `bizhelp-leads`, 접수 내역은 db.bizhelp.kr)
- `templates.json` 템플릿 목록(이름·업종·설명). 템플릿 페이지는 `public/templates/<slug>/index.html` 한 파일씩
- 템플릿을 고치거나 더하면:
  1. ego-browser로 화면 찍기: `C:/Users/sgk76/ego/m-bizhelp-shots-20261103/round-01.mjs` (로컬 `npx serve -l 4730 public` 필요)
  2. `node scripts/shots.mjs <png 폴더>` → `public/img/shots/`
  3. `node scripts/build.mjs` → 홈 히어로·목록·폼 선택지·OG 태그·sitemap
  4. `node scripts/og-home.mjs` → 홈 공유 이미지
- 배포: `npx wrangler deploy` (수동)
