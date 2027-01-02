import { describe, expect, it } from "vite-plus/test";

import {
	parseFormDefinition,
	parseStoredFormDefinition,
} from "../src/definition/definition";
import type { FieldOf } from "../src/definition/fields";
import {
	fieldValueFromText,
	formatFieldValue,
} from "../src/field-types/values";
import { retreat } from "./fixtures";

const GOODS: FieldOf<"multi_choice"> = {
	id: "goods",
	label: "기념품",
	options: [
		{ label: "티셔츠", value: "shirt" },
		{ label: "티셔츠 (10,000원)", value: "shirt_paid" },
		{ label: "컵, 접시", value: "cup" },
		{ label: "컵", value: "mug" },
	],
	required: false,
	type: "multi_choice",
};

function withField(field: unknown) {
	const definition = retreat();
	return {
		...definition,
		fields: [...definition.fields, field],
		pages: definition.pages.map((page, index) =>
			index === 0 ? { ...page, fieldIds: [...page.fieldIds, "goods"] } : page,
		),
	};
}

describe("복수 선택을 시트에 적고 되읽기", () => {
	it("이름에 쉼표가 있어도 고른 값이 그대로 돌아온다", () => {
		const picked = ["cup", "shirt_paid", "mug", "shirt"];
		const text = formatFieldValue(GOODS, picked);
		expect(text).toBe("컵, 접시, 티셔츠 (10,000원), 컵, 티셔츠");
		expect(fieldValueFromText(GOODS, text)).toStrictEqual(picked);
	});

	it("손으로 적은 띄어쓰기와 빈 칸은 너그럽게, 모르는 이름은 그대로 읽는다", () => {
		expect(fieldValueFromText(GOODS, " 컵,티셔츠 , ,양말")).toStrictEqual([
			"mug",
			"shirt",
			"양말",
		]);
		expect(fieldValueFromText(GOODS, "")).toStrictEqual([]);
	});
});

describe("겹치는 선택지 이름", () => {
	const twins = withField({
		...GOODS,
		options: [
			{ label: "컵", value: "a" },
			{ label: "컵 ", value: "b" },
		],
	});

	it("편집·발행에서는 막고, 이미 발행된 정의는 읽는다", () => {
		const parsed = parseFormDefinition(twins);
		expect(parsed.ok ? [] : parsed.issues).toMatchObject([
			{ message: "선택지 이름이 겹칩니다" },
		]);
		expect(parseStoredFormDefinition(twins).ok).toBe(true);
	});

	it("예·아니오의 두 이름도 달라야 한다", () => {
		const same = withField({
			falseLabel: "네",
			id: "goods",
			label: "기념품",
			required: false,
			trueLabel: "네",
			type: "boolean",
		});
		expect(parseFormDefinition(same).ok).toBe(false);
	});
});
