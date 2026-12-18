const HEADER_BREATHING_PX = 16;
const BOTTOM_BREATHING_PX = 12;
const STREAM_SETTLE_MS = 3000;
const SCROLL_KEYS = new Set([
	"ArrowDown",
	"ArrowUp",
	"End",
	"Home",
	"PageDown",
	"PageUp",
]);

interface ScrollContext {
	container: HTMLElement | null;
	shell: HTMLElement;
	turnEl: HTMLElement;
}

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

function resolveScrollContext(turnEl: HTMLElement): ScrollContext | null {
	const shell = turnEl.closest<HTMLElement>(".ob-chat-shell");
	if (!shell) {
		return null;
	}
	return { container: findScrollContainer(shell), shell, turnEl };
}

/**
 * 지금 눈에 보이는 세로 범위 (요소 좌표 기준).
 * 내부 스크롤이면 그 상자, 창 스크롤이면 visual viewport: iOS는 키보드가 열려도 창을 줄이지 않고 보이는 영역만 줄이고 밀어 올린다.
 */
function visibleRange(container: HTMLElement | null) {
	if (container) {
		const rect = container.getBoundingClientRect();
		return { top: rect.top, bottom: rect.bottom };
	}
	const visual = window.visualViewport;
	if (!visual) {
		return { top: 0, bottom: window.innerHeight };
	}
	return {
		top: visual.offsetTop,
		bottom: Math.min(window.innerHeight, visual.offsetTop + visual.height),
	};
}

/** 고정(sticky)된 대화 머리만 질문을 가린다. 키보드가 열려 고정을 풀었으면 세지 않는다 */
function stickyHeaderBottom(shell: HTMLElement): number | null {
	const header = shell.querySelector<HTMLElement>(".ob-header");
	if (!header || window.getComputedStyle(header).position !== "sticky") {
		return null;
	}
	return header.getBoundingClientRect().bottom;
}

function measureBand(shell: HTMLElement, container: HTMLElement | null) {
	const range = visibleRange(container);
	const composer = shell.querySelector<HTMLElement>(".ob-composer-dock");
	const topEdge = Math.max(range.top, stickyHeaderBottom(shell) ?? range.top);
	const bottomEdge = Math.min(
		range.bottom,
		composer ? composer.getBoundingClientRect().top : range.bottom,
	);
	return {
		bottomEdge,
		layoutBottom: container
			? container.getBoundingClientRect().bottom
			: window.innerHeight,
		topEdge,
		visibleHeight: Math.max(bottomEdge - topEdge, 0),
	};
}

function computeTargetTop(ctx: ScrollContext): number {
	const { container, shell, turnEl } = ctx;
	const { bottomEdge, layoutBottom, topEdge, visibleHeight } = measureBand(
		shell,
		container,
	);
	const turnRect = turnEl.getBoundingClientRect();
	const currentScroll = container ? container.scrollTop : window.scrollY;
	const maxScroll = container
		? container.scrollHeight - container.clientHeight
		: document.documentElement.scrollHeight - window.innerHeight;
	const clamp = (top: number) => Math.max(0, Math.min(top, maxScroll));
	if (turnRect.height + HEADER_BREATHING_PX > visibleHeight) {
		return clamp(
			currentScroll + (turnRect.top - topEdge) - HEADER_BREATHING_PX,
		);
	}
	const shellBottomTarget =
		currentScroll + (shell.getBoundingClientRect().bottom - layoutBottom);
	const turnBottomTarget =
		currentScroll + (turnRect.bottom - bottomEdge) + BOTTOM_BREATHING_PX;
	return clamp(Math.max(shellBottomTarget, turnBottomTarget));
}

function scrollToTarget(
	container: HTMLElement | null,
	top: number,
	behavior: ScrollBehavior,
): void {
	if (container && typeof container.scrollTo === "function") {
		container.scrollTo({ top, behavior });
	} else if (typeof window.scrollTo === "function") {
		window.scrollTo({ top, behavior });
	}
}

function performScroll(
	ctx: ScrollContext,
	options: { behavior: ScrollBehavior; focusInput: boolean },
): void {
	const top = computeTargetTop(ctx);
	const behavior: ScrollBehavior = prefersReducedMotion()
		? "auto"
		: options.behavior;
	scrollToTarget(ctx.container, top, behavior);
	if (options.focusInput) {
		ctx.shell
			.querySelector<HTMLInputElement | HTMLTextAreaElement>(
				".ob-composer input, .ob-composer textarea",
			)
			?.focus({ preventScroll: true });
	}
}

function noop() {
	// SSR 또는 대화 셸 밖에서는 해제할 스크롤 예약이 없다
}

function isEditableElement(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	return (
		target.tagName === "INPUT" ||
		target.tagName === "TEXTAREA" ||
		target.tagName === "SELECT" ||
		target.isContentEditable
	);
}

function bindScrollCancel(
	scrollTarget: EventTarget,
	onCancel: () => void,
): () => void {
	const onKeyDown = (event: KeyboardEvent) => {
		if (SCROLL_KEYS.has(event.key) && !isEditableElement(event.target)) {
			onCancel();
		}
	};
	scrollTarget.addEventListener("wheel", onCancel, { passive: true });
	scrollTarget.addEventListener("touchmove", onCancel, { passive: true });
	window.addEventListener("keydown", onKeyDown);
	return () => {
		scrollTarget.removeEventListener("wheel", onCancel);
		scrollTarget.removeEventListener("touchmove", onCancel);
		window.removeEventListener("keydown", onKeyDown);
	};
}

function readObservedHeight(
	entries: readonly ResizeObserverEntry[] | undefined,
	turnEl: HTMLElement,
): number {
	const entry = entries?.[0];
	return entry
		? entry.contentRect.height
		: turnEl.getBoundingClientRect().height;
}

function startGrowthObserver(
	ctx: ScrollContext,
	onGrow: () => void,
): ResizeObserver | null {
	if (typeof ResizeObserver === "undefined") {
		return null;
	}
	let lastHeight = ctx.turnEl.getBoundingClientRect().height;
	const observer = new ResizeObserver((entries) => {
		const height = readObservedHeight(entries, ctx.turnEl);
		if (height <= lastHeight + 1) {
			lastHeight = Math.min(lastHeight, height);
			return;
		}
		lastHeight = height;
		onGrow();
	});
	observer.observe(ctx.turnEl);
	return observer;
}

function createTurnScrollRunner(ctx: ScrollContext, focusInput: boolean) {
	let firstFrame = 0;
	let secondFrame = 0;
	let growthFrame = 0;
	let stopTimer = 0;
	let observer: ResizeObserver | null = null;
	let unbindCancel = noop;
	let stopped = false;

	const scheduleGrow = () => {
		if (stopped) {
			return;
		}
		window.cancelAnimationFrame(growthFrame);
		growthFrame = window.requestAnimationFrame(() => {
			if (!stopped) {
				performScroll(ctx, { behavior: "auto", focusInput: false });
			}
		});
	};

	const stop = () => {
		if (stopped) {
			return;
		}
		stopped = true;
		window.cancelAnimationFrame(firstFrame);
		window.cancelAnimationFrame(secondFrame);
		window.cancelAnimationFrame(growthFrame);
		window.clearTimeout(stopTimer);
		observer?.disconnect();
		unbindCancel();
	};

	unbindCancel = bindScrollCancel(ctx.container ?? window, stop);
	firstFrame = window.requestAnimationFrame(() => {
		if (stopped) {
			return;
		}
		secondFrame = window.requestAnimationFrame(() => {
			if (stopped) {
				return;
			}
			performScroll(ctx, { behavior: "smooth", focusInput });
			observer = startGrowthObserver(ctx, scheduleGrow);
			stopTimer = window.setTimeout(stop, STREAM_SETTLE_MS);
		});
	});
	return stop;
}

/**
 * 새 질문·응답 카드·확인 화면으로 전환된 뒤 가장 가까운 스크롤 컨테이너를 맞춘다.
 * 전환 직후 한 번 부드럽게 이동하고, 이어지는 타이핑·줄바꿈·지연 로드 피커 확장은
 * 높이가 커질 때만 프레임 단위로 즉시(auto) 추적해 끊김 없이 끝까지 보이게 유지한다.
 * 사용자가 직접 스크롤(wheel·touchmove·스크롤 키)하면 초기 이동과 추적을 즉시 멈춘다.
 */
export function scrollActiveTurnIntoView(
	turnEl: HTMLElement,
	options: { focusInput?: boolean } = {},
): () => void {
	if (typeof window === "undefined") {
		return noop;
	}
	const ctx = resolveScrollContext(turnEl);
	if (!ctx) {
		return noop;
	}
	return createTurnScrollRunner(ctx, options.focusInput ?? true);
}

/** 입력 포커스가 대화 입력창(composer) 안에 있을 때만 키보드로 인한 화면 변화로 본다 */
function isComposerFocused(shell: HTMLElement): boolean {
	const composer = shell.querySelector<HTMLElement>(".ob-composer");
	return Boolean(composer?.contains(document.activeElement));
}

function observeContainerResize(
	container: HTMLElement | null,
	onResize: () => void,
): ResizeObserver | null {
	if (!container || typeof ResizeObserver === "undefined") {
		return null;
	}
	// observe 직후 한 번 오는 첫 알림은 실제 크기 변화가 아니므로 건너뛴다
	let initial = true;
	const observer = new ResizeObserver(() => {
		if (initial) {
			initial = false;
			return;
		}
		onResize();
	});
	observer.observe(container);
	return observer;
}

/**
 * 모바일 키보드가 열리고 닫혀 보이는 화면 높이가 바뀌면, 현재 질문이 입력창 바로 위에 보이도록 다시 맞춘다.
 * 키보드는 입력창 포커스로 열리므로 포커스가 입력창에 있을 때만 반응해 일반 창 크기 변경에는 끼어들지 않는다.
 * visualViewport 이벤트 시점에는 dvh로 잡은 내부 스크롤 영역이 아직 줄지 않았을 수 있어, 그 영역의 실제 크기 변화도 함께 본다.
 */
export function keepActiveTurnAboveKeyboard(turnEl: HTMLElement): () => void {
	if (typeof window === "undefined") {
		return noop;
	}
	const ctx = resolveScrollContext(turnEl);
	if (!ctx) {
		return noop;
	}
	let frame = 0;
	const realign = () => {
		if (!isComposerFocused(ctx.shell)) {
			return;
		}
		window.cancelAnimationFrame(frame);
		frame = window.requestAnimationFrame(() =>
			performScroll(ctx, { behavior: "auto", focusInput: false }),
		);
	};
	const viewport = window.visualViewport;
	viewport?.addEventListener("resize", realign);
	const observer = observeContainerResize(ctx.container, realign);
	return () => {
		viewport?.removeEventListener("resize", realign);
		observer?.disconnect();
		window.cancelAnimationFrame(frame);
	};
}
