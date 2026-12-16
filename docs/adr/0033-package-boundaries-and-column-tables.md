# ADR-0033: 패키지 경계 재정리와 열 배열 응답 목록

- 상태: 채택
- 작성일: 2026-12-17
- 관련 결정: ADR-0006(응답 저장소), ADR-0007(패키지·기능 구조, 일부 갱신), ADR-0025(응답 시트), ADR-0031(회비 면제)

## Problem 1-Pager

- 배경: ADR-0007은 폼 편집기를 앱에 남겼다. 이후 편집기 모델(`features/form-builder/model`)은 `@jwc/form-core`·`@jwc/common`에만 기대는 순수 함수 묶음으로 자랐다. 회비 규칙(금액·면제·미납 판정)은 `messaging`·시트·관리자 요약에 흩어져 있었다. 관리자 응답 목록은 응답마다 객체(행 구조체)를 만들어 보냈다.
- 문제: (1) 편집기 모델 테스트가 앱 설정(void 코드젠)을 거쳐야 한다. (2) 회비 규칙을 바꾸려면 여러 모듈을 오간다. (3) 응답 목록은 열 단위 처리(납입 집계, 그룹별 집계, 필터)가 많은데 행 객체 배열이라 같은 키 문자열을 응답 수만큼 반복 전송하고, 그룹 집계가 문자열 해시 조회다.
- 목표: 기능과 패키지 경계를 맞춘다. 회비 규칙은 한 모듈. 응답 목록은 열 배열로 주고받는다.
- 비목표: 동작·화면 변경, 저장소 어댑터 변경, 시트 열 구성 변경.
- 제약: 배럴·재노출 금지(ADR-0007), 파일/함수 크기 제한, 계약 테스트 유지.

## 결정

### 1. `@jwc/form-builder` 패키지

편집기 모델(편집 동작·리듀서, 참조 전파, 편집기 인덱스, 오류 목록, 질문 타입별 편집 표)을 `packages/form-builder`로 옮긴다. UI는 앱(`features/form-builder/ui`)에 남는다. 공개는 `@jwc/form-builder/<모듈>` subpath.

- A: 앱에 그대로. 장점: 변경 없음. 단점: 순수 모델 테스트가 앱 설정에 묶임. 위험: 모델에 앱 의존이 스며든다.
- B: 패키지로 분리(채택). 장점: 의존이 form-core·common뿐임을 패키지 경계가 강제, 테스트가 독립. 단점: 패키지 하나 추가. 위험: 낮음(파일 이동 + import 변경).
- C: form-core에 합치기. 장점: 패키지 수 유지. 단점: 신청·시트·알림이 쓰는 런타임 모델에 편집 전용 코드가 섞인다.

### 2. 회비 규칙은 `@jwc/form-core/payment`

`exemptionOf`, `computeAmount`, `paymentDueFor(definition) → (answers) → PaymentDue`, `owesPayment(amount)`. 정의마다 한 번 만든 판정 함수를 응답마다 재사용한다(시트 행 파서, 알림, 관리자 목록).

### 3. 관리자 응답 목록은 열 배열(`SubmissionTable`)

`apps/web/src/features/submissions/domain/submission-table.ts`. 응답 하나 = 행 번호. `ids`, `submittedAt`, `amount`, `paid`, `cells[열][행]`, `group`(그룹 번호, `NO_GROUP = -1`)과 `groupLabels`(그룹 이름은 한 번만). 납입 요약은 그룹 번호로 `Uint32Array`에 센다. UI는 행 번호로 셀을 읽는다.

- A: 행 객체 배열(기존). 장점: 읽기 쉬움. 단점: 키 반복 전송, 열 단위 집계가 객체 순회 + 문자열 해시.
- B: 열 배열(채택). 장점: 열 단위 집계·필터가 배열 한 번 순회, 그룹 이름 중복 제거. 단점: 화면 코드가 행 번호를 다룬다.

### 앱에 남기는 것

- Solapi 클라이언트: 한 곳(알림 발송)에서만 쓴다. 두 번째 사용처가 생기면 분리한다.
- 테스트 지원 공개(`@jwc/google/testing`, `@jwc/submission-store/contract`, `@jwc/common/testing`): 계약 테스트를 위한 의도된 공개이므로 유지한다.

## 영향도

- ADR-0007의 "앱에 남긴 것" 중 폼 편집기는 UI만 남는다. 패키지 표에 `@jwc/form-builder`가 더해진다.
- 동작·데이터 형식(D1, 시트) 변화 없음. 마이그레이션 없음.
