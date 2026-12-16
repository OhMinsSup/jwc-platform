# @jwc/ui

기본 UI 어댑터와 Montage v4.4.0 디자인 토큰. 동작은 `@ui-sdk/react` + `@ui-sdk/core`(`ui-sdk.dev`), 모양과 토큰은 Montage v4.4.0을 Tailwind v4 CSS-first 클래스로 입힙니다. 웹·디자인 규칙은 [웹·UI](../../docs/rules/web.md), [DESIGN.md](../../DESIGN.md), [ADR-0029](../../docs/adr/0029-ui-sdk-migration-and-adaptive-presentation.md), [ADR-0030](../../docs/adr/0030-montage-design-system.md)에 있습니다.

## 기반

- `@jwc/ui`가 `@ui-sdk/react`·`@ui-sdk/core`의 유일한 어댑터 seam이며 앱과 `ui-patterns`에서 `@ui-sdk/*`를 직접 import하지 않는다.
- React 19, Tailwind v4 CSS-first (`globals.css` 상단에 `@layer ui-sdk;` 선언).
- 아이콘은 `lucide-react`만 사용한다. 텍스트에 이모지를 넣지 않는다.

## 구조

```text
src/
  components/   # 활성 UI 어댑터 모듈 (파일 하나 = 어댑터 하나, kebab-case)
  lib/
    color-tokens.ts # Montage v4.4.0 시맨틱 컬러 토큰 메타데이터
    presentation.ts # presentation="auto" 바텀 시트·백드롭 공통 클래스
    tokens.ts       # 타이포그래피·엘리베이션·반경 토큰 메타데이터
    utils.ts        # cn(), partClass()
  styles/
    globals.css     # Montage v4.4.0 단일 시맨틱 토큰(@theme), @ui-sdk 상태 변형(@custom-variant), 전역 스타일
    typography.css  # Montage v4.4.0 타이포그래피 스케일(@utility type-*)
test/
  tokens.test.ts    # CSS 토큰 일치 & WCAG 2.2 AA 명암비 계약 테스트
```

## 공개 경로 (`package.json` `exports`)

| import                      | 파일                        |
| --------------------------- | --------------------------- |
| `@jwc/ui/components/<name>` | `src/components/<name>.tsx` |
| `@jwc/ui/lib/<name>`        | `src/lib/<name>.ts`         |
| `@jwc/ui/globals.css`       | `src/styles/globals.css`    |

- 배럴(`@jwc/ui`) import와 단순 재노출(`jwc/no-reexport`)은 금지한다. 항상 위 subpath로 가져온다.
- 파일 이름을 바꾸면 소비측 import가 깨진다. 바꾸기 전에 `grep -rn "@jwc/ui/components/<name>" apps packages/ui-patterns`로 영향 범위를 확인한다.

## `@ui-sdk/react` 사용 시 주의

| 주제             | `@ui-sdk/react`                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 다른 요소로 렌더 | `render` prop 사용 (`<Button render={<Link to="/" />}>`). `nativeButton={false}`는 필요 없다                                                  |
| 트리거           | `<DialogTrigger render={<Button />}>열기</DialogTrigger>`                                                                                     |
| `presentation`   | `Dialog`, `Select`, `DropdownMenu`, `DatePickerRoot`는 기본 `presentation="auto"` (터치 모바일에서 바텀 시트)                                 |
| 메뉴 항목        | `onClick`이 아니라 `onSelect`                                                                                                                 |
| Select 표시값    | `<SelectItem label={...}>` 또는 자식 텍스트에서 자동 학습. "선택 없음"은 `null`                                                               |
| AlertDialog 확인 | `AlertDialogAction`은 `AlertDialogClose` 기반. `action`이 Promise를 돌려주면 완료될 때까지 닫힘을 보류한다                                    |
| 상태 속성        | `data-selected`(탭/달력/선택), `data-highlighted`(메뉴/선택), `data-checked`(체크/라디오/세그먼트), `data-sheet`(`data-presentation="sheet"`) |
| `className` 병합 | `@ui-sdk` 파트는 함수 `className`을 받을 수 있으므로 어댑터에서는 `partClass(base, className)`를 사용한다                                     |

## 변경 규칙

- 미사용 모듈을 미리 추가해 두지 않는다(`knip`이 미사용 파일·export를 검사한다).
- 여러 모듈을 조합한 패턴(`ChoiceSelect`, `ConfirmDialog`, `DatePicker` 등)은 `@jwc/ui-patterns`에 둔다.
- `packages/ui/src/**`도 루트 린트·크기 제한(파일 ≤ 300 LOC, 함수 ≤ 50 LOC, 복잡도 ≤ 10)을 그대로 따른다.

## 검증

- 타입: `pnpm typecheck` / `pnpm -C packages/ui typecheck:tsc`
- 포맷·린트·미사용: 루트에서 `pnpm check`, `pnpm check:unused`
