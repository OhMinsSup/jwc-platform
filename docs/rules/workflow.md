---
title: 작업 흐름
about: 문제 정의·작은 변경·정적 검사(Vite+/syncpack/knip)·배럴 금지·수치 제한·커밋·스킬 작성 규칙
scope: ["**"]
read_when: 모든 작업을 시작하기 전, 툴체인·린트·워크스페이스 설정을 고칠 때
---

# 작업 흐름

> 다루는 것: 작업 순서, 정적 검사(Vite+·syncpack·knip), 배럴 금지와 수치 제한, 커밋·스킬 작성 규칙.
> 언제 읽나: 모든 작업을 시작하기 전.
> 함께 볼 문서: [시험](testing.md), [말과 글](language.md), [보안과 비밀값](security.md).

## 요약

- **문제 정의 → 작고 안전한 변경 → 변경 리뷰 → 리팩터링** 루프를 반복합니다. 코딩 전 Problem 1-Pager와 최소 두 가지 대안 비교를 정리합니다.
- 무엇이든 고치기 전에 관련 파일과 호출·참조·테스트·설정을 처음부터 끝까지 읽습니다.
- 포맷·린트·타입·테스트·태스크 실행은 루트 [vite.config.ts](../../vite.config.ts)의 **Vite+(`vp`)** 하나로 통일합니다.
- 배럴 파일과 재노출(`export * from`, `export { x } from`, import 후 재노출)은 금지합니다(`jwc/no-reexport`).
- 두 패키지 이상이 공유하는 의존성은 [pnpm-workspace.yaml](../../pnpm-workspace.yaml)의 `catalog`에서만 버전을 정합니다.

## 작업과 검사 차례

```mermaid
flowchart TD
  read["관련 파일 전체 읽기 · 호출/참조 전역 검색"] --> plan["Problem 1-Pager · 대안 2+ 비교"]
  plan --> edit["작고 안전한 변경 + 테스트 추가"]
  edit --> verify["pnpm verify (check · check:deps · check:unused · test)"]
  verify --> tsc["pnpm typecheck:tsc + 필요 시 apps/web build · test:e2e"]
  tsc --> commit["git commit (vp staged: vp check --fix)"]
```

| 항목             | 기준                                                                               | 강제 위치                                   |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------- |
| 파일 길이        | ≤ 300 LOC (빈 줄·주석 제외)                                                        | `vite.config.ts` (`max-lines`)              |
| 함수 길이        | ≤ 50 LOC (테스트 파일 예외)                                                        | `vite.config.ts` (`max-lines-per-function`) |
| 매개변수·복잡도  | 매개변수 ≤ 5, 순환 복잡도 ≤ 10                                                     | `vite.config.ts` (`PROJECT_LIMITS`)         |
| 재노출 금지      | 모든 심볼은 정의한 파일에서 subpath로 직접 import (`apps/web/db/schema.ts`만 예외) | `tooling/lint-plugins/jwc.ts`               |
| 의도된 린트 예외 | 해당 줄에 `// oxlint-disable-next-line <plugin/rule> -- <이유>` (파일 단위 금지)   | 코드 리뷰·린트                              |
| 공유 의존성      | 2개 이상 패키지가 쓰면 `pnpm-workspace.yaml` `catalog:` 참조                       | `pnpm check:deps` (`syncpack.config.ts`)    |
| 미사용 코드      | 안 쓰는 파일·export·의존성 0건                                                     | `pnpm check:unused` (`knip.config.ts`)      |
| 자동 수정        | safe(`pnpm fix` = `vp check --fix`)만 사용, 적용 후 diff와 테스트 재확인           | `vite.config.ts` (`staged`)                 |

## 정적 검사 명령

| 명령                 | 무엇                                                  |
| -------------------- | ----------------------------------------------------- |
| `pnpm check`         | 포맷 + 린트 + Vite+ 번들 tsrs 타입 검사               |
| `pnpm fix`           | safe 자동 수정 (`vp check --fix`)                     |
| `pnpm typecheck`     | tsrs 타입 검사 단독 (`vp check --no-fmt --no-lint`)   |
| `pnpm typecheck:tsc` | `tsc --noEmit` 교차 검증(전 워크스페이스·e2e·scripts) |
| `pnpm check:deps`    | syncpack 버전·catalog 일관성 검사                     |
| `pnpm check:unused`  | knip 미사용 파일·export·의존성 검사                   |
| `pnpm verify`        | `check` + `check:deps` + `check:unused` + `test`      |

## 따라 해야 하는 일이 있는 변경

| 바꾼 것                    | 따라 할 일                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| 워크스페이스 패키지 추가   | `vite.config.ts` `test.projects`, `docs/architecture.md` 패키지 지도·의존 그림 갱신           |
| D1 스키마 변경             | `packages/db/src/schema/*` + 필요 시 `apps/web/db/schema.ts` → `pnpm -C apps/web db:generate` |
| 새 `docs/rules/`·`guides/` | frontmatter·3줄 인용·`## 요약` 작성 후 [문서 지도](../README.md)에 등록, `docs.test.ts` 통과  |
| 린트 규칙 변경             | `vite.config.ts` 주석에 변경 이유와 기대 효과 기록 후 `pnpm check` 전체 통과 확인             |

## 에이전트 스킬

- Copilot Agent Skills는 `.github/skills/<skill-dir>/SKILL.md`에 둡니다(frontmatter `name`·`description`, 본문 500줄 이하 권장, 비밀값 금지).
- 설치된 Intent 스킬은 실질적 편집 전 `pnpm exec intent list`로 확인하고 일치하면 `pnpm exec intent load <package>#<skill>`로 불러옵니다.

## 관련 파일

| 파일                                                             | 무엇                                                |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| [vite.config.ts](../../vite.config.ts)                           | 포맷·린트·층 규칙·커밋 전 훅·테스트 설정            |
| [tooling/lint-plugins/jwc.ts](../../tooling/lint-plugins/jwc.ts) | `jwc/no-reexport`, `jwc/no-arbitrary-design-tokens` |
| [pnpm-workspace.yaml](../../pnpm-workspace.yaml)                 | 워크스페이스 목록과 catalog                         |
| [syncpack.config.ts](../../syncpack.config.ts)                   | 의존성 버전 정책                                    |
| [knip.config.ts](../../knip.config.ts)                           | 미사용 파일·export·의존성 진입점 설정               |
