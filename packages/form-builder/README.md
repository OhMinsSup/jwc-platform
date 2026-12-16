# @jwc/form-builder

관리자 폼 편집기의 **순수 함수** 모델. UI는 `apps/web/src/features/form-builder/ui`에 있습니다. 전체 폼 도메인 규칙은 [폼 도메인](../../docs/rules/form-domain.md)에 있습니다.

## 구성

| 파일                                                     | 역할                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `actions.ts`, `reducer*.ts`                              | 편집 동작(데이터) → 새 정의. 동작이 늘면 액션 유니온 1개 + 리듀서 분기 1개                           |
| `references.ts`, `option-references.ts`                  | 질문 id·선택지 값의 이름 바꾸기/삭제를 조건, 기준 질문(식별·연락처·결제·진입·면제), 알림 문구에 전파 |
| `derive.ts`                                              | 편집기 조회 인덱스(`EditorIndex` = `form-core` `FormLayout` + id 조회)와 조건·기준 질문 후보         |
| `issues.ts`                                              | 편집기 오류 목록(`form-core` 무결성 검사 결과를 화면 위치로 묶음)                                    |
| `field-catalog.ts`, `property-specs.ts`, `conditions.ts` | 질문 타입별 편집 표. 새 필드 타입은 이 표들에도 한 줄씩 추가                                         |

## 규칙

- I/O·React·전역 상태 금지. 의존은 `@jwc/form-core`, `@jwc/common`뿐이다.
- `form-core` 정의에 질문을 가리키는 자리가 생기면 `references.ts`·`option-references.ts`에도 전파 규칙을 추가한다.
- 배럴 없이 모듈별 subpath로 공개한다: `@jwc/form-builder/<파일>` (예: `reducer`, `derive`).

## 검증

- `pnpm -C packages/form-builder test`
- `pnpm -C packages/form-builder typecheck`
