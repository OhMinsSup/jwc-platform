import { flushSync } from "react-dom";

interface ScopedTransition {
	ready: Promise<void>;
}

interface ScopedTransitionElement extends HTMLElement {
	startViewTransition: (callback: () => void) => ScopedTransition;
}

function hasScopedViewTransition(
	element: HTMLElement,
): element is ScopedTransitionElement {
	return (
		"startViewTransition" in element &&
		typeof element.startViewTransition === "function"
	);
}

function prefersReducedMotion(): boolean {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return false;
	}
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ignoreTransitionAbort() {
	// 연속 입력으로 이전 전환이 취소될 때 미처리 Promise 거부를 막는다
}

/**
 * Modern Web Guidance: 컴포넌트 루트 요소에 한정된 Scoped View Transition을 점진적으로 적용한다.
 * 미지원 브라우저(Firefox/Safari/jsdom)나 모션 축소 환경에서는 즉시 DOM을 갱신하고 CSS 전환으로 이어진다.
 */
export function runScopedTransition(
	scope: HTMLElement | null,
	update: () => void,
): void {
	if (
		scope === null ||
		prefersReducedMotion() ||
		!hasScopedViewTransition(scope)
	) {
		update();
		return;
	}
	const transition = scope.startViewTransition(() => {
		flushSync(update);
	});
	// 연속 입력으로 이전 전환이 취소될 때 미처리 Promise 거부를 막는다
	transition.ready.catch(ignoreTransitionAbort);
}
