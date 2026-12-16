// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

const DRAFT_KEY = "jwc-form-drafts:retreat";

async function flushMicrotasks(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

describe("draftStore unstorage(localStorageDriver) 동기화 및 SSR 하이드레이션 안전성", () => {
	let container: HTMLDivElement;
	let root: ReturnType<typeof createRoot>;

	beforeEach(() => {
		vi.resetModules();
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		localStorage.clear();
		container = document.createElement("div");
		// oxlint-disable-next-line unicorn/prefer-modern-dom-apis -- Workers HTMLRewriter 타입 충돌 회피
		document.body.insertAdjacentElement("beforeend", container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => {
			root.unmount();
			await flushMicrotasks();
		});
		container.remove();
		localStorage.clear();
		vi.unstubAllGlobals();
	});

	it("초기 로드 시점에 localStorage를 동기 읽기하지 않아 SSR과 첫 클라이언트 렌더가 일치하고, 마운트 후 unstorage로 복원한다", async () => {
		localStorage.setItem(DRAFT_KEY, JSON.stringify({ name: "홍길동" }));

		const store = await import("../src/features/form-engine/store");
		expect(store.draftStore.get().drafts).toStrictEqual({});

		const snapshots: (string | undefined)[] = [];
		function Probe() {
			const draft = store.useDraft("retreat");
			snapshots.push(typeof draft.name === "string" ? draft.name : undefined);
			return createElement("span", null, String(draft.name ?? ""));
		}

		await act(async () => {
			root.render(createElement(Probe));
			await flushMicrotasks();
		});

		expect(snapshots[0]).toBeUndefined();
		expect(container.textContent).toBe("홍길동");
		expect(store.draftStore.get().drafts.retreat?.name).toBe("홍길동");
	});

	it("setDraftAnswer와 clearDraft가 unstorage localStorageDriver 키(jwc-form-drafts:<slug>)에 반영된다", async () => {
		const store = await import("../src/features/form-engine/store");
		store.setDraftAnswer("retreat", "name", "김철수");
		await flushMicrotasks();
		expect(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}")).toStrictEqual({
			name: "김철수",
		});

		store.clearDraft("retreat");
		await flushMicrotasks();
		expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
	});
});
