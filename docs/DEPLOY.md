# m.bizhelp.kr 배포 절차

운영 사이트를 바꾸는 모든 변경은 **GitHub PR → `master` 머지 → 자동 배포** 경로로만 한다.
`master`에 머지되면 GitHub Actions(`.github/workflows/deploy.yml`)가 테스트 → 빌드 확인 →
`wrangler deploy` → 스모크 테스트까지 자동으로 실행한다. 수동 실행은 Actions 탭의
"Deploy m.bizhelp.kr (production)" → Run workflow(`workflow_dispatch`)로 한다.

- 저장소: `playskang-svg/m.bizhelp`, 기본 브랜치 `master`
- Worker: `m-bizhelp`, 진입점 `worker.js`, 정적 자산 `public/`, 설정 `wrangler.jsonc`
- Cloudflare 계정: playskang@gmail.com 계정 (다른 계정에 배포하지 않는다)
- wrangler 버전은 `package.json`에 고정한다. 올릴 때는 PR로 올리고 미리보기에서 먼저 확인한다.

## 1. 자동 배포가 하는 일

1. checkout, Node 22, `npm ci`
2. Secret 등록 여부 확인 (이름만 확인, 값은 로그에 남지 않는다)
3. `npm test` (`scripts/free.test.mjs`, `scripts/popbill.test.mjs`) — 실패하면 배포 중단
4. `node scripts/build.mjs` 후 생성물이 소스와 어긋나면 실패
   (sitemap `lastmod` 날짜만 바뀌는 경우는 제외한다. 그 외 생성물 변경은 로컬에서
   `node scripts/build.mjs`를 실행해 결과를 커밋한 뒤 다시 머지한다.)
5. `npx wrangler deploy` — `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`는 GitHub Secret에서 주입
6. `node scripts/smoke-test.mjs` — 운영 URL 읽기 전용 점검. 실패하면 워크플로 실패로 표시
7. 배포 커밋 SHA와 Worker 버전 ID를 워크플로 요약에 남긴다

PR에서는 `.github/workflows/preview.yml`이 `wrangler versions upload`로 미리보기 버전을
올리고 URL을 PR 코멘트로 남긴다. 운영 트래픽은 바뀌지 않는다.
**주의: 미리보기는 운영 Worker의 바인딩·secret(D1 `LEADS`, Durable Object `FREE_MAILER`,
Rate Limit `LEAD_RATE_LIMITER`)을 공유한다. 미리보기에서 실제 상담·주문을 접수하지 않는다.**

## 2. 바인딩·secret 보호 규칙

- `wrangler.jsonc`의 바인딩(D1 `LEADS`, DO `FREE_MAILER`, Rate Limit `LEAD_RATE_LIMITER`,
  자산 `ASSETS`), routes(m.bizhelp.kr, partner.bizhelp.kr, partners.bizhelp.kr), vars를
  임의로 지우거나 바꾸지 않는다. 설정에 없는 바인딩이 운영에 있으면 배포 전에 운영자에게 확인한다.
- secret 값은 코드·문서·커밋·로그에 적지 않는다. `.dev.vars`, `.secrets.local`은 커밋 금지(.gitignore 유지).
- `wrangler deploy`는 기존 secret을 유지한다. 첫 자동 배포 후에는 `/free`, 상담 폼,
  로그인 버튼 노출 등 secret 의존 기능을 반드시 확인한다.
- 운영 D1 스키마 변경이 필요한 코드는 자동 배포에 섞지 않는다. 마이그레이션은 별도 수동 단계로 분리한다.

## 3. Secret 등록 (운영자 직접)

에이전트는 토큰 값을 만들거나 보지 않는다. 아래는 운영자가 직접 한다.

1. Cloudflare 대시보드(playskang@gmail.com 계정) → My Profile → API Tokens → Create Token
   - "Edit Cloudflare Workers" 템플릿을 기본으로 하되, 가능하면 `m-bizhelp` Worker와
     `bizhelp.kr` 존으로 범위를 좁히고 불필요한 권한은 줄인다.
   - 필요한 권한: Workers Scripts 편집, Workers Routes 편집(라우트 유지용), Account Settings 읽기.
   - 만료일을 정하고 이 문서 하단 기록란에 적는다.
2. GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - `CLOUDFLARE_API_TOKEN` — 위에서 만든 토큰 값
   - `CLOUDFLARE_ACCOUNT_ID` — playskang@gmail.com Cloudflare 계정 ID
     (Cloudflare 대시보드에서 해당 계정을 선택하면 주소·계정 홈에 표시된다)
3. 등록 후 Actions 탭에서 "Deploy m.bizhelp.kr (production)"를 수동 실행해
   배포와 스모크 테스트가 통과하는지 확인한다.

토큰 만료 전 교체: 새 토큰 생성 → GitHub Secret 값 교체 → 수동 실행으로 확인 → 옛 토큰 삭제.
만료일을 넘기면 자동 배포가 Secret 확인 단계 또는 배포 단계에서 실패하고 운영 사이트는 그대로 유지된다.

- 토큰 만료일 기록: (등록 후 여기에 적는다)

## 4. 롤백

1. 가장 빠름: `npx wrangler rollback` (운영자 컴퓨터, playskang@gmail.com 계정 로그인 상태)
   또는 Cloudflare 대시보드 → Workers → m-bizhelp → Deployments에서 이전 버전 활성화.
2. Git 기준: 문제 커밋을 revert해 `master`에 머지하면 자동 배포로 복구된다.
   소스와 운영이 어긋나지 않게, 롤백 후에는 반드시 이 경로로 소스를 맞춘다.
3. 배포 실패 시 확인 순서: Actions 로그 → Cloudflare 배포 기록 → 스모크 테스트 결과.
   실패 원인을 모른 채 임의로 재시도하지 않는다.

## 5. 수동 배포가 다시 필요해질 때

운영자 컴퓨터에서 `npx wrangler deploy`로 직접 배포했다면, **같은 소스를 즉시
`master`에 반영**한다. 반영하지 않으면 다음 자동 배포 때 운영이 옛 소스로 되돌아간다.
(2026-12-14 동기화 이전에 실제로 이 불일치가 있었다: 운영 템플릿 84종 vs master 28종.)

## 6. 스모크 테스트

`node scripts/smoke-test.mjs` — 운영 홈(200, "템플릿 84종" 문구, 템플릿 슬러그 84개 이상),
`/free`, `/home.css`, `/home.js`, 템플릿 페이지 1개를 GET으로만 점검한다.
상담 API 접수는 만들지 않는다.
