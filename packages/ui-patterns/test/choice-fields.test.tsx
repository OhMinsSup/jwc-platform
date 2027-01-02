import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldOf } from "@jwc/form-core/definition/fields";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToReadableStream } from "react-dom/server.browser";
import { describe, expect, it, vi } from "vite-plus/test";

import { FieldView } from "../src/form/field-view";
import { SingleChoiceField } from "../src/form/fields/choice-fields";

type OnChange = (value: AnswerValue | undefined) => void;

const OPTIONAL_CARDS: FieldOf<"single_choice"> = {
	id: "ride_mode",
	type: "single_choice",
	label: "차량 지원 및 픽업",
	required: false,
	display: "cards",
	options: [
		{ value: "offer", label: "차량 지원 가능" },
		{ value: "pickup", label: "픽업 요청" },
	],
};

describe(FieldView, () => {
	it("서버가 그린 HTML에서도 선택지 묶음이 질문 제목을 이름으로 갖는다", async () => {
		const html = await new Response(
			await renderToReadableStream(
				<FieldView
					field={OPTIONAL_CARDS}
					onChange={vi.fn<OnChange>()}
					value={undefined}
				/>,
			),
		).text();
		const page = new DOMParser().parseFromString(html, "text/html");
		const group = page.querySelector('[role="radiogroup"]');
		const title = page.querySelector("label")?.id;
		expect(title).toBe("field-ride_mode-label");
		expect(group?.getAttribute("aria-labelledby")).toBe(title);
	});
});

describe(SingleChoiceField, () => {
	it("선택 항목(required: false)에 값이 있으면 '선택 해제' 버튼으로 비울 수 있다", () => {
		const onChange = vi.fn<OnChange>();
		render(
			<SingleChoiceField
				field={OPTIONAL_CARDS}
				inputId="field-ride_mode"
				invalid={false}
				onChange={onChange}
				value="offer"
			/>,
		);
		const clearButton = screen.getByRole("button", { name: "선택 해제" });
		fireEvent.click(clearButton);
		expect(onChange).toHaveBeenCalledWith(undefined);
	});

	it("필수 항목이거나 아직 선택하지 않았으면 '선택 해제' 버튼을 보이지 않는다", () => {
		const { rerender } = render(
			<SingleChoiceField
				field={OPTIONAL_CARDS}
				inputId="field-ride_mode"
				invalid={false}
				onChange={vi.fn<OnChange>()}
				value={undefined}
			/>,
		);
		expect(screen.queryByRole("button", { name: "선택 해제" })).toBeNull();
		rerender(
			<SingleChoiceField
				field={{ ...OPTIONAL_CARDS, required: true }}
				inputId="field-ride_mode"
				invalid={false}
				onChange={vi.fn<OnChange>()}
				value="offer"
			/>,
		);
		expect(screen.queryByRole("button", { name: "선택 해제" })).toBeNull();
	});
});
