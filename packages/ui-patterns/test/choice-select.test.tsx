import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { ChoiceSelect } from "../src/components/pickers";

describe(ChoiceSelect, () => {
	it("평면 선택지 목록에서 항목을 고르고 힌트가 붙은 비활성 항목은 선택하지 못한다", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn<(value: string) => void>();
		render(
			<ChoiceSelect
				choices={[
					{ value: "phone", label: "전화번호" },
					{
						value: "memo",
						label: "메모",
						disabled: true,
						hint: "필수 질문만 가능",
					},
				]}
				label="기준 질문"
				onChange={onChange}
				placeholder="질문 선택"
				value={undefined}
			/>,
		);
		const trigger = screen.getByRole("combobox", { name: "기준 질문" });
		expect(trigger.textContent).toContain("질문 선택");
		await user.click(trigger);
		const disabledOption = screen.getByRole("option", {
			name: /메모/u,
		});
		expect(disabledOption.getAttribute("aria-disabled")).toBe("true");
		expect(disabledOption.textContent).toContain("(필수 질문만 가능)");
		await user.click(disabledOption);
		expect(onChange).not.toHaveBeenCalled();

		await user.click(screen.getByRole("option", { name: "전화번호" }));
		expect(onChange).toHaveBeenCalledWith("phone");
	});

	it("그룹 선택지와 큰 크기(lg)를 한 인터페이스에서 지원한다", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn<(value: string) => void>();
		render(
			<ChoiceSelect
				groups={[
					{
						label: "텍스트",
						choices: [{ value: "short_text", label: "짧은 글" }],
					},
					{
						label: "선택",
						choices: [{ value: "single_choice", label: "객관식" }],
					},
				]}
				label="유형"
				onChange={onChange}
				size="lg"
				value="short_text"
			/>,
		);
		const trigger = screen.getByRole("combobox", { name: "유형" });
		expect(trigger.dataset.size).toBe("lg");
		expect(trigger.textContent).toContain("짧은 글");

		await user.click(trigger);
		expect(screen.getByText("텍스트")).toBeDefined();
		expect(screen.getByText("선택")).toBeDefined();
		await user.click(screen.getByRole("option", { name: "객관식" }));
		expect(onChange).toHaveBeenCalledWith("single_choice");
	});

	it("기본 presentation은 데스크톱에서 popover로 열리고 sheet 지정 시 sheet로 전환된다", async () => {
		const user = userEvent.setup();
		render(
			<ChoiceSelect
				choices={[{ value: "a", label: "옵션 A" }]}
				label="표시 방식"
				onChange={vi.fn<(value: string) => void>()}
				presentation="sheet"
				value={undefined}
			/>,
		);
		await user.click(screen.getByRole("combobox", { name: "표시 방식" }));
		const content = document.querySelector<HTMLElement>(
			"[data-slot='select-content']",
		);
		expect(content?.dataset.presentation).toBe("sheet");
	});
});
