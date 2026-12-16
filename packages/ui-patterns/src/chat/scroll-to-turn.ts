const HEADER_BREATHING_PX = 16;
const LAZY_SETTLE_MS = 400;

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/** 가장 가까운 세로 스크롤 컨테이너를 찾는다 (미리보기 프레임 내부 스크롤 vs 전체 window 분리) */
function findScrollContainer(element: HTMLElement): HTMLElement | null {
	let parent = element.parentElement;
	while (parent && parent !== document.body) {
		const { overflowY } = window.getComputedStyle(parent);
		if (overflowY === "auto" || overflowY === "scroll") {
			return parent;
		}
		parent = parent.parentElement;
	}
	return null;
}

function measureBand(shell: HTMLElement, container: HTMLElement | null) {
	const header = shell.querySelector<HTMLElement>(".ob-header");
	const composer = shell.querySelector<HTMLElement>(".ob-composer-dock");
	const containerRect = container?.getBoundingClientRect();
	const viewportTop = containerRect ? containerRect.top : 0;
	const viewportBottom = containerRect
		? containerRect.bottom
		: window.innerHeight;
	const topEdge = Math.max(
		viewportTop,
		header ? header.getBoundingClientRect().bottom : viewportTop,
	);
	const bottomEdge = Math.min(
		viewportBottom,
		composer ? composer.getBoundingClientRect().top : viewportBottom,
	);
	return {
		topEdge,
		visibleHeight: Math.max(bottomEdge - topEdge, 0),
	};
}

function computeTargetTop(
	turnEl: HTMLElement,
	shell: HTMLElement,
	container: HTMLElement | null,
): number {
	const { topEdge, visibleHeight } = measureBand(shell, container);
	const turnRect = turnEl.getBoundingClientRect();
	const currentScroll = container ? container.scrollTop : window.scrollY;
	const maxScroll = container
		? container.scrollHeight - container.clientHeight
		: document.documentElement.scrollHeight - window.innerHeight;
	if (turnRect.height + HEADER_BREATHING_PX > visibleHeight) {
		const aligned =
			currentScroll + (turnRect.top - topEdge) - HEADER_BREATHING_PX;
		return Math.max(0, Math.min(aligned, maxScroll));
	}
	return Math.max(0, maxScroll);
}

function performScroll(turnEl: HTMLElement, focusInput: boolean): void {
	const shell = turnEl.closest<HTMLElement>(".ob-chat-shell");
	if (!shell) {
		return;
	}
	const container = findScrollContainer(shell);
	const top = computeTargetTop(turnEl, shell, container);
	const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
	if (container && typeof container.scrollTo === "function") {
		container.scrollTo({ top, behavior });
	} else if (typeof window.scrollTo === "function") {
		window.scrollTo({ top, behavior });
	}
	if (focusInput) {
		shell
			.querySelector<HTMLInputElement | HTMLTextAreaElement>(
				".ob-composer input, .ob-composer textarea",
			)
			?.focus({ preventScroll: true });
	}
}

function noop() {
	// SSR 또는 첫 마운트에서는 해제할 스크롤 예약이 없다
}

/**
 * 새 질문·응답 카드·확인 화면으로 전환된 뒤 가장 가까운 스크롤 컨테이너만 부드럽게 이동한다.
 * 지연 로드 피커(날짜·시간)가 직후에 펼쳐져도 짧은 시간 동안 높이를 추적해 끝까지 자연스럽게 맞춘다.
 */
export function scrollActiveTurnIntoView(turnEl: HTMLElement): () => void {
	if (typeof window === "undefined") {
		return noop;
	}
	let secondFrame = 0;
	const firstFrame = window.requestAnimationFrame(() => {
		secondFrame = window.requestAnimationFrame(() =>
			performScroll(turnEl, true),
		);
	});
	const observer =
		typeof ResizeObserver === "undefined"
			? null
			: new ResizeObserver(() => performScroll(turnEl, false));
	observer?.observe(turnEl);
	const stopTimer = window.setTimeout(
		() => observer?.disconnect(),
		LAZY_SETTLE_MS,
	);
	return () => {
		window.cancelAnimationFrame(firstFrame);
		if (secondFrame !== 0) {
			window.cancelAnimationFrame(secondFrame);
		}
		window.clearTimeout(stopTimer);
		observer?.disconnect();
	};
}
