# packages/ui-patterns AGENTS.md

`@jwc/ui`(`@ui-sdk/react` + Montage v4.4.0 디자인 언어) 위에 만든 재사용 UI 패턴: 페이지 머리, 빈 상태, 상태 배지(`StatusBadge`), 세그먼트 선택, 복사 버튼, 검색 입력, 가운데 안내, 폼 행/입력/섹션, 선택 컨트롤(`ChoiceSelect`), 확인 대화상자(`ConfirmDialog`), 라이브 영역, 안내 상자(`Callout`), 날짜/시각 선택기.

저장소 루트 `AGENTS.md`(공통 규칙)와 `docs/adr/0007`(패키지 경계), `docs/adr/0029`(`@ui-sdk/react`), `docs/adr/0030`(Montage v4.4.0)를 우선으로 따른다.

## 규칙

- 앱(`apps/*`)을 import하지 않는다 (린트로 강제).
- `@jwc/ui` 어댑터를 조합한 패턴만 둔다. `@jwc/ui` 파일은 여기서 고치지 않는다.
- 도메인 개념(폼 상태, 응답)을 넣지 않는다. `StatusBadge`는 의미 어조(`tone: "neutral" | "positive" | "cautionary" | "negative" | "brand"`)만 받고 도메인은 CSS 클래스 대신 어조만 전달한다.
- 모든 시맨틱 색·타이포·엘리베이션 토큰은 `@jwc/ui/globals.css` 한 곳에서 정의한다. `./styles.css`는 패턴 컴포넌트의 Tailwind `@source` 경로만 선언한다.
- 접근성: 라벨, 색만으로 구분하지 않기(점/아이콘+글자), 키보드 조작, `aria-live` 영역.

## 확장

새 패턴은 `src/components/<이름>.tsx` 한 파일(subpath export `./components/*`)로 추가한다. 두 화면 이상에서 쓰일 때만 옮긴다.

## 검증

- `pnpm -C packages/ui-patterns typecheck`
- `pnpm -C packages/ui-patterns test`: 순수 함수(`test/*.test.ts`)와 동작이 있는 컴포넌트(`test/*.test.tsx`, jsdom + Testing Library)
- 컴포넌트 테스트는 역할/이름으로 찾는다(`getByRole`). 접근 가능한 이름이 곧 테스트 선택자다
