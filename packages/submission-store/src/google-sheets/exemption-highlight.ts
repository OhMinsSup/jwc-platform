import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { columnHeaderOf } from "@jwc/form-core/definition/fields";
import type { ConditionalFormatInfo } from "@jwc/google/sheet-info";
import { columnLetter } from "@jwc/google/sheets-client";

/**
 * 회비 면제(VIP) 행의 첫 번째 컬럼(A열) 강조 조건부 서식 계획 (순수 함수).
 * - 시트 헤더에서 면제 질문의 실제 열 위치를 찾으므로 운영자가 열 순서를 바꿔도 정확히 참조한다.
 * - 이미 같은 규칙이 있으면 유지(중복 생성 방지), 열 이동으로 수식만 바뀌었으면 제자리 갱신한다.
 * - 운영자가 직접 만든 다른 조건부 서식 규칙은 건드리지 않는다.
 */

export type ExemptionHighlightPlan =
	| { action: "add"; formula: string }
	| { action: "update"; index: number; formula: string }
	| { action: "keep" }
	| { action: "none" };

const COLUMN_FORMULA_PREFIX = /^\$[A-Z]+2=/u;

/** 수식 문자열 리터럴 안의 큰따옴표 이스케이프 */
function quoteFormulaString(value: string): string {
	return `"${value.replaceAll('"', '""')}"`;
}

/** A열 데이터 행(2행~끝)에만 걸린 CUSTOM_FORMULA 규칙인지 */
function isFirstColumnDataRule(rule: ConditionalFormatInfo): boolean {
	if (rule.conditionType !== "CUSTOM_FORMULA" || rule.ranges.length !== 1) {
		return false;
	}
	const [span] = rule.ranges;
	return (
		span !== undefined &&
		span.startRowIndex === 1 &&
		span.endRowIndex === undefined &&
		span.startColumnIndex === 0 &&
		span.endColumnIndex === 1
	);
}

/** 열 위치만 달라진 같은 면제 라벨 수식인지 (예: =$C2="예" → =$E2="예") */
function matchesMovedExemptionRule(
	formula: string | undefined,
	quotedLabel: string,
): boolean {
	if (!formula?.startsWith("=")) {
		return false;
	}
	const body = formula.slice(1);
	return COLUMN_FORMULA_PREFIX.test(body) && body.endsWith(`=${quotedLabel}`);
}

export function planExemptionHighlight(
	definition: FormDefinition,
	headers: readonly string[],
	existingRules: readonly ConditionalFormatInfo[],
): ExemptionHighlightPlan {
	const exemption = definition.payment?.exemption;
	if (!exemption) {
		return { action: "none" };
	}
	const field = definition.fields.find((f) => f.id === exemption.fieldId);
	if (field?.type !== "boolean") {
		return { action: "none" };
	}
	const colIndex = headers.indexOf(columnHeaderOf(field));
	if (colIndex === -1) {
		return { action: "none" };
	}
	const quoted = quoteFormulaString(field.trueLabel);
	const formula = `=$${columnLetter(colIndex + 1)}2=${quoted}`;
	if (
		existingRules.some(
			(rule) => isFirstColumnDataRule(rule) && rule.formula === formula,
		)
	) {
		return { action: "keep" };
	}
	const movedIndex = existingRules.findIndex(
		(rule) =>
			isFirstColumnDataRule(rule) &&
			matchesMovedExemptionRule(rule.formula, quoted),
	);
	if (movedIndex !== -1) {
		return { action: "update", index: movedIndex, formula };
	}
	return { action: "add", formula };
}
