/**
 * Formpass × Wanted Montage v4.4.0 타이포그래피·엘리베이션·반경 토큰 메타데이터.
 * packages/ui/src/styles/globals.css · typography.css와 정확히 일치해야 한다.
 */

export interface TypographyTokenSpec {
	className: string;
	fontSize: string;
	letterSpacing: string;
	lineHeight: string;
	name: string;
	sample: string;
}

export const TYPOGRAPHY_TOKENS: readonly TypographyTokenSpec[] = [
	{
		name: "Display 2",
		className: "type-display2",
		fontSize: "2.5rem",
		lineHeight: "3.25rem",
		letterSpacing: "-0.0282em",
		sample: "신청은 여기에서",
	},
	{
		name: "Title 1",
		className: "type-title1",
		fontSize: "2rem",
		lineHeight: "2.75rem",
		letterSpacing: "-0.0253em",
		sample: "접수 중인 신청서",
	},
	{
		name: "Title 2",
		className: "type-title2",
		fontSize: "1.75rem",
		lineHeight: "2.375rem",
		letterSpacing: "-0.0236em",
		sample: "신청 내역 확인",
	},
	{
		name: "Title 3",
		className: "type-title3",
		fontSize: "1.5rem",
		lineHeight: "2rem",
		letterSpacing: "-0.023em",
		sample: "관리자 로그인",
	},
	{
		name: "Heading 1",
		className: "type-heading1",
		fontSize: "1.375rem",
		lineHeight: "1.875rem",
		letterSpacing: "-0.0194em",
		sample: "폼 기본 정보 설정",
	},
	{
		name: "Headline 1",
		className: "type-headline1",
		fontSize: "1.125rem",
		lineHeight: "1.625rem",
		letterSpacing: "-0.002em",
		sample: "2026 여름 수련회 참가 신청서",
	},
	{
		name: "Headline 2",
		className: "type-headline2",
		fontSize: "1.0625rem",
		lineHeight: "1.5rem",
		letterSpacing: "0em",
		sample: "회비 납입 현황",
	},
	{
		name: "Body 1 Reading",
		className: "type-body1-reading",
		fontSize: "1rem",
		lineHeight: "1.625rem",
		letterSpacing: "0.0057em",
		sample:
			"접수 중인 신청서를 골라 신청하세요. 신청 내역과 안내는 문자로 보내드립니다.",
	},
	{
		name: "Body 2",
		className: "type-body2",
		fontSize: "0.9375rem",
		lineHeight: "1.375rem",
		letterSpacing: "0.0096em",
		sample: "참가자 이름, 연락처, 숙박 형태를 입력해 주세요.",
	},
	{
		name: "Label 1",
		className: "type-label1",
		fontSize: "0.875rem",
		lineHeight: "1.25rem",
		letterSpacing: "0.0145em",
		sample: "초안 저장 · 발행 가능 · 신청서 목록",
	},
	{
		name: "Label 2",
		className: "type-label2",
		fontSize: "0.8125rem",
		lineHeight: "1.125rem",
		letterSpacing: "0.0194em",
		sample: "마지막 수정 2026.12.03 22:30",
	},
	{
		name: "Caption 1",
		className: "type-caption1",
		fontSize: "0.75rem",
		lineHeight: "1rem",
		letterSpacing: "0.0252em",
		sample: "접수 중 · 입금 확인 · 필수 입력 항목입니다",
	},
];

export const ELEVATION_TOKENS = [
	{
		token: "--shadow-elev-xs",
		className: "shadow-elev-xs",
		label: "XS",
		usage: "탭/세그먼트 활성 알약 · 스위치 썸",
	},
	{
		token: "--shadow-elev-sm",
		className: "shadow-elev-sm",
		label: "SM",
		usage: "인증 카드 · 편집기 고정 툴바",
	},
	{
		token: "--shadow-elev-md",
		className: "shadow-elev-md",
		label: "MD",
		usage: "플로팅 패널",
	},
	{
		token: "--shadow-elev-lg",
		className: "shadow-elev-lg",
		label: "LG",
		usage: "Select · DropdownMenu · DatePicker 팝오버",
	},
	{
		token: "--shadow-elev-xl",
		className: "shadow-elev-xl",
		label: "XL",
		usage: "Dialog · AlertDialog · Drawer · 바텀 시트",
	},
] as const;

export const RADIUS_TOKENS = [
	{
		token: "--radius-sm",
		className: "rounded-sm",
		value: "0.375rem",
		px: "6px",
		usage: "StatusBadge · Badge",
	},
	{
		token: "--radius-md",
		className: "rounded-md",
		value: "0.5rem",
		px: "8px",
		usage: "소형 버튼 · 캘린더 셀",
	},
	{
		token: "--radius-lg",
		className: "rounded-lg",
		value: "0.625rem",
		px: "10px",
		usage: "기본 버튼 · 메뉴 항목",
	},
	{
		token: "--radius-xl",
		className: "rounded-xl",
		value: "0.75rem",
		px: "12px",
		usage: "Input · Select · Callout · 대형 버튼",
	},
	{
		token: "--radius-2xl",
		className: "rounded-2xl",
		value: "1rem",
		px: "16px",
		usage: "카드 · 섹션 · 팝오버",
	},
	{
		token: "--radius-3xl",
		className: "rounded-3xl",
		value: "1.25rem",
		px: "20px",
		usage: "모달 · 인증 카드 · 바텀 시트",
	},
] as const;
