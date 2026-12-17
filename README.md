# Formpass (`jwc-form`)

> 다루는 것: Formpass가 무엇인지, 로컬 준비·실행·검사·배포 명령, 더 읽을 문서.
> 언제 읽나: 처음 받아서 띄울 때. 작업 규칙은 [AGENTS.md](AGENTS.md)에서 시작합니다.
> 함께 볼 문서: [문서 지도](docs/README.md), [구조 한눈에](docs/architecture.md), [개발·배포·운영 안내](docs/guides/deploy.md).

## 요약

- 폼을 **데이터(JSON 정의)** 로 구성하는 신청 폼 서비스입니다. 공개 화면 서비스 이름은 **Formpass**, 저장소·패키지는 `jwc-form`/`@jwc/*`, 관리자 인증 표기는 `JWC`입니다.
- 런타임은 **Void(Cloudflare Workers) + TanStack Start** (`apps/web`)입니다.
- 폼 구성(초안·발행 버전)·응답 키·관리자 인증·감사 기록은 **D1**(`@jwc/db`), 답변과 납입 여부 원본은 **`SubmissionStore`**(기본 Google Sheets, 폼마다 탭 1개)입니다.
- 신청·수정 알림은 Cloudflare Queues를 거쳐 **Solapi SMS**로 비동기 발송하고, 관측은 구조화 로그(`requestId`) + 선택적 PostHog로 처리합니다.
- 자동 검증(`pnpm verify`, `pnpm test:e2e`, `pnpm test:performance`)은 실제 `.env` 없이 공개 더미 설정만으로 동작합니다.

```mermaid
flowchart LR
  dev["pnpm dev (apps/web · :5173)"] --> d1[("D1 (@jwc/db)")]
  dev --> sheets[("SubmissionStore (Google Sheets · Memory)")]
  dev --> sms["Cloudflare Queues → Solapi SMS"]
  dev --> obs["PostHog · Turnstile (선택)"]
```

## 준비

| 필요한 것                     | 어디에                                                                |
| ----------------------------- | --------------------------------------------------------------------- |
| Node 24(`.nvmrc`), pnpm 10    | 모든 컴퓨터(`package.json`의 `packageManager` 기준)                   |
| `config/env/development/.env` | `.env.example`을 같은 폴더의 `.env`로 복사해 개발용 값 채움(Git 제외) |
| Chromium (E2E·성능 검사 시)   | `pnpm -C apps/web test:e2e:install`                                   |

```bash
pnpm install --frozen-lockfile
pnpm -C apps/web codegen
pnpm -C apps/web with-env void db migrate
```

환경별 설정 파일 목록은 [config/env/README.md](config/env/README.md), 키 준비·이전 절차는 [비밀값 관리 안내](docs/guides/secrets.md)를 참고합니다.

## 실행

| 명령                                       | 무엇                                                        |
| ------------------------------------------ | ----------------------------------------------------------- |
| `pnpm dev`                                 | 개발 서버(`http://localhost:5173`, `development/.env` 주입) |
| `pnpm -C apps/web build`                   | Cloudflare Workers 운영 번들 빌드                           |
| `pnpm -C apps/web db:seed-admin`           | 로컬 개발 D1에 SMS 인증 완료 관리자 1명 시드(로컬 전용)     |
| `pnpm -C apps/web with-env void db studio` | 로컬 개발 D1 Drizzle Studio 열기                            |
| `pnpm env:sync`                            | `config/env/production/.env` → Worker Secrets 동기화        |
| `pnpm deploy:production`                   | `env:sync` 성공 후 Cloudflare Workers 배포(`void deploy`)   |

## 검사

| 명령                               | 무엇                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------- |
| `pnpm check` / `pnpm fix`          | 포맷 + 린트 + 타입 검사(Vite+ `vp check`), `fix`는 safe 자동 수정       |
| `pnpm typecheck`                   | Vite+ 번들 tsrs 타입 검사 단독 (`vp check --no-fmt --no-lint`)          |
| `pnpm check:deps`                  | 의존성 버전·catalog 일관성 검사(syncpack)                               |
| `pnpm check:unused`                | 미사용 파일·export·의존성 검사(knip)                                    |
| `pnpm test`                        | 전체 단위·계약 테스트(`vp test run`)                                    |
| `pnpm verify`                      | `check` + `check:deps` + `check:unused` + `test` (CI 기준)              |
| `pnpm test:e2e`                    | 공개 신청·관리자 인증 E2E(Playwright, 공개 더미 `test/defaults.env`)    |
| `pnpm test:performance`            | 전 페이지 프로덕션 모바일 Core Web Vitals 예산 검사(로컬 단독 실행)     |
| `node scripts/security/cli.ts all` | 로컬 보안 검사([로컬 보안 검사 안내](docs/guides/security-scanning.md)) |

## 문서

| 문서                                                    | 무엇                                              |
| ------------------------------------------------------- | ------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                                  | 저장소 입구와 작업 원칙                           |
| [문서 지도](docs/README.md)                             | 고칠 자리 → 규칙 문서, 안내서 전체, 문서 쓰는 틀  |
| [구조 한눈에](docs/architecture.md)                     | 배치, 데이터 흐름, 패키지 지도, 의존 방향, 불변식 |
| [개발·배포·운영 안내](docs/guides/deploy.md)            | 로컬 개발, DB 변경, 최초·반복 배포, 장애 대응     |
| [비밀값 관리 안내](docs/guides/secrets.md)              | 환경별 설정, 비밀값 보관·이전·복구                |
| [페이지 성능 검증 안내](docs/guides/performance.md)     | 모바일 실험실 p75 측정과 글꼴 교체 회귀 검사      |
| [로컬 보안 검사 안내](docs/guides/security-scanning.md) | audit·OSV·Semgrep·GuardDog·Socket 실행 절차       |
| [편집기 설정 안내](docs/guides/editor-setup.md)         | VS Code · Zed의 TypeScript 7·Oxc·Tailwind 설정    |
| [DESIGN.md](DESIGN.md)                                  | Montage v4.4.0 디자인 시스템 규격                 |
| [GLOSSARY.md](GLOSSARY.md)                              | 도메인·아키텍처 낱말 뜻                           |
| [SECURITY.md](SECURITY.md)                              | 보안 취약점 신고 정책                             |
