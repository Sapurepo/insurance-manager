# insurance-manager

보험 설계사용 고객 관리 서비스입니다. Next.js 16 + NestJS 12 Turborepo 모노레포이며,
고객 데이터는 설계사 본인 Google Drive 에만 저장합니다(BYOD).
설계 결정과 단계별 계획은 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)를 봅니다.
기능 범위와 반드시 지킬 개발 가이드라인(G-번호)은 [`docs/GUIDELINES.md`](docs/GUIDELINES.md)에 있습니다.

## Requirements

- Node.js `22.22.2`
- pnpm `11.1.0`

```bash
nvm use
corepack enable
pnpm -v
```

`pnpm -v`는 `11.1.0`이어야 합니다. pnpm은 `package.json`의
`packageManager` 필드와 Corepack을 기준으로 맞춥니다.

## Development

```bash
pnpm install
pnpm dev
```

- `apps/web`: 메인 앱, `http://localhost:3000`
- `apps/server`: 판매자 API, `http://localhost:4000` (`GET /health`)
- `apps/admin`: 판매자 앱(구독자·입금 확인), `http://localhost:3001`

서버는 로컬 Postgres 가 필요합니다.

```bash
pnpm db:up                                  # docker compose 로 Postgres 17
cp apps/server/.env.example apps/server/.env  # GOOGLE_CLIENT_SECRET·ADMIN_EMAILS 채우기
cp apps/web/.env.example apps/web/.env.local  # NEXT_PUBLIC_GOOGLE_CLIENT_ID = 서버 GOOGLE_CLIENT_ID
pnpm --filter @insurance/server db:migrate
pnpm dev:server
pnpm dev:admin                              # 판매자 앱 http://localhost:3001
```

`apps/web/.env.local`이 없으면 드라이브 연결 버튼이 잠겨 장부를 저장할 수 없습니다.
구글 콘솔(OAuth 클라이언트)에는 승인된 리디렉션 URI `http://localhost:3000/api/auth/google/callback`·`http://localhost:3001/api/auth/google/callback`,
승인된 JavaScript 원본 `http://localhost:3000` 을 등록하고, 동의 화면이 테스트 모드면 쓸 계정을 테스트 사용자에 넣습니다.

Windows 에서는 저장소의 `.gitattributes` 가 줄바꿈을 LF 로 맞춥니다. 이 파일이 생기기 전에 받은 저장소라면
`git config core.autocrlf false` 후 파일을 다시 받아야 `pnpm format:check` 가 통과합니다.

`apps/web/.env.local`의 `NEXT_PUBLIC_API_MOCKING=enabled`로 백엔드 없이 MSW 가짜 응답(`apps/web/src/mocks`)으로 화면을 볼 수 있습니다(로그인 왕복 제외).

## Quality Gates

```bash
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build
```

한 번에 확인할 때는 `pnpm check`를 사용합니다.

Next.js 16부터 `next lint`가 제거되었으므로 lint는 ESLint CLI로 직접
실행합니다.

## Structure

- `apps/web`: 설계사 앱 (Next.js)
- `apps/server`: 판매자 API (NestJS, Drizzle, PostgreSQL) — 고객 데이터 없음
- `apps/admin`: 판매자 앱 (Next.js)
- `packages/api`: 프론트용 HTTP 클라이언트 코어
- `packages/ui`: 공유 UI primitive와 디자인 토큰
- `packages/types`: 공유 도메인/API 타입

feature module 작성 규칙은 `apps/web/src/features/README.md`를 따릅니다.
