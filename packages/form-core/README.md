# @jwc/form-core

폼 정의(JSON)에서 검증, 조건 분기, 페이지 이동, 회비·면제 계산, 진입 질문, 시트 셀 코덱, 메시지 변수를 파생하는 **순수 함수** 패키지. 도메인 불변 규칙은 [폼 도메인](../../docs/rules/form-domain.md)에 있습니다.

## 규칙

- I/O 금지: 네트워크, DB, 전역 상태, `Date.now()` 직접 호출 금지(시각은 인자로 받는다).
- 정의 스키마 변경은 `DEFINITION_SCHEMA_VERSION` 영향과 기존 `form_versions` 데이터 호환성을 먼저 검토한다.
- 새 필드 타입 추가 경로:
  1. `definition/fields.ts` 스키마 1개
  2. `field-types/registry.ts` 항목 1개(응답 시트 칸 `sheet: { value, choices?, parts? }` 포함 — `parts`가 있으면 시트에서 조각 열로 나뉜다)
  3. 저장소 열 너비 표(`@jwc/submission-store`의 `sheet-style.ts` `FIELD_WIDTHS`)
  4. 웹 렌더러 테이블 1개(`apps/web/src/features/form-engine`)
  5. 편집기 표(`@jwc/form-builder`의 `field-catalog.ts`, `property-specs.ts`, `conditions.ts`의 `RULE_SPEC_BY_TYPE`)
- 조건(`showIf`)은 앞쪽 필드만 참조한다(무결성 검사로 강제). 순환이 원천 차단되어 단일 패스로 평가한다.
- 기준 질문 허용 타입·조건(`definition/anchors.ts`)과 폼 접수 가능 여부(`definition/acceptance.ts`)는 이 패키지가 단일 소스다. 웹 편집기·공개 목록·제출 판정 모두 여기서 가져다 쓴다.
- 운영 컬럼은 `SYSTEM_COLUMN_TABLE`의 행 하나(헤더·이전 이름·배치·조건) + `sheet/system-cells.ts`의 같은 키 항목(셀 변환)이다. 헤더를 바꿀 때는 이전 이름을 `legacyHeaders`에 남겨 기존 시트를 계속 읽게 한다([ADR-0025](../../docs/adr/0025-response-sheet-design-and-per-form-location.md)).
- 셀 변환은 값 종류(`CellValueKind`)별 표 `sheet/cells.ts`의 `CELL_CODECS`가 한다(날짜/시간 = 일련번호, number = 숫자, 나머지 = 글자). `form-core`는 무엇을 쓰는지만 정하고, 색·너비·서식은 `@jwc/submission-store`의 `sheet-style.ts`가 정한다.

## 공개 방식

배럴(`index.ts`) 없이 모듈별 subpath로 공개한다: `@jwc/form-core/<경로>` (예: `answers/validate`, `definition/definition`, `payment/calculate`, `samples/retreat-2026`). 새 모듈은 파일을 추가하면 바로 import할 수 있다.

## 검증

- `pnpm -C packages/form-core test`
- `pnpm -C packages/form-core typecheck`
