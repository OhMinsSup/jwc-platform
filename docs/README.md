---
title: 문서 지도
about: Formpass 문서가 어디에 무엇이 있는지, 고칠 자리마다 무엇을 읽는지, 문서를 어떤 틀로 쓰는지
scope: ["**"]
read_when: 늘 처음에, 그리고 문서를 새로 쓰거나 고칠 때
---

# 문서 지도

> 다루는 것: 문서의 차례, 고칠 자리마다 읽을 문서, 문서를 쓰는 틀.
> 언제 읽나: 늘 처음에. 저장소의 입구는 [AGENTS.md](../AGENTS.md)이고, 거기서 여기로 옵니다.
> 함께 볼 문서: [구조 한눈에](architecture.md), [GLOSSARY.md](../GLOSSARY.md), [DESIGN.md](../DESIGN.md).

## 요약

- 처음에는 [구조 한눈에](architecture.md)를 읽고, 아래 "고칠 자리 → 읽을 문서" 표에서 고칠 경로에 맞는 규칙 문서를 읽습니다.
- 규칙(`rules/`)은 지켜야 하는 불변 규칙, 안내서(`guides/`)는 준비·실행·운영 절차, `adr/`은 과거 설계 결정 기록입니다.
- 모든 규칙·안내서와 이 문서·[구조 한눈에](architecture.md)는 같은 틀(frontmatter → 머리 인용 3줄 → 요약 → 그림·표 → 관련 파일)을 따릅니다.
- 이 틀과 깨진 상대 링크, `architecture.md`의 패키지 의존 그림은 [문서 시험](../apps/web/test/docs.test.ts)이 자동으로 검증합니다.

## 문서 갈래

```mermaid
flowchart LR
  A["AGENTS.md (입구) · CLAUDE.md"] --> M["docs/README.md (문서 지도)"]
  M --> AR["architecture.md (구조 한눈에)"]
  M --> R["rules/ (지키는 것)"]
  M --> G["guides/ (쓰는 법·운영)"]
  M -. "과거 결정 배경" .-> ADR["adr/ · performance/ · plans/"]
  AR --> R
  R -. "절차가 궁금하면" .-> G
  GL["GLOSSARY.md · DESIGN.md"] -.- M
```

| 폴더·파일                          | 무엇                                                    |
| ---------------------------------- | ------------------------------------------------------- |
| [architecture.md](architecture.md) | 전체 그림: 배치, 데이터 흐름, 패키지 지도, 의존, 불변식 |
| [rules/](rules)                    | 작업 규칙(영역마다 한 문서)                             |
| [guides/](guides)                  | 개발·배포·비밀값·성능·보안·편집기 안내서                |
| [adr/](adr)                        | 과거 아키텍처 결정 기록(ADR-0001~0039, 보조 참고 자료)  |
| [performance/](performance)        | 과거 실험실 성능 기준선 기록(`pages-2026-11-09.*`)      |
| [plans/](plans)                    | 설계 리뷰 기록(`admin-auth-data-oriented-review.md`)    |

다른 자리의 문서: [README.md](../README.md)(준비·실행·검사), [GLOSSARY.md](../GLOSSARY.md)(낱말), [DESIGN.md](../DESIGN.md)(디자인 시스템), [SECURITY.md](../SECURITY.md)(취약점 신고), [config/env/README.md](../config/env/README.md)(환경 파일 목록), 패키지별 `packages/*/README.md`.

## 고칠 자리 → 읽을 문서

| 고칠 자리(경로)                                                             | 규칙 문서                                                          | 안내서                                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `packages/form-core/**`, `packages/form-builder/**`                         | [form-domain](rules/form-domain.md)                                | —                                                                          |
| `packages/db/**`, `apps/web/db/**`, `apps/web/src/platform/server/db.ts`    | [database](rules/database.md)                                      | [개발·배포·운영](guides/deploy.md)                                         |
| `packages/submission-store/**`, `packages/google/**`                        | [database](rules/database.md), [form-domain](rules/form-domain.md) | —                                                                          |
| `apps/web/src/features/**`, `apps/web/src/platform/**`, `queues/`, `crons/` | [server](rules/server.md), [security](rules/security.md)           | —                                                                          |
| `apps/web/src/routes/**`, `packages/ui/**`, `packages/ui-patterns/**`       | [web](rules/web.md)                                                | [성능 검증](guides/performance.md)                                         |
| `packages/observability/**`, `packages/analytics/**`                        | [server](rules/server.md), [web](rules/web.md)                     | —                                                                          |
| `packages/security/**`, `scripts/security/**`, `config/env/**`              | [security](rules/security.md)                                      | [비밀값 관리](guides/secrets.md), [보안 검사](guides/security-scanning.md) |
| `packages/print-editor/**`                                                  | [web](rules/web.md#위젯-lab)                                       | —                                                                          |
| `packages/performance/**`, `tooling/playwright/**`, `apps/web/e2e/**`       | [testing](rules/testing.md)                                        | [성능 검증](guides/performance.md)                                         |
| `apps/web/void.config.ts`, `apps/web/env.ts`, `apps/web/server.ts`          | [deploy](rules/deploy.md), [security](rules/security.md)           | [개발·배포·운영](guides/deploy.md)                                         |
| `vite.config.ts`, `knip.config.ts`, `syncpack.config.ts`, `tooling/**`      | [workflow](rules/workflow.md)                                      | [편집기 설정](guides/editor-setup.md)                                      |
| 모든 일                                                                     | [workflow](rules/workflow.md), [language](rules/language.md)       | —                                                                          |

## 규칙 문서

| 문서                                | 다스리는 것                                                             |
| ----------------------------------- | ----------------------------------------------------------------------- |
| [workflow](rules/workflow.md)       | 작업 절차, Vite+/syncpack/knip 정적 검사, 배럴 금지, 크기 제한, 스킬    |
| [language](rules/language.md)       | 한국어·쉬운 낱말·문서 쓰는 법·비밀값 노출 금지                          |
| [testing](rules/testing.md)         | 단위·계약·E2E·성능 시험 자리와 명령, 공개 더미 환경, 문서 시험          |
| [form-domain](rules/form-domain.md) | 폼 정의(JSON)·기준 질문·진입 질문·회비 면제·시트 코덱·편집기 모델       |
| [database](rules/database.md)       | `@jwc/db` D1 스키마·쿼리·오류·마이그레이션, `SubmissionStore` 경계      |
| [server](rules/server.md)           | `apps/web` 기능 단위 구조, 의존 방향, 서버 함수·오류 카탈로그·관측·큐   |
| [web](rules/web.md)                 | 라우트, `@jwc/ui` Montage 디자인 시스템, React Effect, 검색 노출·브랜드 |
| [security](rules/security.md)       | 비밀값·환경 분리, 관리자 인증, 요청/속도 제한, Turnstile, 보안 스캔     |
| [deploy](rules/deploy.md)           | Void/Cloudflare Workers 배포, `env:sync`, 도메인·큐·크론, 롤백·복구     |

## 안내서

| 문서                                               | 무엇                                                     |
| -------------------------------------------------- | -------------------------------------------------------- |
| [개발·배포·운영 안내](guides/deploy.md)            | 환경 선택, 로컬 개발, DB 변경, 최초·반복 배포, 장애 대응 |
| [비밀값 관리 안내](guides/secrets.md)              | 환경별 `.env` 주입, 비밀값 격리·이전·복구                |
| [페이지 성능 검증 안내](guides/performance.md)     | 모바일 p75 실험실 측정, 글꼴 교체 회귀 검사, 운영 지표   |
| [로컬 보안 검사 안내](guides/security-scanning.md) | audit·OSV·Semgrep CE·GuardDog·Socket·Snyk 실행 절차      |
| [편집기 설정 안내](guides/editor-setup.md)         | VS Code · Zed의 TypeScript 7·Oxc·Tailwind 설정           |

## 문서 쓰는 틀

규칙(`rules/`)·안내서(`guides/`)와 이 문서, [구조 한눈에](architecture.md)는 모두 이 차례를 따릅니다.

```markdown
---
title: 짧은 이름
about: 이 문서가 답하는 것 한 줄
scope: ["다스리거나 설명하는 경로"]
read_when: 이 문서를 읽을 때(고칠 자리·상황)
---

# 제목

> 다루는 것: about을 풀어 쓴 한두 줄.
> 언제 읽나: read_when을 풀어 쓴 한 줄.
> 함께 볼 문서: 관련 문서 링크 몇 개.

## 요약

- 가장 중요한 사실·규칙 3~7개. 한 줄에 한 가지.

## 본문 절(내용을 말하는 이름): 그림·표 먼저, 글은 그다음

## 관련 파일

| 파일 | 무엇 |
```

| 틀 규칙                     | 내용                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| **그림과 표 먼저**          | 흐름·층·관계는 Mermaid(`flowchart`·`sequenceDiagram`·`erDiagram`), 찾아볼 값은 표         |
| **지금 구현 기준**          | 현재 무엇인지와 쓰는 법을 적습니다. 과거 결정 배경은 `docs/adr/`이나 커밋 메시지에 둡니다 |
| **한 항목에 한 가지**       | 규칙 항목은 굵은 첫 문장이 규칙, 이어서 까닭과 자리(`경로`)를 짧게 적습니다               |
| **경로는 저장소 뿌리 기준** | 백틱 안에 씁니다. 링크는 상대 경로를 사용합니다                                           |
| **새 문서는 지도에**        | 새 규칙·안내서는 머리의 `scope`를 적고 이 문서의 표에 한 줄을 더합니다                    |

## 관련 파일

| 파일                                                        | 무엇                                    |
| ----------------------------------------------------------- | --------------------------------------- |
| [AGENTS.md](../AGENTS.md)                                   | 저장소 입구(에이전트가 처음 읽는 문서)  |
| [CLAUDE.md](../CLAUDE.md)                                   | `@AGENTS.md` 연결                       |
| [apps/web/test/docs.test.ts](../apps/web/test/docs.test.ts) | 문서 틀·상대 링크·의존 그림을 보는 시험 |
