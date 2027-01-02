---
title: 폼 도메인
about: 폼 정의(JSON), 기준 질문, 진입 질문과 회비 면제, 응답 시트 코덱, 편집기 순수 모델 규칙
scope: ["packages/form-core/**", "packages/form-builder/**"]
read_when: 폼 정의 스키마, 질문 타입, 조건 분기, 회비·면제, 시트 열·서식, 편집기 모델을 바꿀 때
---

# 폼 도메인

> 다루는 것: 폼 정의(JSON)에서 검증·조건·회비·시트·알림·편집 동작을 파생하는 순수 도메인 규칙.
> 언제 읽나: `@jwc/form-core`, `@jwc/form-builder`, 응답 시트 구조를 바꿀 때.
> 함께 볼 문서: [DB와 저장소](database.md), [웹 화면과 UI](web.md), [GLOSSARY.md](../../GLOSSARY.md).

## 요약

- `@jwc/form-core`와 `@jwc/form-builder`는 **I/O·React·전역 상태가 없는 순수 함수 패키지**입니다. 시각(`now`)은 항상 인자로 받습니다.
- 라벨·옵션·금액·면제 문구를 코드 상수로 두지 않고 `FormDefinition` JSON에서 파생합니다.
- 기준 질문(`anchors.ts`), 접수 가능 여부(`acceptance.ts`), 회비·면제 판정(`payment.ts`)은 `@jwc/form-core`가 단일 소스입니다.
- 새 필드 타입은 분기문 대신 등록 표(`fields.ts`, `registry.ts`, `FIELD_WIDTHS`, 웹 렌더러 표, `form-builder` 편집 표)에 항목을 더해 타입 오류로 누락을 잡습니다.
- 응답 시트 운영 컬럼 헤더를 바꿀 때는 이전 이름을 `legacyHeaders`에 남겨 기존 시트 호환성을 유지합니다.

## 데이터 파생 구조

```mermaid
flowchart LR
  def["FormDefinition (JSON)"] --> core["@jwc/form-core"]
  core --> val["answers/validate (입력 검증)"]
  core --> vis["logic/visibility · conversation (showIf · 페이지 · 채팅 흐름)"]
  core --> pay["payment (금액 · 면제 · 미납 판정)"]
  core --> msg["messaging (알림 변수 렌더링)"]
  core --> sheet["sheet/* (열 배치 · 셀 코덱 · VIP 서식)"]
  def --> builder["@jwc/form-builder (리듀서 · 참조 전파 · 오류 목록)"]
```

## 핵심 도메인 불변식

| 개념                           | 규칙                                                                                                  | 단일 소스                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Anchor Field (기준 질문)**   | 식별(`identity`)·연락처(`contact`)·회비(`payment`)·진입(`entry`)은 항상 표시되는 필수 질문만 허용     | `packages/form-core/src/definition/anchors.ts`                                                        |
| **조건 분기 (`showIf`)**       | 앞쪽 필드만 참조 가능(무결성 검사로 순환 차단, 단일 패스 평가)                                        | `packages/form-core/src/logic/visibility.ts`                                                          |
| **Entry Question (진입 질문)** | 첫 페이지의 첫 예/아니오 질문(`entry.fieldId`). 폼 모드에선 팝업, 채팅 모드에선 첫 대화 문항으로 질문 | `packages/form-core/src/definition/definition.ts`                                                     |
| **Presentation (표시 방식)**   | `presentation.mode` (`"form"` 기본 / `"chat"` 에이전트 채팅). 생략된 기존 정의는 `"form"` 유지        | `packages/form-core/src/definition/definition.ts`, `packages/form-core/src/logic/conversation.ts`     |
| **Payment Exemption (면제)**   | `payment.exemption.fieldId`가 참이면 0원·면제 라벨(예: `VIP`), 미납으로 세지 않음                     | `packages/form-core/src/payment.ts`                                                                   |
| **Form Acceptance (접수)**     | `status === "open"`이면서 `closesAt` 이하일 때만 접수 허용                                            | `packages/form-core/src/definition/acceptance.ts`                                                     |
| **시트 셀 코덱**               | 날짜/시간 = 일련번호, number = 숫자, 나머지 = 글자. 색·너비·VIP 행 강조 서식은 저장소 어댑터          | `packages/form-core/src/sheet/cells.ts`, `packages/submission-store/src/google-sheets/sheet-style.ts` |
| **참조 전파 (편집기)**         | 질문 id·선택지 값 변경/삭제 시 `showIf`·기준 질문·알림 문구에 연쇄 반영                               | `packages/form-builder/src/{references,option-references}.ts`                                         |

## 새 필드 타입 추가 체크리스트

| 순서 | 자리                                                                     | 추가할 것                         |
| ---- | ------------------------------------------------------------------------ | --------------------------------- |
| 1    | `packages/form-core/src/definition/fields.ts`                            | Zod 필드 정의 스키마              |
| 2    | `packages/form-core/src/field-types/registry.ts`                         | 검증·포맷·시트 코덱(`sheet`) 항목 |
| 3    | `packages/submission-store/src/google-sheets/sheet-style.ts`             | `FIELD_WIDTHS` 열 너비            |
| 4    | `packages/form-builder/src/{field-catalog,property-specs,conditions}.ts` | 편집기 카탈로그·속성·조건 규칙 표 |
| 5    | `apps/web/src/features/form-engine/`                                     | 공개 폼 입력 렌더러 표            |

정의 스키마를 바꿀 때는 `DEFINITION_SCHEMA_VERSION` 영향과 기존 D1 `form_versions` 데이터 호환성을 먼저 검토합니다.

## 관련 파일

| 파일                                                                                                                       | 무엇                          |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| [packages/form-core/README.md](../../packages/form-core/README.md)                                                         | `@jwc/form-core` 모듈 개요    |
| [packages/form-builder/README.md](../../packages/form-builder/README.md)                                                   | `@jwc/form-builder` 모듈 개요 |
| [docs/adr/0025-response-sheet-design-and-per-form-location.md](../adr/0025-response-sheet-design-and-per-form-location.md) | 응답 시트 설계                |
| [docs/adr/0031-entry-question-and-payment-exemption.md](../adr/0031-entry-question-and-payment-exemption.md)               | 진입 질문과 회비 면제         |
