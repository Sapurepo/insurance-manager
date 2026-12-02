# insurance-manager

보험 설계사용 고객 관리 서비스입니다. Next.js 16 + NestJS 12 Turborepo 모노레포이며,
고객 데이터는 설계사 본인 Google Drive 에만 저장합니다(BYOD).
설계 결정과 단계별 계획은 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)를 봅니다.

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

서버는 로컬 Postgres 가 필요합니다.

```bash
pnpm db:up                                  # docker compose 로 Postgres 17
cp apps/server/.env.example apps/server/.env
pnpm dev:server
```

`.env.local`에 `NEXT_PUBLIC_API_MOCKING=enabled`가 설정되어 있어 백엔드 없이
MSW mock 서버(`apps/web/src/mocks`)로 단독 구동됩니다.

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
- `packages/api`: 프론트용 HTTP 클라이언트 코어
- `packages/ui`: 공유 UI primitive와 디자인 토큰
- `packages/types`: 공유 도메인/API 타입

feature module 작성 규칙은 `apps/web/src/features/README.md`를 따릅니다.
