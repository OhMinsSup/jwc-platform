# ADR-0029: UI 프리미티브를 `@ui-sdk/react`로 전환하고 반응형 `presentation="auto"` 적용

- 상태: 채택 (Accepted). ADR-0004의 "UI 프리미티브(shadcn base-nova + `@base-ui/react`)" 항목을 대체한다.
- 작성일: 2026-12-03

## Problem 1-Pager

- **배경**: `@jwc/ui`는 ADR-0004에서 도입한 shadcn `base-nova` + `@base-ui/react` 54개 생성 파일로 구성돼 있었다. 실제로 `apps/web`과 `@jwc/ui-patterns`가 사용하는 모듈은 19개뿐이고 35개는 미사용 상태였으며, `knip.config.ts`의 예외 때문에 9개 미사용 UI 의존성과 함께 유지되고 있었다.
- **문제**:
  1. 모든 오버레이(`DatePicker`, `Select`, `Dialog`, `DropdownMenu`)가 390px 터치 모바일에서도 데스크톱 팝오버·모달 그대로 떠서 모바일 신청자·관리자 조작성이 떨어진다.
  2. Base UI 특유의 계약(`nativeButton={false}`, `Select`의 `items`+`null`, `unknown` 콜백, `ToggleGroup` 배열 값, `AlertDialogAction` 자동 닫힘 부재)이 호출부로 새고, `ChoiceSelect`·`ConfirmDialog`가 얕아 기능 파일 5곳이 원시 모듈을 직접 불렀다.
  3. `packages/ui/src/**`에 27개 린트 예외가 걸려 있고, Tailwind `@source`가 미사용 35개 모듈까지 스캔했다.
- **목표**:
  1. 미사용 35개 UI 모듈·`use-mobile`·`stat-card`와 불필요한 UI 의존성(199개 전이 패키지 포함)을 제거하고 `knip`·린트를 정상화한다.
  2. 활성 UI 어댑터 전부를 `@ui-sdk/react` + `@ui-sdk/core` 기반으로 교체한다.
  3. `@ui-sdk`가 `presentation`을 지원하는 모든 활성 오버레이 seam(`DatePicker`, `Select`/`ChoiceSelect`, `Dialog`, `DropdownMenu`)에 `presentation="auto"`를 기본 적용해 터치 모바일에서 바텀 시트로 자동 전환되게 한다.
  4. `ChoiceSelect`, `ConfirmDialog`, `DatePicker`, `SegmentedControl`, `choice-fields` 라디오의 얕은 seam과 접근성·토큰 결함(`--destructive-foreground`, `role="radio"`, `rule-value-input` 네이티브 날짜 입력)을 함께 해결한다.
- **비목표**: 시각 디자인 언어(ADR-0008 typie 토큰·글꼴·레이아웃) 변경, 새 화면 기능 추가.
- **제약**: `@ui-sdk/react`는 `@jwc/ui` 한 패키지 안에만 격리한다(배럴·재노출 금지 `jwc/no-reexport` 유지). 파일 ≤ 300 LOC, 함수 ≤ 50 LOC, 복잡도 ≤ 10.

## 대안 비교

- **대안 A) `@base-ui/react` 유지 + `vaul`/`Drawer`로 모바일 분기 직접 구현**
  - 장점: ADR-0004와 shadcn `ui-add` 유지, 1.x 안정 버전.
  - 단점: `DatePicker`·`Select`·`Dialog`·`Menu`마다 `useIsMobile`로 데스크톱/모바일 두 트리를 이중 관리해야 하고, `react-day-picker`/`date-fns`/`vaul` 등 여러 벤더가 남는다.
- **대안 B) `@jwc/ui`를 `@ui-sdk/react` 단일 어댑터 seam으로 교체 + 미사용 모듈 정리 (채택)**
  - 장점: `presentation="auto"`가 오버레이 4개 seam(`DatePicker`·`Select`·`Dialog`·`Menu`)에서 단일 트리로 터치 모바일 바텀 시트를 제공하고(시트 런타임은 터치 기기에서만 lazy import), `render` prop 호환과 함께 `react-day-picker`·`date-fns`·`vaul`·`shadcn` 등 12개 의존성을 제거한다.
  - 단점: `@ui-sdk/react`가 현재 `0.1.0-beta.24`(pre-1.0)이고 shadcn CLI `ui-add`는 더 이상 쓰지 않는다.

## 결정

1. **단일 어댑터 seam (`@jwc/ui`)**: `@ui-sdk/react`와 `@ui-sdk/core`는 `packages/ui`만 의존한다. 활성 18개 어댑터 모듈만 유지하고 미사용 35개 모듈, `use-mobile`, `stat-card`, `components.json`을 삭제한다.
2. **반응형 `presentation="auto"` 매핑**:
   - `DatePicker` (`@ui-sdk/react/date-picker`): 기본 `presentation="auto"` (데스크톱 팝오버 ↔ 터치 모바일 바텀 시트). `react-day-picker`·`date-fns` 제거.
   - `Select` / `ChoiceSelect` (`@ui-sdk/react/select`): 기본 `presentation="auto"`. 그룹(`groups`), 비활성 사유(`hint`), 크기(`size`)를 `ChoiceSelect` 한 곳으로 모아 기능 파일의 raw `Select`를 0으로 만든다.
   - `Dialog` (`@ui-sdk/react/dialog`): 기본 `presentation="auto"` (`CreateFormDialog` 적용).
   - `DropdownMenu` (`@ui-sdk/react/menu`): 기본 `presentation="auto"` (`AddFieldMenu` 적용, 항목 콜백은 `onSelect`).
   - `AlertDialog` (`@ui-sdk/react/alert-dialog`): 파괴적 확인 특성상 `@ui-sdk`가 `presentation: "dialog"`로 고정. `ConfirmDialog`를 심화해 `DeleteDialog`·`LeaveConfirm`·`SmsOffConfirm` 3곳을 통합한다.
   - `Drawer` (`@ui-sdk/react/drawer`): `AdminShell` 모바일 좌측 내비게이션에 적용(스와이프 닫기).
3. **CSS 계층과 토큰**: `packages/ui/src/styles/globals.css` 상단에 `@layer ui-sdk;`를 선언해 `@ui-sdk/core` 리셋 규칙이 Tailwind 유틸리티 아래에 놓이게 하고, 상태 변형(`data-open`, `data-selected`, `data-highlighted`, `data-sheet` 등)과 `--destructive-foreground` 토큰을 직접 정의한다.
4. **정적 검사 정상화**: `knip.config.ts`의 `packages/ui` 일괄 entry 예외와 `vite.config.ts`의 27개 shadcn 린트 예외를 제거해 `@jwc/ui`에도 동일한 품질 기준을 적용한다.

## 위험과 완화 (가정)

- **Beta 버전(`0.1.0-beta.24`) 변경 위험**: `@ui-sdk/react`는 `@jwc/ui` 한 패키지 안에만 격리하고 버전을 고정(`0.1.0-beta.24`)한다. 업그레이드 시 `@jwc/ui` 어댑터와 `@jwc/ui-patterns` 테스트·Playwright E2E로 동작을 검증한다.
- **jsdom 테스트 환경**: jsdom은 Web Animations API(`getAnimations`)와 Popover `:popover-open`이 비어 있으므로 `packages/ui-patterns/test/setup.ts`에서 테스트 환경에 한해 최소 보완한다. 실제 브라우저 동작은 `apps/web/e2e/`가 검증한다.
