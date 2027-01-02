import { z } from "zod";

import type { ChoiceField, FieldOf } from "../definition/fields";
import type { FieldTypeSpec } from "./spec";

/** 시트에는 사람이 읽는 label을 쓰고, 값은 value로 저장한다 */
function labelOf(field: ChoiceField, value: string): string {
	return field.options.find((option) => option.value === value)?.label ?? value;
}

/** label 또는 value 어느 쪽이 와도 value로 복원 */
function valueFromLabel(field: ChoiceField, text: string): string {
	const trimmed = text.trim();
	const match = field.options.find(
		(option) => option.label === trimmed || option.value === trimmed,
	);
	return match?.value ?? trimmed;
}

const MULTI_SEPARATOR = ", ";

/** 쉼표로 이은 이름들을 나눈다. 쉼표가 든 이름은 통째로 알아보고, 모르는 글자는 쉼표까지 읽는다 */
function splitLabels(field: ChoiceField, text: string): string[] {
	const labels = field.options
		.map(({ label }) => label.trim())
		.toSorted((a, b) => b.length - a.length);
	const parts: string[] = [];
	let rest = text.trim();
	while (rest !== "") {
		const head = rest;
		const part =
			labels.find((label) => head === label || head.startsWith(`${label},`)) ??
			head.slice(0, `${head},`.indexOf(","));
		parts.push(part.trim());
		rest = head.slice(part.length + 1).trim();
	}
	return parts.filter(Boolean);
}

/** 선택지 값 목록. 1개 이상임은 정의 스키마(options.min(1))가 보장한다 */
function optionValues(field: ChoiceField): string[] {
	return field.options.map((option) => option.value);
}

export const singleChoiceSpec: FieldTypeSpec<FieldOf<"single_choice">> = {
	valueSchema: (field) => z.enum(optionValues(field), "목록에서 선택해주세요"),
	format: (field, value) => labelOf(field, String(value)),
	fromText: valueFromLabel,
	sheet: {
		value: "text",
		choices: (field) => field.options.map((option) => option.label),
	},
};

export const multiChoiceSpec: FieldTypeSpec<FieldOf<"multi_choice">> = {
	valueSchema: (field) => {
		let schema = z.array(z.enum(optionValues(field), "목록에서 선택해주세요"));
		if (field.minSelect !== undefined) {
			schema = schema.min(
				field.minSelect,
				`${field.minSelect}개 이상 선택해주세요`,
			);
		}
		if (field.maxSelect !== undefined) {
			schema = schema.max(
				field.maxSelect,
				`${field.maxSelect}개 이하로 선택해주세요`,
			);
		}
		return schema.transform((values) => [...new Set(values)]);
	},
	format: (field, value) =>
		(Array.isArray(value) ? value : [String(value)])
			.map((item) => labelOf(field, item))
			.join(MULTI_SEPARATOR),
	fromText: (field, text) =>
		splitLabels(field, text).map((part) => valueFromLabel(field, part)),
	// 여러 개를 고르므로 드롭다운(값 하나)을 걸지 않는다
	sheet: { value: "text" },
};

export const booleanSpec: FieldTypeSpec<FieldOf<"boolean">> = {
	valueSchema: () => z.boolean("예/아니오 중 선택해주세요"),
	format: (field, value) =>
		value === true ? field.trueLabel : field.falseLabel,
	fromText: (field, text) => {
		const trimmed = text.trim();
		if (trimmed === field.trueLabel || trimmed.toUpperCase() === "TRUE") {
			return true;
		}
		if (trimmed === field.falseLabel || trimmed.toUpperCase() === "FALSE") {
			return false;
		}
		return trimmed;
	},
	sheet: {
		value: "text",
		choices: (field) => [field.trueLabel, field.falseLabel],
	},
};

export const ratingSpec: FieldTypeSpec<FieldOf<"rating">> = {
	valueSchema: (field) =>
		z
			.number("점수를 선택해주세요")
			.int()
			.min(1, "점수를 선택해주세요")
			.max(field.scale, `${field.scale}점 이하로 선택해주세요`),
	format: (field, value) => `${String(value)}/${field.scale}`,
	// oxlint-disable-next-line unicorn/prefer-number-coercion -- 시트 셀은 "3/5" 형식이라 앞쪽 정수만 읽는 parseInt가 필요하다 (Number는 NaN)
	fromText: (_field, text) => Number.parseInt(text, 10),
	sheet: { value: "text" },
};
