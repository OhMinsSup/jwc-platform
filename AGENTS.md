<!-- intent-skills:start -->

## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:

- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.

<!-- intent-skills:end -->

# Formpass (`jwc-form`)

> 다루는 것: 이 저장소에서 일을 시작할 때 꼭 알아야 할 것과, 다음에 읽을 문서.
> 언제 읽나: 모든 작업의 처음.
> 함께 볼 문서: [문서 지도](docs/README.md), [구조 한눈에](docs/architecture.md), [GLOSSARY.md](GLOSSARY.md).

## 요약

- 폼을 **데이터(JSON 정의)** 로 구성하는 신청 폼 서비스입니다. 공개 화면의 서비스 이름은 **Formpass**, 저장소·패키지는 `jwc-form`/`@jwc/*`, 관리자 인증 표기는 `JWC`입니다.
- 런타임은 **Void(Cloudflare Workers) + TanStack Start** (`apps/web`)이고, 폼 정의·버전·응답 키·인증·감사는 **D1**(`@jwc/db`), 답변·납입 원본은 **`SubmissionStore`**(기본 Google Sheets, `@jwc/submission-store`)입니다.
- 폼 검증·조건 분기·회비·시트 코덱·알림 변수는 순수 함수 패키지(`@jwc/form-core`, `@jwc/form-builder`)가 정의(JSON)에서 파생합니다.
- UI는 `@jwc/ui`(`@ui-sdk/react` 어댑터 + Montage v4.4.0 토큰)와 `@jwc/ui-patterns`로 구성하고, 성능 예산 검사는 `@jwc/performance`로 분리합니다.
- 포맷·린트·타입·테스트·태스크 실행은 **Vite+(`vp`)** 하나(`vite.config.ts`)로 통합하고, 배럴 파일과 재노출을 금지합니다(`jwc/no-reexport`).
- 말과 글은 **한국어**, 쉬운 낱말로 씁니다([말과 글](docs/rules/language.md)). 실제 `.env`·비밀값은 읽거나 출력하지 않습니다([보안과 비밀값](docs/rules/security.md)).

```mermaid
flowchart LR
  user["신청자 · 관리자 브라우저"] --> web["apps/web (Void · TanStack Start)"]
  web --> core["@jwc/form-core · @jwc/form-builder"]
  web --> db["@jwc/db (D1 스키마 · 쿼리)"]
  web --> store["@jwc/submission-store → @jwc/google (Sheets)"]
  web --> sms["Cloudflare Queues → Solapi SMS"]
  web --> obs["@jwc/observability · @jwc/analytics"]
```

## 작업 원칙

모든 작업에 늘 적용합니다.

| 원칙                      | 지키는 법                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 문제 정의 → 작은 변경     | 코딩 전에 배경·문제·목표·비목표·제약(Problem 1-Pager)을 정리하고 최소 두 가지 대안을 비교한 뒤 가장 단순한 해법을 고릅니다 |
| 전체 문맥 읽기            | 수정 전 관련 파일과 정의·참조·호출 지점·테스트·설정을 처음부터 끝까지 읽습니다(부분 읽기 금지)                             |
| 데이터 지향 설계          | 분기 대신 표(카탈로그·규칙 표), 판단은 순수 함수, 부수효과(D1·Sheets·SMS·큐)는 서버 경계층으로 격리합니다                  |
| 크기·복잡도·배럴 금지     | 파일 ≤ 300 LOC, 함수 ≤ 50 LOC, 매개변수 ≤ 5, 순환 복잡도 ≤ 10. 모든 심볼은 정의한 파일에서 직접 import합니다               |
| 결정적 테스트와 회귀 방지 | 새 코드는 새 테스트, 버그 수정은 먼저 실패하는 회귀 테스트, E2E는 성공·실패 경로를 함께 둡니다                             |
| 비밀값 격리               | 코드·로그·문서에 비밀값을 남기지 않습니다. 자동 검증은 공개 더미 설정(`config/env/test/defaults.env`)만 사용합니다         |

## 작업 방식: pstack

복잡한 설계·진단·리팩터링은 설치된 pstack·에이전트 스킬(`.agents/skills/`, `.github/skills/`)과 함께 진행합니다. 스킬 규칙과 이 저장소 규칙이 다르면 이 저장소 규칙(`docs/rules/*`)을 우선합니다.

| 작업                   | 참고 규칙·스킬                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------- |
| 아키텍처 심화·경계     | `improve-codebase-architecture`, `codebase-design`, [서버 구조](docs/rules/server.md) |
| 결함 진단·회귀 방지    | `diagnose`, `tdd`, [시험](docs/rules/testing.md)                                      |
| UI·디자인·접근성       | `better-interface`, `better-accessibility`, [웹 화면과 UI](docs/rules/web.md)         |
| 정적 검사·워크스페이스 | `.github/skills/jwc-workspace-validation`, [작업 흐름](docs/rules/workflow.md)        |

## 명령 전에

| 할 일              | 명령                                                                   |
| ------------------ | ---------------------------------------------------------------------- |
| Void 타입·설정     | `pnpm -C apps/web codegen` (새 clone에서 타입 린트 전 먼저 실행)       |
| 포맷·린트·타입     | `pnpm check` (`pnpm fix`는 safe 자동 수정 후 diff 확인)                |
| 전체 검증 (CI)     | `pnpm verify` (`check` + `check:deps` + `check:unused` + `test`)       |
| tsc 교차 타입 검사 | `pnpm typecheck:tsc`                                                   |
| E2E / 성능 검사    | `pnpm test:e2e` (공개 더미) · `pnpm test:performance` (로컬 단독 실행) |

## 읽는 차례

1. [문서 지도](docs/README.md)와 [구조 한눈에](docs/architecture.md).
2. 고칠 자리에 맞는 규칙 문서(머리의 `scope`가 다스리는 경로). 여러 영역에 걸치면 링크를 따라갑니다.

| 영역      | 규칙 문서                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------- |
| 일하는 법 | [작업 흐름](docs/rules/workflow.md), [시험](docs/rules/testing.md), [말과 글](docs/rules/language.md) |
| 도메인    | [폼 도메인](docs/rules/form-domain.md)                                                                |
| 데이터    | [DB와 저장소](docs/rules/database.md)                                                                 |
| 서버      | [서버 구조](docs/rules/server.md)                                                                     |
| 화면·UI   | [웹 화면과 UI](docs/rules/web.md)                                                                     |
| 보안·배포 | [보안과 비밀값](docs/rules/security.md), [배포와 운영](docs/rules/deploy.md)                          |

낱말 뜻은 [GLOSSARY.md](GLOSSARY.md), 디자인 기준은 [DESIGN.md](DESIGN.md), 준비·실행은 [README.md](README.md), 과거 결정 기록은 [docs/adr/](docs/adr).
