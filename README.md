# m.bizhelp.kr — 비즈헬프 홈페이지 제작

템플릿 25종에서 고르는 홈페이지 제작 서비스 사이트. 운영 애드블스.

- `public/index.html` + `home.css` + `home.js` 홈(2026-11-03 리디자인: 히어로 영상, 스크롤 쇼케이스, 템플릿 25종, 가격·3년 계산기, 상담 신청). 템플릿을 더하면 카드·칩 숫자·폼 선택지·쇼케이스를 직접 고친다.
- `worker.js` 상담 신청 API(`/api/lead` → D1 `bizhelp-leads`, 접수 내역은 db.bizhelp.kr), `orders.js`·`popbill.js` 주문·결제(/order, /admin)
- `brief.js` 내장 제작 의뢰서(`/request/<token>`, 결제 확인된 주문만) → D1 `briefs` → `/admin/brief/<번호>`에서 작업지시서 복사. 흐름 점검: `npx wrangler dev --port 8788` + `.dev.vars`(ADMIN_PASSWORD) 뒤 `node C:/Users/sgk76/ego/m-bizhelp-final-20261103/flow-test.mjs http://127.0.0.1:8788 <비밀번호>`
- `free.js`(생성·메일·라우팅), `free-data.js`(업종 11종·대표색·링크 이름 규칙), `free-ui.js`(폼·생성 페이지 화면) 무료 원페이지(2026-11-10): 홈 "무료 페이지 생성" → `/free` 폼(업체명·업종·한 줄 소개·소개(비우면 업종 기본 문구)·연락처(입력하는 대로 하이픈)·이메일·주소·링크 최대 4개(주소만 붙이면 인스타그램·블로그·카카오 등 이름이 자동으로 붙음)·사진 1~2장(타일에서 고르거나 끌어다 놓기, 바꾸기·삭제), 브라우저에서 1280px JPEG로 줄임) → `POST /api/free` → D1 `free_pages` → `m.bizhelp.kr/p/<슬러그>`(영문 상호면 `영문-무작위5자`, 한글뿐이면 무작위 5자). 페이지는 `FREE_DELAY_MIN`분(기본 10) 뒤 열리고, 그 시각에 Durable Object `FreeMailer` 알람이 신청 이메일로 주소 메일을 보낸다(실패 시 5분 뒤 재시도, 최대 4번). 주소는 응답에 싣지 않고 메일로만 알린다. 접수는 `leads`에도 남는다. 한도: IP 1분 5회, 같은 이메일 하루 3개, 전체 하루 `FREE_DAILY_MAX`(80, Gmail 100통 한도 안쪽). 메일은 Apps Script `action: 'mail'`(붙이는 법 `apps-script-mail.gs`). 테이블 `sql/free.sql`, 내리기 명령도 그 파일 맨 위. 시험 `node --test scripts/free.test.mjs`
- 무료형·유료형 구분(2026-11-14): `/free` 맨 위에 무료형(1페이지·기본 SEO·광고 노출 가능·기간 보장 없음) / 유료형(월 10만원부터·여러 페이지·SEO 강화·광고 없음·계약 기간 보장) 비교표. 1단계 간편가입(이름·휴대폰·이메일, [필수] 이용·개인정보 동의, [선택] 광고성 정보 수신 따로) → `POST /api/free/signup` → D1 `free_members` + 쿠키 `fm`(180일) → 2단계 페이지 폼(이메일·연락처 미리 채움). 가입 안 하면 `/api/free`가 401. `GET /api/free/me`로 가입 여부 확인. 페이지는 `free_pages.member_id`로 회원과 묶인다. 유료 전환 창(`<dialog id="upg">`)은 비교표·완료 화면·무료 페이지 하단 링크(`/free?up=<슬러그>#upgrade`)에서 열리고 `/api/lead`에 "유료형 전환 신청 · 필요: …"로 남는다. 운영 D1에 `sql/free-members.sql`을 먼저 실행해야 배포 가능(안 하면 가입이 500).
- 간편로그인(2026-12-03): `/free` 1단계에 카카오·네이버·Google(·Apple) 버튼. `auth.js`가 `/auth/<제공자>/start` → 제공자 동의 → `/auth/<제공자>/callback`을 처리한다. 가입된 계정이면 쿠키(`fm`)를 주고 바로 2단계, 처음이면 서명한 임시 쿠키(`op`, 20분)에 프로필을 담아 동의 화면(이름·이메일 확인 + [필수]/[선택] 동의)만 받고 `POST /api/free/signup`(`social:true`)으로 가입시킨다. 휴대폰은 받지 않고 첫 페이지의 연락처로 채운다. 계정 연결은 D1 `free_identities`(`sql/free-social.sql`, 운영 D1에 먼저 실행). 이메일 가입은 '이메일로 가입하기'로 접어 두었고, 간편로그인으로 묶인 이메일은 이메일 가입으로 덮어쓸 수 없다. 비밀값 `AUTH_SECRET`(필수) + `KAKAO_CLIENT_ID`/`KAKAO_CLIENT_SECRET`, `NAVER_CLIENT_ID`/`NAVER_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `APPLE_CLIENT_ID`/`APPLE_TEAM_ID`/`APPLE_KEY_ID`/`APPLE_PRIVATE_KEY` 중 넣은 제공자만 버튼이 나온다. 콘솔: 카카오 앱 '비즈헬프'(ID 1677639, 비즈 앱, 닉네임·이메일 필수 동의), 네이버 앱 '비즈헬프'(stillsk 계정, 검수 전에는 등록한 아이디만 로그인), Google Cloud 프로젝트 `bizhelp-login`(playskang, 프로덕션 게시). Redirect URI는 `https://m.bizhelp.kr/auth/<제공자>/callback`(+ 로컬 `http://localhost:8788/...`). 로컬 확인: `.dev.vars`에 같은 키를 넣고 `wrangler dev --port 8788 --local-upstream localhost:8788 --upstream-protocol http --var DEV:1`
- 홈페이지 PRD 마법사(2026-12-08): `/free`는 이제 12단계 신청서 화면(`public/free-wizard/`: index.html·data.js(업종·추천 메뉴·추천 문구)·wizard.js·wizard.css). 업종 → 목적 → 기본 정보 → 메뉴(업종별 추천) → 메뉴별 내용(글 추천·사진 업로드/AI 예시 요청/무료 이미지/나중에) → 디자인(템플릿) → 문의 연결 → 사업자 정보(푸터) → 검색어 → 도메인(무료 `m.bizhelp.kr/h/<슬러그>` / 연결 작업비 5만원 / 구매 상담) → 신청자(이메일·연락처 필수, 개발자에게 전할 말·첨부) → PRD 미리보기·신청하기. 상단에 홈 버튼·간편가입(카카오·네이버·Google, auth.js 그대로), 가입하면 11단계 이메일·연락처·이름 자동 채움(직접 적은 값은 안 덮음). 서버는 `prd.js`(`/api/prd/*`, `/prd/<token>` 문서·인쇄, `/h/<슬러그>`), 테이블 `sql/prd.sql`(운영 D1에 먼저 실행). 무료형+무료 주소로 신청하면 free_pages에 소개 페이지 1장을 바로 만들고 `/h/<슬러그>`로 연다. 예전 1장 빠른 생성 폼은 `/free/quick`. 접수는 leads에도 남고, 고객·운영(playskang@gmail.com) 메일은 FORM_URL(Apps Script)로 보낸다. 로컬: `wrangler dev --port 8790 --var DEV:1 --compatibility-date 2026-09-28`(로컬 workerd가 2026-10-20을 모름).
- `templates.json` 템플릿 목록. 템플릿 페이지는 `public/templates/<slug>/index.html` 한 파일씩
- `public/img/brand/` 히어로 영상·사진(MonoGPT Seedance 2.5 / Nano Banana Pro). 원본은 `scripts/brand-media.mjs`로 줄인다.
- 템플릿을 고치거나 더하면:
  1. ego-browser로 화면 찍기: `C:/Users/sgk76/ego/m-bizhelp-shots-20261103/round-01.mjs` (로컬 `npx serve -l 4730 public` 필요)
  2. `node scripts/shots.mjs <png 폴더>` → `public/img/shots/`
  3. `node scripts/build.mjs` → 템플릿 OG 태그·sitemap
  4. `node scripts/og-home.mjs` → 홈 공유 이미지
- 배포: `npx wrangler deploy` (수동)

## 팝빌 연결 절차

- 2026-11-04 연동신청 접수 완료, 신청 아이디 `adbles`. 팝빌의 테스트 환경·API Key 발급 메일 대기. 재신청하지 않는다.
- 발급된 `POPBILL_LINK_ID`, `POPBILL_SECRET_KEY`, 팝빌회원 사업자번호(숫자 10자리) `POPBILL_CORP_NUM`, `POPBILL_USER_ID`를 설정한다. 테스트는 `POPBILL_TEST=true`로 분리한다.
- 로컬 검증값은 git 제외된 `.popbill.local`에만 보관하고 `node --env-file=.popbill.local scripts/check-popbill.mjs`를 실행한다. 인증과 계좌목록만 읽으며 비밀키·계좌잔액·거래내역은 출력하지 않는다.
- 은행의 빠른조회 서비스를 먼저 신청한 다음 팝빌 계좌관리에 등록한다. 하나은행 코드는 `0081`. `POPBILL_ACCOUNT`에는 하이픈 없는 계좌번호를 넣는다. 은행 비밀번호·생년월일은 팝빌 등록 화면에서 직접 입력하며 사이트 Worker에 보관하지 않는다.
- Sandbox 확인 뒤 팝빌에 별도 운영전환을 신청한다. 테스트 계좌·데이터는 운영으로 자동 이관되지 않으므로 운영 계좌를 별도 등록한다.
- 운영 인증·계좌·입금 조회를 검증한 후에만 `POPBILL_TEST=false`, `POPBILL_AUTO_CONFIRM=true`로 자동확인을 켠다. 테스트 환경과 설정 누락 상태에서는 실제 주문을 자동으로 결제완료 처리하지 않는다.
- 자동확인은 현재 고객 입금대기 화면 또는 관리자 화면 조회 시 최대 1분에 한 번 실행된다. 화면이 모두 닫힌 동안 독립적으로 실행되는 크론은 연결돼 있지 않다.
- 주문 이후의 입금시각·금액·전체 입금자명이 유일하게 맞아야 자동확인한다. 숫자만 같거나 중복·모호한 입금은 수동 확인한다.
- 합성 데이터 검증: `node --test scripts/popbill.test.mjs`. 실제 API/입금 확인 성공과 구분해 기록한다.
- 공식 절차: https://developers.popbill.com/guide/easyfinbank/getting-started/environment-set-up
