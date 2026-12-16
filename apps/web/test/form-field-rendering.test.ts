// @vitest-environment jsdom
import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { BoundFieldView } from "@jwc/ui-patterns/form/field-view";
import { act, createElement, memo, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import {
	clearDraft,
	setDraftAnswer,
	useDraft,
} from "../src/features/form-engine/store";

const renderField = vi.fn<(id: string) => void>();

const SLUG = "render-test";
const fields: FieldDef[] = Array.from({ length: 200 }, (_, index) => ({
	id: `question_${index}`,
	type: "short_text",
	label: `질문 ${index}`,
	required: false,
	maxLength: 200,
}));

const TrackedField = memo(function TrackedFieldView({
	field,
	value,
	onSetAnswer,
}: {
	field: FieldDef;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	value: AnswerValue | undefined;
}) {
	renderField(field.id);
	return createElement(BoundFieldView, {
		error: undefined,
		field,
		onSetAnswer,
		value,
	});
});

function Questions() {
	const answers = useDraft(SLUG);
	const handleSetAnswer = useCallback(
		(fieldId: string, value: AnswerValue | undefined) =>
			setDraftAnswer(SLUG, fieldId, value),
		[],
	);
	return createElement(
		"div",
		{ "data-answered": Object.keys(answers).length },
		fields.map((field) =>
			createElement(TrackedField, {
				field,
				key: field.id,
				onSetAnswer: handleSetAnswer,
				value: answers[field.id],
			}),
		),
	);
}

async function flush(run: () => void) {
	await act(async () => {
		run();
		await Promise.resolve();
	});
}

describe("공개 폼 질문 렌더링 (TanStack Store + @jwc/ui-patterns)", () => {
	let root: ReturnType<typeof createRoot>;
	let container: HTMLDivElement;
	beforeEach(async () => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		clearDraft(SLUG);
		container = document.createElement("div");
		root = createRoot(container);
		await flush(() => root.render(createElement(Questions)));
		renderField.mockClear();
	});
	afterEach(async () => {
		await flush(() => root.unmount());
		clearDraft(SLUG);
		vi.unstubAllGlobals();
	});

	it("한 답변을 바꿔도 독립적인 다른 질문은 다시 그리지 않는다", async () => {
		await flush(() => setDraftAnswer(SLUG, "question_0", "수정"));
		expect(container.querySelector("input")?.value).toBe("수정");
		expect(container.querySelectorAll("input")).toHaveLength(200);
		expect(
			container.querySelector<HTMLDivElement>("[data-answered]")?.dataset
				.answered,
		).toBe("1");
		expect(renderField).toHaveBeenCalledExactlyOnceWith("question_0");
	});
});
