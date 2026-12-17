import { describe, expect, it } from "vite-plus/test";

import type { Answers } from "../src/answers/value";
import { parseFormDefinition } from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import { formLayout } from "../src/definition/layout";
import {
	firstPageId,
	nextStep as nextStepOf,
	previousPageId as previousPageIdOf,
	resolveVisibility,
} from "../src/logic/visibility";
import type { PageStep } from "../src/logic/visibility";
import { retreat, validRetreatAnswers } from "./fixtures";

function withConditionalPage(): FormDefinition {
	const base = retreat();
	const parsed = parseFormDefinition({
		...base,
		pages: base.pages.map((page) =>
			page.id === "support"
				? {
						...page,
						showIf: { op: "equals", fieldId: "department", value: "youth1" },
					}
				: page,
		),
	});
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	return parsed.definition;
}

function nextStep(
	definition: FormDefinition,
	answers: Answers,
	pageId: string,
) {
	const layout = formLayout(definition);
	return nextStepOf(layout, resolveVisibility(layout, answers), pageId);
}

function previousPageId(
	definition: FormDefinition,
	answers: Answers,
	step: PageStep,
) {
	const layout = formLayout(definition);
	return previousPageIdOf(layout, resolveVisibility(layout, answers), step);
}

describe("페이지 이동", () => {
	it("첫 페이지 → 다음 → 마지막 다음은 review", () => {
		const definition = retreat();
		expect(firstPageId(formLayout(definition))).toBe("personal");
		expect(nextStep(definition, validRetreatAnswers, "personal")).toStrictEqual(
			{
				kind: "page",
				pageId: "attendance",
			},
		);
		expect(nextStep(definition, validRetreatAnswers, "support")).toStrictEqual({
			kind: "review",
		});
	});

	it("조건부 페이지가 숨겨지면 건너뛴다", () => {
		const definition = withConditionalPage();
		const answers = { ...validRetreatAnswers, department: "youth2" };
		expect(nextStep(definition, answers, "attendance")).toStrictEqual({
			kind: "review",
		});
		expect(previousPageId(definition, answers, { kind: "review" })).toBe(
			"attendance",
		);
	});

	it("첫 페이지는 빈 답으로 판정한 표시 규칙을 따른다 (조건이 있어도 빈 답에서 보이면 첫 페이지)", () => {
		const base = retreat();
		const [first, second] = base.pages;
		if (!(first && second)) {
			throw new Error("fixture pages");
		}
		const definition: FormDefinition = {
			...base,
			pages: [
				{
					...first,
					showIf: {
						op: "not",
						condition: { op: "answered", fieldId: "department" },
					},
				},
				second,
			],
		};
		expect(firstPageId(formLayout(definition))).toBe(first.id);
	});

	it("첫 페이지의 이전은 null", () => {
		expect(
			previousPageId(retreat(), {}, { kind: "page", pageId: "personal" }),
		).toBeNull();
	});
});
