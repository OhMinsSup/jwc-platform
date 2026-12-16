# @jwc/ui-patterns

`@jwc/ui`(`@ui-sdk/react` + Montage v4.4.0 디자인 언어)와 `@jwc/form-core` 위에 만든 재사용 UI 패턴 패키지입니다. 공통 컨트롤(`src/components/*`), 제어형 폼 렌더러(`src/form/*`), OpenBot 구조의 에이전트 채팅 UI(`src/chat/*`)를 소유합니다. 공통 규칙은 [웹·UI](../../docs/rules/web.md)에 있습니다.

## 규칙

- 앱(`apps/*`), 라우터(`@tanstack/react-router`), 서버 함수, 전역 저장소를 import하지 않는다(린트 강제).
- `@jwc/ui` 어댑터를 조합한 제어형 UI 모듈만 둔다. `@jwc/ui` 파일은 여기서 고치지 않는다.
- 모든 시맨틱 색·타이포·엘리베이션 토큰은 `@jwc/ui/globals.css` 한 곳에서 정의한다. `./styles.css`는 패턴·폼·채팅의 Tailwind `@source` 경로와 `chat.css`를 제공한다.
- 접근성: 라벨, 색만으로 구분하지 않기(점·아이콘+글자), 키보드 조작, `aria-live` 영역.

## 서브패스 구조

- `@jwc/ui-patterns/components/*`: 페이지 머리, 빈 상태, 상태 배지(`StatusBadge`), 세그먼트 선택, 복사 버튼, 검색 입력, 가운데 안내, 폼 행·입력·섹션, 선택 컨트롤(`ChoiceSelect`), 확인 대화상자(`ConfirmDialog`), 라이브 영역, 안내 상자(`Callout`), 날짜·시각 선택기.
- `@jwc/ui-patterns/form/*`: 제어형 폼 실행 UI(`FormStepView`, `FieldView`, `BoundFieldView`, `ReviewView`, `EntryDialog`, `StepHeader`).
- `@jwc/ui-patterns/chat/*`: OpenBot 구조의 제어형 에이전트 채팅 UI(`ChatView`, `AgentAvatar`, `ChatComposer`, `ChatReplyPanel`, `ChatReviewTurn`).
- `@jwc/ui-patterns/styles.css`: 패턴·폼·채팅 스타일과 Tailwind 스캔 경로.

## 검증

- `pnpm -C packages/ui-patterns typecheck:tsc`
- `pnpm -C packages/ui-patterns test`: 순수 함수(`test/*.test.ts`)와 동작이 있는 컴포넌트(`test/*.test.tsx`, jsdom + Testing Library)
- 컴포넌트 테스트는 역할·이름으로 찾는다(`getByRole`). 접근 가능한 이름이 곧 테스트 선택자다.
