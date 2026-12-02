# 아키텍처 결정과 구현 단계

기존 Google Apps Script 기반 툴을 원본 코드 없이 인수인계 문서(심평원 고지의무·가입 가능 상품·보안 감사·GIS 체험 스펙 등)만 보고
처음부터 다시 만든다. 기준일 2026-12-02.

## 확정 결정

| 항목             | 결정                                                                        | 이유                                                                   |
| ---------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 고객 데이터      | **BYOD** — 설계사 본인 Google Drive `보험관리툴/` 폴더                      | 판매자는 고객 데이터를 갖지 않는다(소속사 내부통제·개인정보 책임 경계) |
| Drive 접근       | 브라우저가 Drive API 를 `drive.file` 범위로 직접 호출. Apps Script 없음     | 최소 권한, 판매자 서버를 거치지 않음                                   |
| 고객 링크·제안서 | 브라우저가 고객용 데이터만 E2E 암호화해 GCS 에 업로드, 키는 URL `#` 뒤에만  | 서버는 내용을 못 읽고 만료·회수·열람 횟수만 관리                       |
| 판매자 DB        | Cloud SQL PostgreSQL(서울) — 계정·세션·체험·구독·공유 링크 메타·상품 자료팩 | 고객 PII·건강정보는 넣지 않는다                                        |
| 구독 결제        | 계좌이체 + 판매자 수동 입금 확인                                            | 기존 운영 방식 유지                                                    |
| 클라우드         | GCP 서울(Cloud Run·Cloud SQL·GCS·Secret Manager) + Cloudflare(DNS·WAF)      | 구글 로그인·Drive 와 한 콘솔, 국내 리전                                |
| FE               | Next.js 16 + TanStack Query, BFF 로 httpOnly 세션 쿠키                      | localStorage 토큰 저장 제거                                            |
| BE               | NestJS 12(ESM) + Drizzle                                                    | 모듈·Guard 로 계정 범위 강제                                           |

**원칙:** 심평원 PDF 파싱·고지 판정·상품 매칭은 브라우저에서만 돈다. 진료기록 원본은 어떤 서버에도 가지 않는다.

## 구현 단계

1. **기반** — 모노레포, `apps/server` 골격·`/health`, 로컬 Postgres, 품질 게이트 ✅
2. **인증·구독** — 구글 로그인(PKCE), DB 세션 쿠키, 3일 체험, 계좌이체 입금 확인·되돌리기·정지, 판매자 앱 `apps/admin` ✅
3. **BYOD 저장소** — Drive 직접 연결(`drive.file`), 장부 스키마, 레코드 단위 병합·유실 방지 검사·하루 1회 백업 ✅ (로컬 캐시는 두지 않음)
4. **핵심 업무 화면** — 고객·계약, 보장분석, 리모델링 비교, 오늘 연락할 고객, 보맵 가져오기
5. **도메인 엔진** (`packages/domain`) — 고지의무 엔진, 심평원 PDF 파서, 가입 가능 상품 매칭, 상담 순서
6. **공유 링크** — E2E 암호화 스냅샷, 고객 화면, 제안서 PDF, 열람 기록
7. **지식 DB·부가 기능** — KCD·담보 사전·수술 매칭·청구 서류, 상품 자료팩 배포, Gemini 제안서 분석
8. **배포** — Cloud Run(web·admin·server), Cloud SQL, GCS, Secret Manager, Cloudflare, CI

## 2단계 메모 — 인증·구독

- **서버는 Drive 권한을 받지 않는다.** 로그인은 `openid email profile` 만. Drive(`drive.file`)는 3단계에서 브라우저가 따로 받는다.
- 흐름: 앱 `/api/auth/google/start?app=web|admin` → 구글 → 앱 `/api/auth/google/callback` → BFF → 서버가 세션 쿠키(`sid`, httpOnly) 발급.
  돌아갈 주소는 요청 값이 아니라 `WEB_ORIGIN`/`ADMIN_ORIGIN` 중 하나로만 정한다.
- 세션은 DB 에 SHA-256 해시만 저장. 정지하면 그 설계사의 세션을 지워 즉시 반영.
- 이용 기한 = 되돌리지 않은 입금을 확인 순서대로 이어 붙인 값(체험 중 입금은 체험 종료일 뒤부터). 저장하지 않고 매번 계산 — `apps/server/src/accounts/access.ts`.
- 판매자 = `ADMIN_EMAILS` 의 구글 계정. 매 요청마다 다시 확인.
- 만료·정지는 읽기 전용 표시만 있다. 서버의 쓰기 API 거절은 쓰기 API 가 생기는 단계(공유 링크 발급 등)에서 `access.canWrite` 로 막는다.

## 3단계 메모 — BYOD 저장소 (`apps/web/src/features/book`)

- 브라우저가 GIS 토큰 클라이언트로 `drive.file` 토큰을 받아 Drive REST 를 직접 부른다(`googleToken.ts`·`driveFiles.ts`). 토큰은 메모리에만, 서버로 가지 않는다.
- 파일: 내 드라이브 `보험관리툴/data.json`(장부 전체, `book.ts` 의 `insurance-book/1`) + `보험관리툴/백업/data-YYYY-MM-DD.json`(덮어쓰기 전 하루 1회, 30개 보관).
- 저장(`sync.ts`): 저장 직전 Drive 버전이 내가 읽은 버전과 다르면 다시 읽어 **레코드 단위 병합**(`merge.ts` — 늦게 고친 쪽, 지운 기록 우선) 후 저장.
  저장 전 `assertNoLoss` — Drive 에 있던 레코드가 남아 있거나 지운 기록이 있어야 한다. 아니면 쓰지 않는다. 깨진 파일은 열지 않는다(빈 장부로 덮어쓰기 방지).
- 알려진 한계: 버전 확인과 쓰기 사이 수백 ms 경합(Drive 는 조건부 쓰기 없음) — `sync.ts` 의 `ponytail:` 주석. 토큰은 1시간이라 만료되면 "다시 연결"(팝업이 사용자 클릭을 요구).
- 장부는 메모리에만 둔다(이전 보안 감사 ⑤ — localStorage 평문 PII). 저장 전 탭을 닫으면 브라우저가 묻는다.
- 만료·정지면 편집이 막힌다(`setWritable`).
