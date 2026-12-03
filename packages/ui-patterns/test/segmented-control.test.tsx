import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { SegmentedControl } from "../src/components/segmented-control";

describe(SegmentedControl, () => {
	it("선택한 세그먼트를 체크 상태로 표시하고 클릭·화살표로 전환한다", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn<(value: "mobile" | "desktop") => void>();
		render(
			<SegmentedControl
				label="미리보기 화면 폭"
				onChange={onChange}
				segments={[
					{ value: "mobile", label: "모바일", count: 2 },
					{ value: "desktop", label: "데스크톱" },
				]}
				value="mobile"
			/>,
		);
		const mobile = screen.getByRole("radio", { name: /모바일/u });
		const desktop = screen.getByRole("radio", { name: "데스크톱" });
		expect(mobile.getAttribute("aria-checked")).toBe("true");
		expect(desktop.getAttribute("aria-checked")).toBe("false");
		expect(mobile.textContent).toContain("2");

		await user.click(desktop);
		expect(onChange).toHaveBeenCalledWith("desktop");
	});
});
