/**
 * Formpass × Wanted Montage v4.4.0 시맨틱 컬러 토큰 메타데이터.
 * packages/ui/src/styles/globals.css와 정확히 일치해야 하며
 * packages/ui/test/tokens.test.ts가 CSS 일치 및 WCAG 2.2 AA 대비를 자동 검증한다.
 */

export interface ColorTokenSpec {
	dark: string;
	label: string;
	light: string;
	swatchClass: string;
	usage: string;
	variable: string;
}

export interface ColorTokenGroup {
	id: string;
	title: string;
	tokens: readonly ColorTokenSpec[];
}

export const COLOR_TOKEN_GROUPS: readonly ColorTokenGroup[] = [
	{
		id: "surfaces",
		title: "바탕 · 표면 · 딤머",
		tokens: [
			{
				variable: "--background",
				label: "Canvas",
				light: "#f7f7f8",
				dark: "#0f0f10",
				swatchClass: "bg-background",
				usage: "앱 기본 바탕 캔버스",
			},
			{
				variable: "--card",
				label: "Card Surface",
				light: "#ffffff",
				dark: "#1b1c1e",
				swatchClass: "bg-card",
				usage: "카드·입력 필드·사이드바 표면",
			},
			{
				variable: "--popover",
				label: "Elevated Surface",
				light: "#ffffff",
				dark: "#212225",
				swatchClass: "bg-popover",
				usage: "모달·팝오버·드로어·바텀 시트",
			},
			{
				variable: "--raised",
				label: "Subtle Surface",
				light: "#70737c0d",
				dark: "#70737c1f",
				swatchClass: "bg-raised",
				usage: "보조 영역·테이블 헤더·모달 푸터",
			},
			{
				variable: "--muted",
				label: "Secondary Fill",
				light: "#70737c14",
				dark: "#70737c38",
				swatchClass: "bg-muted",
				usage: "보조 버튼·탭 트랙·호버 배경",
			},
			{
				variable: "--pressed",
				label: "Strong Fill",
				light: "#70737c29",
				dark: "#70737c47",
				swatchClass: "bg-pressed",
				usage: "눌림 상태·비활성 스위치 트랙",
			},
			{
				variable: "--dimmer",
				label: "Dimmer",
				light: "#17171985",
				dark: "#171719bd",
				swatchClass: "bg-dimmer",
				usage: "오버레이·바텀 시트 배경 가림막",
			},
		],
	},
	{
		id: "labels",
		title: "글자 위계 (CoolNeutral)",
		tokens: [
			{
				variable: "--foreground",
				label: "Label Primary",
				light: "#171719",
				dark: "#f7f7f8",
				swatchClass: "bg-foreground",
				usage: "제목·본문 기본 글자",
			},
			{
				variable: "--muted-foreground",
				label: "Label Secondary",
				light: "#5a5c63",
				dark: "#aeb0b6",
				swatchClass: "bg-muted-foreground",
				usage: "보조 설명·필드 라벨",
			},
			{
				variable: "--faint-foreground",
				label: "Label Assistive",
				light: "#6b6e77",
				dark: "#989ba2",
				swatchClass: "bg-faint-foreground",
				usage: "placeholder·날짜·메타 정보",
			},
		],
	},
	{
		id: "lines",
		title: "반투명 선 (Line)",
		tokens: [
			{
				variable: "--rule",
				label: "Line Hairline",
				light: "#70737c14",
				dark: "#70737c38",
				swatchClass: "bg-rule",
				usage: "행 구분선·헤더/푸터 경계",
			},
			{
				variable: "--border",
				label: "Line Container",
				light: "#70737c29",
				dark: "#70737c47",
				swatchClass: "bg-border",
				usage: "카드·섹션 기본 테두리",
			},
			{
				variable: "--input",
				label: "Line Interactive",
				light: "#70737c38",
				dark: "#70737c52",
				swatchClass: "bg-input",
				usage: "입력·선택·아웃라인 버튼 테두리",
			},
			{
				variable: "--border-strong",
				label: "Line Strong",
				light: "#70737c52",
				dark: "#70737c73",
				swatchClass: "bg-border-strong",
				usage: "호버·강조 테두리",
			},
		],
	},
	{
		id: "brand",
		title: "브랜드 강조 (Montage Blue)",
		tokens: [
			{
				variable: "--primary",
				label: "Primary",
				light: "#0066ff",
				dark: "#3385ff",
				swatchClass: "bg-primary",
				usage: "주 동작 버튼·활성 선택·진행 표시",
			},
			{
				variable: "--primary-strong",
				label: "Primary Strong",
				light: "#005eeb",
				dark: "#1a75ff",
				swatchClass: "bg-primary-strong",
				usage: "주 버튼 호버 상태",
			},
			{
				variable: "--primary-heavy",
				label: "Primary Heavy",
				light: "#0054d1",
				dark: "#0066ff",
				swatchClass: "bg-primary-heavy",
				usage: "주 버튼 눌림 상태",
			},
			{
				variable: "--primary-subtle",
				label: "Primary Subtle",
				light: "#0066ff0d",
				dark: "#3385ff14",
				swatchClass: "bg-primary-subtle",
				usage: "활성 메뉴·선택 카드 연한 면",
			},
			{
				variable: "--ring-halo",
				label: "Focus Halo",
				light: "#0066ff1f",
				dark: "#3385ff2e",
				swatchClass: "bg-ring-halo",
				usage: "키보드 포커스 3px 외부 헤일로",
			},
		],
	},
	{
		id: "status",
		title: "상태 팔레트 (Positive · Cautionary · Negative · Info)",
		tokens: [
			{
				variable: "--success",
				label: "Positive",
				light: "#00bf40",
				dark: "#1ed45a",
				swatchClass: "bg-success",
				usage: "접수 중·납입 확인 아이콘/점",
			},
			{
				variable: "--success-soft",
				label: "Positive Soft",
				light: "#00bf4014",
				dark: "#1ed45a1f",
				swatchClass: "bg-success-soft",
				usage: "성공 배지·Callout 배경",
			},
			{
				variable: "--warning-accent",
				label: "Cautionary",
				light: "#ff9200",
				dark: "#ffa938",
				swatchClass: "bg-warning-accent",
				usage: "마감·입금 대기 아이콘/점",
			},
			{
				variable: "--warning-soft",
				label: "Cautionary Soft",
				light: "#ff920014",
				dark: "#ffa9381f",
				swatchClass: "bg-warning-soft",
				usage: "주의 배지·Callout 배경",
			},
			{
				variable: "--destructive",
				label: "Negative",
				light: "#e52222",
				dark: "#ff6363",
				swatchClass: "bg-destructive",
				usage: "오류·위험 아이콘/테두리",
			},
			{
				variable: "--destructive-soft",
				label: "Negative Soft",
				light: "#ff424214",
				dark: "#ff63631f",
				swatchClass: "bg-destructive-soft",
				usage: "오류 배지·삭제 버튼·Callout 배경",
			},
			{
				variable: "--info-soft",
				label: "Info Soft",
				light: "#0066ff14",
				dark: "#3385ff1f",
				swatchClass: "bg-info-soft",
				usage: "정보 배지·Callout 배경",
			},
		],
	},
];
