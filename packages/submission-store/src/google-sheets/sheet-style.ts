import type { FieldType } from "@jwc/form-core/definition/fields";
import type { SystemColumnKey } from "@jwc/form-core/definition/system-columns";
import type { CellValueKind, SheetPart } from "@jwc/form-core/field-types/spec";
import type { SheetColumn } from "@jwc/form-core/sheet/columns";

/**
 * 응답 탭의 Google 표시 정보 표. 응답은 시트의 "표"(데이터 테이블)로 만들고, 표의 색·열 타입·서식·너비를 여기서 정한다.
 * 무엇을 쓰는지(값 종류, 선택지)는 form-core가 정하고, 여기는 어떻게 보이는지만 정한다.
 */

interface Rgb {
	red: number;
	green: number;
	blue: number;
}

/** 0–255 → Sheets API의 0–1 색 */
function rgb(red: number, green: number, blue: number): Rgb {
	const MAX = 255;
	return { red: red / MAX, green: green / MAX, blue: blue / MAX };
}

export const SHEET_COLORS = {
	/** 표 머리글 #356854 */
	header: rgb(53, 104, 84),
	headerText: rgb(255, 255, 255),
	/** 표 본문 줄무늬 #FFFFFF / #F6F8F9 */
	firstBand: rgb(255, 255, 255),
	secondBand: rgb(246, 248, 249),
	/** 회비 면제(VIP) 행의 첫 번째 컬럼(A열) 강조 색: #FEF3C7 바탕 / #92400E 굵은 글자 */
	exemptionHighlight: rgb(254, 243, 199),
	exemptionHighlightText: rgb(146, 64, 14),
} as const;

/** 시트 "표"의 열 타입 (Sheets API ColumnType 중 이 앱이 쓰는 것) */
export type TableColumnType =
	| "TEXT"
	| "DOUBLE"
	| "DATE"
	| "TIME"
	| "DATE_TIME"
	| "DROPDOWN";

/** 값 종류 → 표 열 타입. 선택지가 있는 열은 값 종류와 관계없이 DROPDOWN이다 */
export const TABLE_COLUMN_TYPES: Record<CellValueKind, TableColumnType> = {
	text: "TEXT",
	number: "DOUBLE",
	date: "DATE",
	time: "TIME",
	datetime: "DATE_TIME",
};

/** 스프레드시트 숫자 서식 */
export type NumberFormat =
	| { type: "DATE" | "TIME" | "DATE_TIME"; pattern: string }
	| { type: "TEXT" };

interface ValueFormat {
	/** null이면 서식을 걸지 않는다 (시트 기본값) */
	numberFormat: NumberFormat | null;
	/**
	 * 기존 열에도 다시 걸지. 일련번호로 쓰는 날짜·시간은 서식이 없으면 숫자로 보이므로 항상 건다.
	 * 그 밖의 서식은 새 열에만 건다 (운영자가 바꾼 서식을 덮지 않는다).
	 */
	reapply: boolean;
}

/** 값 종류별 열 서식. 글자 칸은 TEXT로 두어 운영자 입력("3/5", "010…")이 날짜·숫자로 바뀌지 않게 한다 */
export const VALUE_FORMATS: Record<CellValueKind, ValueFormat> = {
	text: { numberFormat: { type: "TEXT" }, reapply: false },
	number: { numberFormat: null, reapply: false },
	date: {
		numberFormat: { type: "DATE", pattern: "yyyy년 mm월 dd일" },
		reapply: true,
	},
	time: {
		numberFormat: { type: "TIME", pattern: "am/pm h:mm" },
		reapply: true,
	},
	datetime: {
		numberFormat: { type: "DATE_TIME", pattern: "yyyy년 mm월 dd일 am/pm h:mm" },
		reapply: true,
	},
};

/** 열 종류별 기본 최소 너비(px) */
const SYSTEM_WIDTHS: Record<SystemColumnKey, number> = {
	id: 115,
	submittedAt: 200,
	paid: 104,
};

const FIELD_COLUMN_STYLES: Record<FieldType, { width: number; wrap: boolean }> =
	{
		short_text: { width: 160, wrap: true },
		long_text: { width: 340, wrap: true },
		number: { width: 100, wrap: false },
		phone: { width: 140, wrap: false },
		email: { width: 220, wrap: false },
		single_choice: { width: 120, wrap: false },
		multi_choice: { width: 240, wrap: true },
		boolean: { width: 110, wrap: false },
		date: { width: 160, wrap: false },
		time: { width: 120, wrap: false },
		datetime: { width: 240, wrap: false },
		rating: { width: 90, wrap: false },
		statement: { width: 120, wrap: false },
	};

/** 일시 답변을 나눈 열(날짜·시간)의 너비 */
const PART_WIDTHS: Record<SheetPart, number> = {
	date: 160,
	time: 120,
};

const MAX_COLUMN_WIDTH = 380;
const MAX_DROPDOWN_WIDTH = 260;
const MAX_SHORT_TEXT_WIDTH = 260;
const MAX_MULTI_CHOICE_WIDTH = 320;
const HEADER_PADDING = 46;
const DROPDOWN_PADDING = 52;
const TEXT_PADDING = 28;
const WIDE_CHAR_PX = 13;
const NARROW_CHAR_PX = 8;
const ASCII_LIMIT = 0x7f;
const BMP_LIMIT = 0xff_ff;
const NEWLINE_CODE = 0x0a;

function estimateTextWidth(text: string): number {
	let max = 0;
	let lineWidth = 0;
	for (let i = 0; i < text.length; i += 1) {
		const code = text.codePointAt(i) ?? 0;
		if (code > BMP_LIMIT) {
			i += 1;
		}
		if (code === NEWLINE_CODE) {
			if (lineWidth > max) {
				max = lineWidth;
			}
			lineWidth = 0;
		} else {
			lineWidth += code > ASCII_LIMIT ? WIDE_CHAR_PX : NARROW_CHAR_PX;
		}
	}
	return lineWidth > max ? lineWidth : max;
}

function maxTextWidth(texts: readonly string[]): number {
	let max = 0;
	for (const text of texts) {
		const width = estimateTextWidth(text);
		if (width > max) {
			max = width;
		}
	}
	return max;
}

function fieldContentWidth(
	column: Extract<SheetColumn, { kind: "field" }>,
): number {
	if (column.part !== "whole") {
		return PART_WIDTHS[column.part];
	}
	const { field } = column;
	const base = FIELD_COLUMN_STYLES[field.type].width;
	if (field.type === "boolean") {
		const longest = maxTextWidth([
			field.trueLabel ?? "예",
			field.falseLabel ?? "아니요",
		]);
		return Math.min(
			MAX_DROPDOWN_WIDTH,
			Math.max(base, longest + DROPDOWN_PADDING),
		);
	}
	if (field.type === "single_choice") {
		const longest = maxTextWidth(field.options.map((opt) => opt.label));
		return Math.min(
			MAX_DROPDOWN_WIDTH,
			Math.max(base, longest + DROPDOWN_PADDING),
		);
	}
	if (field.type === "multi_choice") {
		const pair = field.options
			.slice(0, 2)
			.map((opt) => opt.label)
			.join(", ");
		return Math.min(
			MAX_MULTI_CHOICE_WIDTH,
			Math.max(base, estimateTextWidth(pair) + TEXT_PADDING),
		);
	}
	if (field.type === "short_text" && field.placeholder) {
		return Math.min(
			MAX_SHORT_TEXT_WIDTH,
			Math.max(base, estimateTextWidth(field.placeholder) + TEXT_PADDING),
		);
	}
	return base;
}

export function shouldWrapColumn(column: SheetColumn): boolean {
	return (
		column.kind === "field" &&
		column.part === "whole" &&
		FIELD_COLUMN_STYLES[column.field.type].wrap
	);
}

function updateRowWidths(
	row: readonly (string | number | boolean | null)[],
	widths: Int32Array,
	cap: number,
): void {
	const limit = Math.min(row.length, widths.length);
	for (let col = 0; col < limit; col += 1) {
		const prev = widths[col] ?? 0;
		const cell = row[col];
		if (prev >= cap || typeof cell !== "string" || cell.length === 0) {
			continue;
		}
		const w = estimateTextWidth(cell);
		if (w > prev) {
			widths[col] = w;
		}
	}
}

/** 본문 행을 단일 행 우선 패스로 훑어 열별 최대 텍스트 너비(px) 배열을 만든다 */
export function computeSampleColumnWidths(
	rows: readonly (readonly (string | number | boolean | null)[])[] | undefined,
	columnCount: number,
): Int32Array {
	const widths = new Int32Array(columnCount);
	if (!rows || rows.length === 0) {
		return widths;
	}
	const cap = MAX_COLUMN_WIDTH - TEXT_PADDING;
	for (const row of rows) {
		updateRowWidths(row, widths, cap);
	}
	return widths;
}

export function columnWidthOf(
	column: SheetColumn,
	sampleTextWidth = 0,
): number {
	const base =
		column.kind === "system"
			? SYSTEM_WIDTHS[column.key]
			: fieldContentWidth(column);
	const headerMin = estimateTextWidth(column.header) + HEADER_PADDING;
	const sampleMin = sampleTextWidth > 0 ? sampleTextWidth + TEXT_PADDING : 0;
	return Math.min(MAX_COLUMN_WIDTH, Math.max(base, headerMin, sampleMin));
}
