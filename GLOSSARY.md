# GLOSSARY

이 저장소의 도메인 용어와 아키텍처 모듈 이름을 한 곳에 고정한다. 코드, 테스트, ADR, 아키텍처 리뷰에서 같은 용어를 사용한다.

## 도메인 용어

- **Form (폼)**: 신청을 받기 위한 단위. 초안(`draftDefinition`), 발행 버전(`publishedVersionId`), 접수 상태(`FormStatus`: `draft` | `open` | `closed`), 응답 시트 위치(`spreadsheetId`, `sheetName`)를 가진다.
- **Draft Revision (초안 번호)**: 초안을 저장할 때마다 1씩 느는 번호(`forms.draft_revision`). 편집기는 자기가 연 번호를 함께 보내고, 그 사이 다른 곳에서 저장했으면 저장·발행을 `stale_draft`로 막아 어느 쪽을 남길지 관리자에게 묻는다.
- **FormDefinition (폼 정의)**: JSON 데이터. 페이지, 질문(`FieldDef`), 표시 조건(`showIf`), 기준 질문(식별·연락처·회비), 알림 문구, 마감 일시(`closesAt`)·시간대(`timezone`)를 선언한다. 발행 후 버전 스냅샷(`form_versions`)은 불변이다.
- **Form Layout (폼 레이아웃)**: 정의를 한 번 컴파일한 결과(`formLayout`, `@jwc/form-core/definition/layout`). 질문을 표시 순서의 **슬롯** 번호로 놓고, 슬롯별 검사기와 슬롯 번호로 바꾼 표시 조건(`SlotCondition`)을 함께 둔다. 표시·검증·대화 진행은 레이아웃과 답만 받는다 (ADR-0038).
- **Form Responses (폼 응답 열기)**: 발행된 폼과 그 응답 시트에 묶인 저장소(`openFormResponses`, `features/forms/server/form-responses.ts`). 응답을 읽고 쓰는 서버 코드는 모두 여기서 저장소를 연다.
- **Anchor Field (기준 질문)**: 식별(`identity`), 연락처(`contact`), 옵션별 회비(`payment`), 진입 질문(`entry`)이 참조하는 질문. 항상 표시되는 필수 질문이어야 하며 허용 필드 타입은 `@jwc/form-core/definition/anchors`가 단일 소스다.
- **Entry Question (진입 질문)**: 신청 화면에 들어오면 첫 페이지보다 먼저 팝업으로 묻는 예/아니오 질문(`entry.fieldId`). 첫 페이지의 첫 질문이어야 하며, 답에 따른 분기는 표시 조건(`showIf`)으로 표현한다 (ADR-0031).
- **Payment Exemption (회비 면제)**: 예/아니오 질문에 "예"로 답한 응답은 0원이고 면제 이름(`payment.exemption.label`, 예: "VIP")으로 묶인다. 0원 응답은 미납으로 세지 않는다 (ADR-0031).
- **Form Acceptance (접수 가능 여부)**: `status === "open"`이면서 마감 시각(`closesAt`) 이하인지 여부. `@jwc/form-core/definition/acceptance`의 `isAcceptingResponses`가 단일 소스다.
- **Submission (응답)**: 신청자가 제출한 답변(`Answers`)과 납입 여부(`paid`). 원본은 `SubmissionStore`(기본 Google Sheets)이며 D1(`submission_keys`)에는 유니크 식별 해시, revision, 쓰기 임대 락(`writeLockUntil`)만 둔다.
- **Response Sheet (응답 시트)**: 폼별 응답이 저장되는 `(spreadsheetId, sheetName)` 위치. `spreadsheetId === null`이면 기본 스프레드시트를 뜻한다. 위치 해석·중복 검사·준비·변경은 `features/forms/server/response-sheet.ts`가 맡는다.
- **Payment Due / Payment Summary (회비·납입 현황)**: 폼 정의의 회비 규칙(금액·면제)에서 파생되는 응답별 금액·그룹(`paymentDueFor`, `@jwc/form-core/payment`)과 응답 목록의 전체/미납 집계(`summarizePayment`, `features/submissions/domain/payment.ts`).
- **Admin Access (관리자 접근)**: 허용 목록(`ADMIN_EMAILS`, `ADMIN_PHONES`) + 초대(`admin_invites`) + 이메일/비밀번호 + SMS 인증 + 감사 기록(`audit_log`)으로 구성된 관리자 인증·권한 경계.
- **Listed / Link-only Form (목록 표시 / 링크 전용 폼)**: `forms.listed`가 `false`인 폼은 공개 첫 화면 목록·`sitemap.xml`·`llms.txt`에서 빠지고 검색에도 노출하지 않으며, 공유한 신청 링크(`/f/<slug>`)로만 들어온다. 발행 없이 폼 설정에서 바로 바꾼다(`setFormListedFn`, 감사 `form.listing_changed`).
- **Submission Lookup (내 신청 내역 찾기)**: 대화 서랍에서 이 기기(브라우저 `localStorage`)에 남은 신청 내역을 채팅방처럼 열고, 다른 기기에서 신청했다면 이름 + 휴대폰 번호로 6자리 SMS 인증번호(`lookup_verifications`, WebOTP `@도메인 #코드`)를 받아 본인 확인 뒤 일치하는 신청 내역을 이 기기로 동기화해 바로 조회·수정한다. 인증번호 요청 응답에서는 일치 여부를 드러내지 않는다(`features/submissions/{domain,server}/lookup*`).
- **SMS Transport (문자 보내는 길)**: 실제 발송(`SMS_MODE=live`)일 때 문자가 나가는 경로(`SMS_TRANSPORT`). `relay`는 국내 고정 IP 중계 서버(`apps/sms-relay`)를 거치고, `solapi`는 Worker가 Solapi를 직접 부른다. 어느 쪽이든 `@jwc/sms/sender`의 `SmsSender` seam 뒤의 어댑터다.
- **Web Push Subscription (신청자 기기 웹푸시 구독)**: 로그인·개인정보 없이 `submission_keys(id)`와 브라우저 익명 기기 식별자(`deviceId`), 암호화된 `PushSubscription`을 연결한 알림 수신 단위(`push_subscriptions`). 프로토콜·검증·발송은 `@jwc/web-push`가 담당한다.
- **Labs (위젯 모음)**: 폼과 상관없이 브라우저에서만 동작하는 작은 도구(**위젯**)를 모은 화면(`/lab`). 위젯은 코드로 만들어 배포하며 목록은 `features/widgets/catalog.ts`가 단일 소스다.

## 아키텍처 용어 (`codebase-design`)

- **Module**: 인터페이스와 구현을 가진 단위(함수, 파일, 패키지, 기능 슬라이스).
- **Interface**: 호출자와 테스트가 알아야 하는 모든 계약(타입, 불변식, 오류 코드, 제약).
- **Seam**: 구현을 편집하지 않고 어댑터를 바꿀 수 있는 인터페이스 위치 (예: `SubmissionStore`, `SheetsClient`, `SmsSender`).
- **Adapter**: Seam의 인터페이스를 만족하는 구체 구현 (예: `GoogleSheetsSubmissionStore`, `MemorySubmissionStore`, `FakeSheets`).
- **Depth / Leverage / Locality**: 작은 인터페이스 뒤에 복잡한 규칙·조율을 감춰(깊이), 호출자 지렛대(leverage)와 변경 국소성(locality)을 높인다.
