# Formpass Design System (Wanted Montage v4.4.0 × `@ui-sdk/react`)

Formpass 웹 애플리케이션의 공식 디자인 시스템 명세입니다. 원티드 **Montage v4.4.0**의 시각 언어(시맨틱 토큰·타이포그래피·엘리베이션·지오메트리)를 **Tailwind v4 CSS-first**로 구현하고, 인터랙션과 접근성은 **`@ui-sdk/react`** 어댑터 위에 올려 런타임 CSS-in-JS 없이 운영합니다.

- 결정 기록: [ADR-0029](./docs/adr/0029-ui-sdk-migration-and-adaptive-presentation.md), [ADR-0030](./docs/adr/0030-montage-design-system.md)
- 라이브 카탈로그: `/design-system` (비노출·`noindex` 인터랙티브 쇼케이스)

---

## 1. 설계 원칙

1. **Zero CSS-in-JS, 단일 토큰 소스**: 모든 시맨틱 색상·반경·엘리베이션·타이포그래피는 `packages/ui/src/styles/globals.css`와 `typography.css` 한 곳에서만 정의합니다.
2. **CSP 친화적 자동 다크 모드**: JS 테마 토글 스크립트 없이 `@media (prefers-color-scheme: dark)`와 `color-scheme: light dark`로 라이트·다크를 자동 전환합니다.
3. **색만으로 구분하지 않기 (WCAG 2.2 AA)**: 본문·보조·상태 텍스트 대비 ≥ 4.5:1을 자동 테스트(`packages/ui/test/tokens.test.ts`)로 검증하며, 상태 배지와 안내는 색 + 점/아이콘 + 글자를 함께 표시합니다.
4. **적응형 프레젠테이션 (`presentation="auto"`)**: `Dialog`, `Select`, `DropdownMenu`, `DatePicker`는 데스크톱에서 팝오버/모달로, 터치 모바일에서는 바텀 시트(`data-presentation="sheet"`)로 자동 전환됩니다.
5. **도메인-UI 경계 분리**: `domain/` 계층은 Tailwind 클래스 문자열을 반환하지 않고 의미 어조(`tone: "neutral" | "positive" | "cautionary" | "negative" | "brand"`)만 전달합니다.

---

## 2. 계층 구조

| 계층                      | 패키지 / 경로                                                                 | 역할                                                                                                                            | 의존 규칙                          |
| ------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Tokens & Styles**       | `packages/ui/src/styles/globals.css`, `typography.css`, `lib/tokens.ts`       | 시맨틱 색·반경·엘리베이션·타이포 스케일·메타데이터 단일 소스                                                                    | 외부 UI 프레임워크 없음            |
| **Primitives (Adapters)** | `packages/ui/src/components/*.tsx` (`@jwc/ui/components/*`)                   | `@ui-sdk/react` 기반 18종 어댑터 + `presentation.ts`                                                                            | 앱 코드 import 금지                |
| **Patterns**              | `packages/ui-patterns/src/components/*.tsx` (`@jwc/ui-patterns/components/*`) | `Callout`, `StatusBadge`, `PageHeader`, `CountFilter`, `ChoiceSelect`, `ConfirmDialog`, `DatePicker`, `TimePicker` 등 조합 패턴 | `@jwc/ui`만 사용, 도메인 개념 금지 |
| **App Shells**            | `apps/web/src/platform/ui/*`                                                  | `PublicShell`, `AdminShell`, `AuthCard`, `NavigationProgress`, `AppIcon`                                                        | `features/*` import 금지           |

---

## 3. 시맨틱 컬러 토큰

### 3.1 바탕 · 표면 · 딤머

| 토큰                        | Tailwind 유틸리티            | Light       | Dark        | 용도                                   |
| --------------------------- | ---------------------------- | ----------- | ----------- | -------------------------------------- |
| `--background` / `--canvas` | `bg-background`, `bg-canvas` | `#f7f7f8`   | `#0f0f10`   | 앱 전체 바탕 캔버스                    |
| `--card`                    | `bg-card`                    | `#ffffff`   | `#1b1c1e`   | 기본 카드·입력 필드·사이드바 표면      |
| `--popover`                 | `bg-popover`                 | `#ffffff`   | `#212225`   | 모달·팝오버·드로어·바텀 시트 상승 표면 |
| `--raised`                  | `bg-raised`                  | `#70737c0d` | `#70737c1f` | 옅은 보조 영역·테이블 헤더·모달 푸터   |
| `--muted` / `--secondary`   | `bg-muted`, `bg-secondary`   | `#70737c14` | `#70737c38` | 보조 버튼·탭/세그먼트 트랙·호버 면     |
| `--pressed`                 | `bg-pressed`                 | `#70737c29` | `#70737c47` | 눌림(active) 상태·비활성 스위치 트랙   |
| `--dimmer`                  | `bg-dimmer`                  | `#17171985` | `#171719bd` | 모달·드로어·바텀 시트 배경 딤머        |

### 3.2 글자 위계 (Montage CoolNeutral)

| 토큰                 | Tailwind 유틸리티       | Light     | Dark      | 용도                       |
| -------------------- | ----------------------- | --------- | --------- | -------------------------- |
| `--foreground`       | `text-foreground`       | `#171719` | `#f7f7f8` | 제목·본문 기본 글자        |
| `--muted-foreground` | `text-muted-foreground` | `#5a5c63` | `#aeb0b6` | 보조 설명·라벨             |
| `--faint-foreground` | `text-faint-foreground` | `#6b6e77` | `#989ba2` | placeholder·날짜·메타 정보 |

### 3.3 반투명 선 (Line)

| 토큰              | Tailwind 유틸리티            | Light       | Dark        | 용도                           |
| ----------------- | ---------------------------- | ----------- | ----------- | ------------------------------ |
| `--rule`          | `border-rule`, `divide-rule` | `#70737c14` | `#70737c38` | 행 구분선·헤더/푸터 헤어라인   |
| `--border`        | `border-border`              | `#70737c29` | `#70737c47` | 카드·컨테이너 기본 테두리      |
| `--input`         | `border-input`               | `#70737c38` | `#70737c52` | 입력·선택·아웃라인 버튼 테두리 |
| `--border-strong` | `border-border-strong`       | `#70737c52` | `#70737c73` | 호버·강조 테두리               |

### 3.4 브랜드 & 상태 팔레트

| 역할                             | 기본 (`bg-*` / `text-*`)                 | 연한 면 (`*-soft` / `*-subtle`)                | 텍스트 (`*-ink`)                          | 테두리 (`*-line`)                              |
| -------------------------------- | ---------------------------------------- | ---------------------------------------------- | ----------------------------------------- | ---------------------------------------------- |
| **Brand / Primary**              | `#0066ff` / `#3385ff`                    | `#0066ff0d` / `#3385ff14` (`primary-subtle`)   | `#0054d1` / `#66a3ff` (`info-ink`)        | `#0066ff47` / `#3385ff5c` (`primary-line`)     |
| **Positive (성공/접수 중/납입)** | `#00bf40` / `#1ed45a`                    | `#00bf4014` / `#1ed45a1f` (`success-soft`)     | `#007a29` / `#49e57d` (`success-ink`)     | `#00bf4047` / `#1ed45a52` (`success-line`)     |
| **Cautionary (주의/마감/대기)**  | `#ff9200` / `#ffa938` (`warning-accent`) | `#ff920014` / `#ffa9381f` (`warning-soft`)     | `#a65500` / `#ffb54d` (`warning`)         | `#ff920047` / `#ffa93852` (`warning-line`)     |
| **Negative (오류/삭제)**         | `#e52222` / `#ff6363` (`destructive`)    | `#ff424214` / `#ff63631f` (`destructive-soft`) | `#d11a1a` / `#ff8282` (`destructive-ink`) | `#ff424247` / `#ff636352` (`destructive-line`) |
| **Info (안내)**                  | `#0066ff` / `#3385ff` (`info`)           | `#0066ff14` / `#3385ff1f` (`info-soft`)        | `#0054d1` / `#66a3ff` (`info-ink`)        | `#0066ff47` / `#3385ff52` (`info-line`)        |

포커스 링은 `--ring`(`#0066ff`/`#3385ff`) 테두리 + `--ring-halo`(`#0066ff1f`/`#3385ff2e`) 3px 헤일로(`focus-visible:ring-3 focus-visible:ring-ring-halo`)로 통일합니다.

---

## 4. 타이포그래피 스케일 (`Wanted Sans Variable`)

모든 텍스트 크기와 행간·자간은 `packages/ui/src/styles/typography.css`의 `@utility type-*`를 사용합니다. 임의 크기(`text-[15px]`)와 임의 자간(`tracking-[-0.02em]`)은 금지하며 `jwc/no-arbitrary-design-tokens` 린트 규칙이 강제합니다.

| 유틸리티             | 크기               | 행간              | 자간        | 주요 용도                             |
| -------------------- | ------------------ | ----------------- | ----------- | ------------------------------------- |
| `type-display2`      | `2.5rem` (40px)    | `3.25rem` (52px)  | `-0.0282em` | 데스크톱 히어로·완료 큰 제목          |
| `type-display3`      | `2.25rem` (36px)   | `3rem` (48px)     | `-0.027em`  | 대형 배너 제목                        |
| `type-title1`        | `2rem` (32px)      | `2.75rem` (44px)  | `-0.0253em` | 모바일 히어로·데스크톱 페이지 제목    |
| `type-title2`        | `1.75rem` (28px)   | `2.375rem` (38px) | `-0.0236em` | 모바일 페이지 제목·핵심 수치          |
| `type-title3`        | `1.5rem` (24px)    | `2rem` (32px)     | `-0.023em`  | 인증 카드 제목                        |
| `type-heading1`      | `1.375rem` (22px)  | `1.875rem` (30px) | `-0.0194em` | 대분류 섹션 제목                      |
| `type-heading2`      | `1.25rem` (20px)   | `1.75rem` (28px)  | `-0.012em`  | 가운데 상태 제목                      |
| `type-headline1`     | `1.125rem` (18px)  | `1.625rem` (26px) | `-0.002em`  | 카드 제목·모달/드로어 제목            |
| `type-headline2`     | `1.0625rem` (17px) | `1.5rem` (24px)   | `0em`       | 섹션 헤더·브랜드 워드마크             |
| `type-body1`         | `1rem` (16px)      | `1.5rem` (24px)   | `0.0057em`  | 기본 본문                             |
| `type-body1-reading` | `1rem` (16px)      | `1.625rem` (26px) | `0.0057em`  | 여러 줄 안내·설명 문단                |
| `type-body2`         | `0.9375rem` (15px) | `1.375rem` (22px) | `0.0096em`  | 공개 폼 입력/라벨·대형 버튼·목록 제목 |
| `type-label1`        | `0.875rem` (14px)  | `1.25rem` (20px)  | `0.0145em`  | 관리자 컨트롤·네비게이션·메뉴 항목    |
| `type-label2`        | `0.8125rem` (13px) | `1.125rem` (18px) | `0.0194em`  | 보조 메타·필드 라벨·푸터              |
| `type-caption1`      | `0.75rem` (12px)   | `1rem` (16px)     | `0.0252em`  | 배지·도움말·오류 문구·테이블 헤더     |
| `type-caption2`      | `0.6875rem` (11px) | `0.875rem` (14px) | `0.0311em`  | 단축키 배지(`kbd`)                    |

- 한국어 줄바꿈은 `word-break: keep-all; overflow-wrap: break-word;`를 전역 적용합니다.
- 금액·개수·날짜·시각에는 반드시 `tabular-nums`를 적용합니다.

---

## 5. 반경 & 엘리베이션

### 반경 (`--radius-*`)

- `rounded-sm` (`6px`): `Badge`, `StatusBadge`, 상태 칩
- `rounded-md` (`8px`): 작은 버튼(`sm`/`xs`), 캘린더 셀
- `rounded-lg` (`10px`): 기본 버튼(`default`), 메뉴 항목, 네비게이션 행
- `rounded-xl` (`12px`): `Input`, `Textarea`, `SelectTrigger`, `Button size="lg"`, `Callout`, `SegmentedControl`, `TabsList`
- `rounded-2xl` (`16px`): 콘텐츠 카드, `Section`, `EmptyState`, 팝오버(`SelectContent`, `DropdownMenuContent`, `DatePickerContent`)
- `rounded-3xl` (`20px`): `DialogContent`, `AlertDialogContent`, `AuthCard`, 모바일 바텀 시트 상단 모서리(`rounded-t-3xl`)

### 엘리베이션 (`shadow-elev-*`)

| 단계             | 용도                                                              |
| ---------------- | ----------------------------------------------------------------- |
| `shadow-elev-xs` | 세그먼트/탭 활성 알약, 스위치 썸, 호버 카드 미세 상승             |
| `shadow-elev-sm` | 인증 카드(`AuthCard`), 편집기 고정 툴바(`Toolbar`)                |
| `shadow-elev-md` | 플로팅 패널                                                       |
| `shadow-elev-lg` | `SelectContent`, `DropdownMenuContent`, `DatePickerContent`       |
| `shadow-elev-xl` | `DialogContent`, `AlertDialogContent`, `DrawerContent`, 바텀 시트 |

---

## 6. 컴포넌트 사용 규칙 (Do / Don't)

- **Do**:
  - 모든 프리미티브는 `@jwc/ui/components/<name>`에서, 조합 패턴은 `@jwc/ui-patterns/components/<name>`에서 subpath import합니다.
  - 안내·주의·오류 상자는 `Callout`, 상태 배지는 `StatusBadge`(의미 `tone`), 드롭다운은 `ChoiceSelect`, 확인 모달은 `ConfirmDialog`, 날짜/시각은 `DatePicker`/`TimePicker`/`DateTimePicker` + `DateTimeText`를 사용합니다.
  - 다른 요소(예: `<Link>`)로 버튼을 렌더링할 때는 `<Button render={<Link to="..." />}>`를 사용합니다.
- **Don't**:
  - `@ui-sdk/*`를 `apps/`나 `packages/ui-patterns/`에서 직접 import하지 않습니다.
  - `text-[15px]`, `tracking-[-0.02em]`, `bg-[#0066ff]` 같은 임의 크기·자간·하드코딩 색상을 JSX에 쓰지 않습니다.
  - `domain/` 파일에 Tailwind 클래스 문자열을 두지 않습니다.
  - 네이티브 `<input type="date">`나 날짜 문자열 `.slice()`를 쓰지 않습니다.

---

## 7. 자동 거버넌스 & 검증

| 검증 항목                                        | 위치                                                             | 명령                        |
| ------------------------------------------------ | ---------------------------------------------------------------- | --------------------------- |
| 임의 크기·자간·하드코딩 색 금지                  | `tooling/lint-plugins/jwc.ts` (`jwc/no-arbitrary-design-tokens`) | `pnpm check`                |
| 배럴·재노출 금지 & 계층 의존 방향                | `tooling/lint-plugins/jwc.ts`, `vite.config.ts`                  | `pnpm check`                |
| 토큰 CSS 일치 & WCAG 2.2 AA 대비 검증            | `packages/ui/test/tokens.test.ts`                                | `pnpm test`                 |
| 브랜드 자산·캔버스 테마색 일치                   | `apps/web/test/brand-assets.test.ts`                             | `pnpm test`                 |
| `/design-system` 쇼케이스·접근성·모바일 시트 E2E | `apps/web/e2e/design-system.spec.ts`                             | `pnpm -C apps/web test:e2e` |
