// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { browserStore } from "../src/platform/ui/browser-store";

function textList(raw: unknown): readonly string[] {
	return Array.isArray(raw) && raw.every((item) => typeof item === "string")
		? raw
		: [];
}

describe(browserStore, () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it("값이 없거나 깨졌으면 빈 값을 돌려준다", () => {
		const store = browserStore("k", textList, []);
		expect(store.read()).toStrictEqual([]);
		localStorage.setItem("k", "{broken");
		expect(store.read()).toStrictEqual([]);
	});

	it("쓴 값을 JSON으로 남기고 같은 원문이면 같은 참조를 돌려준다", () => {
		const store = browserStore("k", textList, []);
		store.write(["a", "b"]);
		expect(localStorage.getItem("k")).toBe('["a","b"]');
		const first = store.read();
		expect(store.read()).toBe(first);
		expect(first).toStrictEqual(["a", "b"]);
	});

	it("쓰기·지우기를 구독자에게 알리고, 다른 탭의 storage 이벤트도 전달한다", () => {
		const store = browserStore("k", textList, []);
		const listener = vi.fn<() => void>();
		const unsubscribe = store.subscribe(listener);
		store.write(["a"]);
		store.remove();
		window.dispatchEvent(new StorageEvent("storage", { key: "k" }));
		window.dispatchEvent(new StorageEvent("storage", { key: "other" }));
		unsubscribe();
		store.write(["b"]);
		expect(listener).toHaveBeenCalledTimes(3);
		expect(localStorage.getItem("k")).toBe('["b"]');
	});

	it("지우면 빈 값으로 돌아간다", () => {
		const store = browserStore("k", textList, []);
		store.write(["a"]);
		store.remove();
		expect(localStorage.getItem("k")).toBeNull();
		expect(store.read()).toStrictEqual([]);
	});

	it("저장소 쓰기가 막히면 이 탭 메모리 값을 유지한다", () => {
		const store = browserStore("k", textList, []);
		const setItem = vi
			.spyOn(Storage.prototype, "setItem")
			.mockImplementation(() => {
				throw new Error("QuotaExceededError");
			});
		store.write(["a"]);
		expect(store.read()).toStrictEqual(["a"]);
		setItem.mockRestore();
	});
});
