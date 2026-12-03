import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { ConfirmDialog } from "../src/components/confirm-dialog";

describe(ConfirmDialog, () => {
	it("확인 버튼을 누르면 onConfirm을 실행하고 취소 시 onCancel을 부른다", async () => {
		const user = userEvent.setup();
		const onConfirm = vi.fn<() => void>();
		const onCancel = vi.fn<() => void>();
		render(
			<ConfirmDialog
				confirmLabel="끄기"
				description="작성한 알림 문구가 지워집니다."
				onCancel={onCancel}
				onConfirm={onConfirm}
				open
				title="SMS 알림을 끌까요?"
			/>,
		);
		await user.click(screen.getByRole("button", { name: "끄기" }));
		expect(onConfirm).toHaveBeenCalledOnce();
	});

	it("리치 본문, destructive 톤, 보조 동작 버튼을 지원한다", async () => {
		const user = userEvent.setup();
		const onSecondary = vi.fn<() => void>();
		render(
			<ConfirmDialog
				cancelLabel="머무르기"
				confirmLabel="삭제"
				description={
					<ul>
						<li>회비 기준 질문</li>
					</ul>
				}
				onCancel={vi.fn<() => void>()}
				onConfirm={vi.fn<() => void>()}
				open
				secondaryAction={{
					label: "저장하지 않고 이동",
					onClick: onSecondary,
				}}
				title="질문을 삭제할까요?"
				tone="destructive"
			/>,
		);
		expect(screen.getByText("회비 기준 질문")).toBeDefined();
		const confirm = screen.getByRole("button", { name: "삭제" });
		expect(confirm.className).toContain("text-destructive-foreground");

		await user.click(
			screen.getByRole("button", { name: "저장하지 않고 이동" }),
		);
		expect(onSecondary).toHaveBeenCalledOnce();
	});

	it("비동기 onConfirm은 완료될 때까지 대기한 뒤 닫힘 콜백을 호출한다", async () => {
		const user = userEvent.setup();
		const order: string[] = [];
		const onConfirm = vi.fn<() => Promise<void>>(async () => {
			await Promise.resolve();
			order.push("confirm-done");
		});
		const onCancel = vi.fn<() => void>(() => {
			order.push("closed");
		});
		render(
			<ConfirmDialog
				confirmLabel="저장하고 이동"
				description="초안을 저장합니다."
				onCancel={onCancel}
				onConfirm={onConfirm}
				open
				title="저장 확인"
			/>,
		);
		await user.click(screen.getByRole("button", { name: "저장하고 이동" }));
		await waitFor(() => {
			expect(onCancel).toHaveBeenCalledOnce();
		});
		expect(onConfirm).toHaveBeenCalledOnce();
		expect(order).toStrictEqual(["confirm-done", "closed"]);
	});
});
