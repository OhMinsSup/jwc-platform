// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import { useDevicePushSectionState } from "../src/features/push/ui/use-device-push-state";

const { functions, unsubscribeBrowser } = vi.hoisted(() => ({
	functions: {
		getDevicePushStatusFn: vi.fn<() => Promise<unknown>>(),
		subscribeDevicePushFn: vi.fn<(input: unknown) => Promise<unknown>>(),
		unsubscribeDevicePushFn: vi.fn<(input: unknown) => Promise<unknown>>(),
	},
	unsubscribeBrowser: vi.fn<() => Promise<void>>(),
}));
const SUBSCRIPTION = {
	endpoint: "https://push.test/1",
	keys: { auth: "a", p256dh: "p" },
};

vi.mock(
	import("../src/features/push/functions/public"),
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 서버 함수의 내부 표식(url, __executeServer)은 부르는 쪽이 쓰지 않는다
	() => functions as never,
);
vi.mock(import("../src/features/push/ui/device-push"), () => ({
	detectDevicePushCapability: () => "ready",
	getOrCreateDeviceId: () => "device-1",
	subscribeBrowserPush: () =>
		Promise.resolve({ ok: true, subscription: SUBSCRIPTION }),
	unsubscribeBrowserPush: unsubscribeBrowser,
}));

const IDS = ["now", "r1", "r2", "r3", "r4", "r5", "r6"];
const SENT_IDS = IDS.slice(0, 6);

let root: Root | null = null;
let section: ReturnType<typeof useDevicePushSectionState> | null = null;

function Section() {
	const state = useDevicePushSectionState(IDS, "vapid");
	useEffect(() => {
		section = state;
	});
	return null;
}

function mount() {
	root = createRoot(document.createElement("div"));
	return act(async () => {
		root?.render(
			createElement(
				QueryClientProvider,
				{ client: new QueryClient() },
				createElement(Section),
			),
		);
		await Promise.resolve();
	});
}

async function settle(run: () => void) {
	await act(async () => {
		run();
		await vi.waitFor(() => {
			expect(section?.pending).toBe(false);
		});
	});
}

describe(useDevicePushSectionState, () => {
	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		localStorage.clear();
		functions.getDevicePushStatusFn.mockResolvedValue({
			data: { subscribed: false },
			ok: true,
		});
	});

	afterEach(() => {
		act(() => root?.unmount());
		vi.clearAllMocks();
		vi.unstubAllGlobals();
	});

	it("여러 신청의 알림을 요청 한 번으로 켠다", async () => {
		functions.subscribeDevicePushFn.mockResolvedValue({
			data: { registered: 6 },
			ok: true,
		});
		await mount();
		await settle(() => section?.handleSubscribe());
		expect(functions.subscribeDevicePushFn).toHaveBeenCalledExactlyOnceWith({
			data: {
				deviceId: "device-1",
				submissionIds: SENT_IDS,
				subscription: SUBSCRIPTION,
			},
		});
		expect(section?.error).toBeNull();
	});

	it.each([
		[0, 1],
		[2, 0],
	])(
		"끈 뒤 남은 구독이 %i건이면 브라우저 구독을 %i번 해지한다",
		async (remainingForDevice, times) => {
			functions.unsubscribeDevicePushFn.mockResolvedValue({
				data: { remainingForDevice },
				ok: true,
			});
			await mount();
			await settle(() => section?.handleUnsubscribe());
			expect(functions.unsubscribeDevicePushFn).toHaveBeenCalledExactlyOnceWith(
				{
					data: { deviceId: "device-1", submissionIds: SENT_IDS },
				},
			);
			expect(unsubscribeBrowser).toHaveBeenCalledTimes(times);
		},
	);

	it("거절되면 이유를 보이고 브라우저 구독은 그대로 둔다", async () => {
		functions.unsubscribeDevicePushFn.mockResolvedValue({
			message: "잠시 후 다시 시도해주세요",
			ok: false,
		});
		await mount();
		await settle(() => section?.handleUnsubscribe());
		expect(section?.error).toBe("잠시 후 다시 시도해주세요");
		expect(unsubscribeBrowser).not.toHaveBeenCalled();
	});
});
