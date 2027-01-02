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

import { useHumanCheck } from "../src/platform/ui/human-check";

function Harness() {
	return useHumanCheck("site-key").widget;
}

function scripts() {
	return [...document.head.querySelectorAll("script")];
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

async function flush(run: () => void) {
	await act(async () => {
		run();
		await Promise.resolve();
	});
}

describe(useHumanCheck, () => {
	beforeEach(async () => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		container = document.createElement("div");
		root = createRoot(container);
		await flush(() => root.render(createElement(Harness)));
	});

	afterEach(async () => {
		await flush(() => root.unmount());
		vi.unstubAllGlobals();
	});

	it("스크립트를 못 불러오면 알리고, 다시 시도하면 새로 불러와 위젯을 그린다", async () => {
		await flush(() => scripts().at(-1)?.dispatchEvent(new Event("error")));
		expect(container.querySelector('[role="alert"]')?.textContent).toContain(
			"자동 입력 방지",
		);

		const failed = scripts().at(-1);
		await flush(() => container.querySelector("button")?.click());
		expect(scripts().at(-1)).not.toBe(failed);

		const render = vi.fn<() => string>(() => "widget");
		vi.stubGlobal("turnstile", { remove: vi.fn<() => void>(), render });
		await flush(() => scripts().at(-1)?.dispatchEvent(new Event("load")));
		expect(render).toHaveBeenCalledOnce();
		expect(container.querySelector('[role="alert"]')).toBeNull();
	});
});
