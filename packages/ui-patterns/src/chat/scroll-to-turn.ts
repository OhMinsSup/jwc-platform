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
		// 레이아웃 바닥: iOS는 키보드 아래도 레이아웃이고, 대화 끝의 키보드 높이 여백이 그 자리를 채운다
		layoutBottom: container
			? container.getBoundingClientRect().bottom
			: window.innerHeight,
		topEdge,
		visibleHeight: Math.max(bottomEdge - topEdge, 0),
	};
}

function computeTargetTop(
	turnEl: HTMLElement,
	shell: HTMLElement,
	container: HTMLElement | null,
): number {
	const { layoutBottom, topEdge, visibleHeight } = measureBand(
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
	// 질문이 들어가면 대화 끝(입력창)을 화면 바닥에 맞춘다. 문서 끝까지 내리면 공개 화면은 바닥글까지 올라와 질문이 위로 밀린다
	return clamp(
		currentScroll + (shell.getBoundingClientRect().bottom - layoutBottom),
	);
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
	// 높이가 실제로 바뀐 때만(지연 로드 피커가 펼쳐질 때) 다시 맞춘다.
	// observe 직후의 첫 알림까지 받으면 막 시작한 부드러운 스크롤을 같은 목표로 다시 시작해 움직임이 끊긴다
	let lastHeight = turnEl.getBoundingClientRect().height;
	const observer =
		typeof ResizeObserver === "undefined"
			? null
			: new ResizeObserver(() => {
					const { height } = turnEl.getBoundingClientRect();
					if (Math.abs(height - lastHeight) < 1) {
						return;
					}
					lastHeight = height;
					performScroll(turnEl, false);
				});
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

/** 입력 포커스가 대화 입력창(composer) 안에 있을 때만 키보드로 인한 화면 변화로 본다 */
function isComposerFocused(turnEl: HTMLElement): boolean {
	const composer = turnEl
		.closest<HTMLElement>(".ob-chat-shell")
		?.querySelector<HTMLElement>(".ob-composer");
	return Boolean(composer?.contains(document.activeElement));
}

function observeContainerResize(
	turnEl: HTMLElement,
	onResize: () => void,
): ResizeObserver | null {
	const shell = turnEl.closest<HTMLElement>(".ob-chat-shell");
	const container = shell ? findScrollContainer(shell) : null;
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
	let frame = 0;
	const realign = () => {
		if (!isComposerFocused(turnEl)) {
			return;
		}
		window.cancelAnimationFrame(frame);
		frame = window.requestAnimationFrame(() => performScroll(turnEl, false));
	};
	const viewport = window.visualViewport;
	viewport?.addEventListener("resize", realign);
	const observer = observeContainerResize(turnEl, realign);
	return () => {
		viewport?.removeEventListener("resize", realign);
		observer?.disconnect();
		window.cancelAnimationFrame(frame);
	};
}
