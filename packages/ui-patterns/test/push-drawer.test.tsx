import { Drawer, DrawerContent, DrawerTitle } from "@jwc/ui/components/drawer";
import {
	nextPushDrawerSlot,
	PushDrawerScope,
	pushedRatio,
} from "@jwc/ui/components/push-drawer";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";

/** 화면 상태(셈)와 push 서랍을 함께 둔 시험용 화면 */
function PushPage({ name = "메뉴" }: { name?: string }) {
	const [count, setCount] = useState(0);
	const [mounted, setMounted] = useState(false);
	const [open, setOpen] = useState(false);
	return (
		<>
			<button onClick={() => setCount((value) => value + 1)} type="button">
				{name} 셈 {count}
			</button>
			<button onClick={() => setMounted((value) => !value)} type="button">
				{name} 붙이기
			</button>
			<button onClick={() => setOpen(true)} type="button">
				{name} 열기
			</button>
			{mounted && (
				<Drawer onOpenChange={setOpen} open={open} push side="left">
					<DrawerContent>
						<DrawerTitle>{name}</DrawerTitle>
					</DrawerContent>
				</Drawer>
			)}
		</>
	);
}

describe(PushDrawerScope, () => {
	it("push 서랍이 붙거나 떨어져도 밀리는 화면을 다시 만들지 않는다 (화면 상태 유지)", async () => {
		const user = userEvent.setup();
		const { container } = render(
			<PushDrawerScope>
				<PushPage />
			</PushDrawerScope>,
		);
		const outlet = container.querySelector("[data-slot=drawer-outlet]");
		expect(outlet).not.toBeNull();
		await user.click(screen.getByRole("button", { name: "메뉴 셈 0" }));
		await user.click(screen.getByRole("button", { name: "메뉴 붙이기" }));
		expect(screen.getByRole("button", { name: "메뉴 셈 1" })).toBeTruthy();
		expect(container.querySelector("[data-slot=drawer-outlet]")).toBe(outlet);

		await user.click(screen.getByRole("button", { name: "메뉴 붙이기" }));
		expect(screen.getByRole("button", { name: "메뉴 셈 1" })).toBeTruthy();
		expect(container.querySelector("[data-slot=drawer-outlet]")).toBe(outlet);
	});

	it("범위의 서랍 뿌리를 빌려 열고, 화면은 Outlet 안에 둔다", async () => {
		const user = userEvent.setup();
		const { container } = render(
			<PushDrawerScope>
				<PushPage />
			</PushDrawerScope>,
		);
		await user.click(screen.getByRole("button", { name: "메뉴 붙이기" }));
		await user.click(screen.getByRole("button", { name: "메뉴 열기" }));
		await expect(
			screen.findByRole("dialog", { name: "메뉴" }),
		).resolves.toBeTruthy();
		const outlet = container.querySelector("[data-slot=drawer-outlet]");
		expect(
			outlet?.contains(screen.getByRole("button", { name: "메뉴 셈 0" })),
		).toBe(true);
	});
});

describe(Drawer, () => {
	it("PushDrawerScope 밖의 push 서랍은 보통 서랍으로 열린다", async () => {
		const user = userEvent.setup();
		render(<PushPage />);
		await user.click(screen.getByRole("button", { name: "메뉴 붙이기" }));
		await user.click(screen.getByRole("button", { name: "메뉴 열기" }));
		await expect(
			screen.findByRole("dialog", { name: "메뉴" }),
		).resolves.toBeTruthy();
	});
});

describe(nextPushDrawerSlot, () => {
	const onOpenChange = undefined;

	it("여는 서랍이 뿌리를 가져가고, 다른 서랍의 닫힘·사라짐은 무시한다", () => {
		const a = { id: "a", onOpenChange, open: true };
		expect(nextPushDrawerSlot(null, a)).toBe(a);
		expect(nextPushDrawerSlot(a, { id: "b", onOpenChange, open: false })).toBe(
			a,
		);
		expect(nextPushDrawerSlot(a, { gone: true, id: "b" })).toBe(a);
	});

	it("주인이 닫히면 닫히는 모션 동안 자리를 지키고, 사라지면 비운다", () => {
		const a = { id: "a", onOpenChange, open: true };
		const closed = nextPushDrawerSlot(a, {
			id: "a",
			onOpenChange,
			open: false,
		});
		expect(closed).toStrictEqual({ id: "a", onOpenChange, open: false });
		expect(
			nextPushDrawerSlot(closed, { id: "a", onOpenChange, open: false }),
		).toBe(closed);
		expect(nextPushDrawerSlot(closed, { gone: true, id: "a" })).toBeNull();
	});
});

describe("PushDrawerScope 안의 push 서랍 둘", () => {
	it("연 서랍의 내용만 그린다", async () => {
		const user = userEvent.setup();
		render(
			<PushDrawerScope>
				<PushPage name="관리 메뉴" />
				<PushPage name="대화 메뉴" />
			</PushDrawerScope>,
		);
		await user.click(screen.getByRole("button", { name: "관리 메뉴 붙이기" }));
		await user.click(screen.getByRole("button", { name: "대화 메뉴 붙이기" }));
		await user.click(screen.getByRole("button", { name: "관리 메뉴 열기" }));
		await expect(
			screen.findByRole("dialog", { name: "관리 메뉴" }),
		).resolves.toBeTruthy();
		expect(screen.queryByRole("dialog", { name: "대화 메뉴" })).toBeNull();
	});
});

describe(pushedRatio, () => {
	const samples = Array.from({ length: 101 }, (_, step) => step / 100);

	it("닫힘(0)과 다 열림(1)에서 서랍 가장자리와 정확히 맞는다", () => {
		expect(pushedRatio(0)).toBe(0);
		expect(pushedRatio(1)).toBeCloseTo(1, 10);
		expect(pushedRatio(-0.5)).toBe(0);
		expect(pushedRatio(1.5)).toBeCloseTo(1, 10);
	});

	it("늘 열린 정도 이하라 밀린 화면이 서랍 가장자리보다 앞서 나오지 않는다 (틈 없음)", () => {
		for (const progress of samples) {
			expect(pushedRatio(progress)).toBeLessThanOrEqual(progress + 1e-9);
		}
	});

	it("0 근처에서 기울기가 0에 가까워 화면이 천천히 멎는다", () => {
		const nearRest = pushedRatio(0.01) / 0.01;
		const middle = (pushedRatio(0.6) - pushedRatio(0.5)) / 0.1;
		expect(nearRest).toBeLessThan(0.05);
		expect(middle).toBeGreaterThan(1);
	});

	it("열린 정도가 커질수록 줄지 않는다", () => {
		for (let index = 1; index < samples.length; index += 1) {
			expect(pushedRatio(samples[index] ?? 0)).toBeGreaterThanOrEqual(
				pushedRatio(samples[index - 1] ?? 0),
			);
		}
	});
});
