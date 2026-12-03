import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, vi } from "vite-plus/test";

class StubResizeObserver implements ResizeObserver {
	readonly observed = new Set<Element>();
	observe(target: Element) {
		this.observed.add(target);
	}
	unobserve(target: Element) {
		this.observed.delete(target);
	}
	disconnect() {
		this.observed.clear();
	}
}

function createStubAnimation(): Animation {
	const anim: Animation = {
		currentTime: 0,
		effect: null,
		id: "",
		oncancel: null,
		onfinish: null,
		onremove: null,
		overallProgress: 1,
		pending: false,
		playState: "finished",
		playbackRate: 1,
		replaceState: "active",
		startTime: 0,
		timeline: null,
		cancel: vi.fn<() => void>(),
		commitStyles: vi.fn<() => void>(),
		finish: vi.fn<() => void>(),
		pause: vi.fn<() => void>(),
		persist: vi.fn<() => void>(),
		play: vi.fn<() => void>(),
		reverse: vi.fn<() => void>(),
		updatePlaybackRate: vi.fn<(rate: number) => void>(),
		addEventListener: vi.fn<() => void>(),
		removeEventListener: vi.fn<() => void>(),
		dispatchEvent: vi.fn<() => boolean>(() => false),
		get finished(): Promise<Animation> {
			return Promise.resolve(anim);
		},
		get ready(): Promise<Animation> {
			return Promise.resolve(anim);
		},
	};
	return anim;
}

/**
 * jsdom은 Web Animations API(`animate`, `getAnimations`), `ResizeObserver`,
 * Popover API(`:popover-open`)가 비어 있는데 UA 스타일시트가 `[popover]`에 `display: none`을 건다.
 * 실제 브라우저는 top-layer·WAAPI가 처리하므로 테스트 환경에서만 보완한다.
 */
beforeAll(() => {
	if (typeof Element.prototype.getAnimations !== "function") {
		Element.prototype.getAnimations = () => [];
	}
	if (typeof Element.prototype.animate !== "function") {
		Element.prototype.animate = createStubAnimation;
	}
	if (typeof globalThis.ResizeObserver !== "function") {
		globalThis.ResizeObserver = StubResizeObserver;
	}
	const style = document.createElement("style");
	style.textContent = "[popover][data-open] { display: block; }";
	document.head.append(style);
});

// 전역 모드를 쓰지 않으므로 테스트마다 렌더 결과를 직접 정리한다
afterEach(() => {
	cleanup();
});
