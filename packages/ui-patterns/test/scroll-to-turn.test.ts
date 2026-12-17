import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import { keepActiveTurnAboveKeyboard } from "../src/chat/scroll-to-turn";

/** 미리보기 전체 화면처럼 내부 스크롤 컨테이너 안에 대화 셸·현재 질문·입력창을 둔다 */
function mountChat() {
	const container = document.createElement("div");
	container.style.overflowY = "auto";
	container.innerHTML = `
		<div class="ob-chat-shell">
			<div data-turn></div>
			<div class="ob-composer-dock">
				<div class="ob-composer"><input aria-label="답변" /></div>
			</div>
		</div>
		<button type="button">밖</button>`;
	document.body.append(container);
	// jsdom에는 요소 scrollTo가 없어 호출만 기록하는 대역을 둔다
	const scrollTo = vi.fn<(options?: ScrollToOptions) => void>();
	Object.defineProperty(container, "scrollTo", { value: scrollTo });
	const turn = container.querySelector<HTMLElement>("[data-turn]");
	const input = container.querySelector<HTMLInputElement>("input");
	const outside = container.querySelector<HTMLButtonElement>("button");
	if (!turn || !input || !outside) {
		throw new Error("테스트 DOM 구성 실패");
	}
	return { container, input, outside, scrollTo, turn };
}

describe("키보드가 열리고 닫힐 때 현재 질문 맞추기", () => {
	let viewport: EventTarget;

	beforeEach(() => {
		viewport = new EventTarget();
		vi.stubGlobal("visualViewport", viewport);
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		document.body.innerHTML = "";
	});

	it("입력창에 포커스가 있을 때 키보드로 화면이 줄면 현재 질문을 다시 맞춘다", () => {
		const { input, scrollTo, turn } = mountChat();
		const stop = keepActiveTurnAboveKeyboard(turn);
		input.focus();

		viewport.dispatchEvent(new Event("resize"));
		vi.advanceTimersToNextFrame();

		expect(scrollTo).toHaveBeenCalledOnce();
		stop();
	});

	it("입력창 밖에 포커스가 있으면 창 크기 변경에 끼어들지 않는다", () => {
		const { outside, scrollTo, turn } = mountChat();
		const stop = keepActiveTurnAboveKeyboard(turn);
		outside.focus();

		viewport.dispatchEvent(new Event("resize"));
		vi.advanceTimersToNextFrame();

		expect(scrollTo).not.toHaveBeenCalled();
		stop();
	});

	it("정리한 뒤에는 더 반응하지 않는다", () => {
		const { input, scrollTo, turn } = mountChat();
		keepActiveTurnAboveKeyboard(turn)();
		input.focus();

		viewport.dispatchEvent(new Event("resize"));
		vi.advanceTimersToNextFrame();

		expect(scrollTo).not.toHaveBeenCalled();
	});
});
