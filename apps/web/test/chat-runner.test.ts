// @vitest-environment jsdom
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

import { FormRunner } from "../src/features/form-engine/form-runner";
import {
	clearDraft,
	draftStore,
	setDraftAnswer,
} from "../src/features/form-engine/store";

vi.mock(import("@tanstack/react-router"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 테스트에서 라우터 훅만 최소 모킹한다
	useNavigate: () => vi.fn<() => Promise<void>>(),
}));

const SLUG = "chat-runner-test";

function makeChatDefinition(
	overrides: Partial<FormDefinition> = {},
): FormDefinition {
	return {
		schemaVersion: 1,
		title: "겨울 수련회 신청",
		description: "기본 소개 문구",
		timezone: "Asia/Seoul",
		identity: { fieldId: "phone" },
		entry: { fieldId: "is_vip" },
		presentation: {
			mode: "chat",
			assistantName: "수련회 안내원",
			welcomeMessage: "안녕하세요! 하나씩 여쭤볼게요.",
		},
		fields: [
			{
				id: "is_vip",
				type: "boolean",
				label: "초청 VIP이신가요?",
				required: true,
				trueLabel: "네, VIP예요",
				falseLabel: "일반 신청이에요",
			},
			{
				id: "notice",
				type: "statement",
				label: "연락처 안내",
				description: "문자를 받을 번호를 정확히 입력해 주세요.",
				required: false,
			},
			{
				id: "phone",
				type: "phone",
				label: "휴대전화 번호",
				required: true,
			},
			{
				id: "vip_memo",
				type: "short_text",
				label: "초청자 성함",
				required: true,
				maxLength: 100,
				showIf: { op: "equals", fieldId: "is_vip", value: true },
			},
			{
				id: "note",
				type: "long_text",
				label: "남길 말씀",
				required: false,
				maxLength: 500,
			},
		],
		pages: [
			{
				id: "intro",
				title: "기본 정보",
				fieldIds: ["is_vip", "notice", "phone"],
			},
			{
				id: "extra",
				title: "추가 정보",
				fieldIds: ["vip_memo", "note"],
			},
		],
		...overrides,
	};
}

async function flush(run: () => void) {
	await act(async () => {
		run();
		await Promise.resolve();
	});
}

function setControlValue(
	element: HTMLInputElement | HTMLTextAreaElement,
	value: string,
) {
	const proto =
		element instanceof HTMLTextAreaElement
			? HTMLTextAreaElement.prototype
			: HTMLInputElement.prototype;
	const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
	if (descriptor?.set) {
		// oxlint-disable-next-line typescript/unbound-method -- jsdom에서 React 제어 입력값을 갱신하려면 프로토타입 setter를 직접 호출해야 한다
		Reflect.apply(descriptor.set, element, [value]);
	}
	element.dispatchEvent(new Event("input", { bubbles: true }));
}

function mustControl(
	container: HTMLElement,
	selector: string,
): HTMLInputElement | HTMLTextAreaElement {
	const found = container.querySelector(selector);
	if (!(
		found instanceof HTMLInputElement || found instanceof HTMLTextAreaElement
	)) {
		throw new TypeError(`입력 요소를 찾을 수 없습니다: ${selector}`);
	}
	return found;
}

function mustButton(
	container: HTMLElement,
	selector: string,
): HTMLButtonElement {
	const found = container.querySelector(selector);
	if (!(found instanceof HTMLButtonElement)) {
		throw new TypeError(`버튼 요소를 찾을 수 없습니다: ${selector}`);
	}
	return found;
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement {
	const button = [...container.querySelectorAll("button")].find((item) =>
		item.textContent?.includes(text),
	);
	if (!button) {
		throw new Error(`버튼을 찾을 수 없습니다: ${text}`);
	}
	return button;
}

describe("에이전트 채팅 모드 (FormRunner → ChatRunner)", () => {
	let root: ReturnType<typeof createRoot>;
	let container: HTMLDivElement;

	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		clearDraft(SLUG);
		container = document.createElement("div");
		// oxlint-disable-next-line unicorn/prefer-modern-dom-apis -- Workers의 HTMLRewriter.append와 DOM 타입 충돌을 피한다.
		document.body.insertAdjacentElement("beforeend", container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await flush(() => root.unmount());
		container.remove();
		clearDraft(SLUG);
		vi.unstubAllGlobals();
	});

	async function renderRunner(definition: FormDefinition) {
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		await flush(() =>
			root.render(
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(FormRunner, {
						asHeading: true,
						definition,
						onStepChange: vi.fn<(step: PageStep) => void>(),
						preview: true,
						slug: SLUG,
						step: { kind: "page", pageId: "intro" },
					}),
				),
			),
		);
	}

	it("진입 질문부터 대화형으로 시작해 검증·조건 분기·건너뛰기를 거쳐 확인 카드까지 진행한다", async () => {
		await renderRunner(makeChatDefinition());
		expect(container.querySelector("h1")?.textContent).toBe("겨울 수련회 신청");

		await flush(() => findButton(container, "네, VIP예요").click());
		const phoneInput = mustControl(container, "#chat-field-phone");
		const sendPhone = () =>
			mustButton(container, 'button[aria-label="답변 보내기"]').click();
		await flush(() => setControlValue(phoneInput, "123"));
		await flush(sendPhone);
		const invalidAlert = container.querySelector('[role="alert"]')?.textContent;

		await flush(() => setControlValue(phoneInput, "010-1234-5678"));
		await flush(sendPhone);

		const memoInput = mustControl(container, "#chat-field-vip_memo");
		await flush(() => setControlValue(memoInput, "김철수"));
		await flush(() =>
			mustButton(container, 'button[aria-label="답변 보내기"]').click(),
		);
		await flush(() => findButton(container, "건너뛰기").click());

		expect(invalidAlert).toBeTruthy();
		expect(container.textContent).toContain("연락처 안내");
		expect(container.textContent).toContain("모든 항목을 입력해 주셨어요");
		expect(
			findButton(container, "미리보기에서는 제출할 수 없습니다").disabled,
		).toBe(true);
	});

	it("이전 답변 말풍선을 눌러 수정하면 조건 분기(showIf)가 즉시 다시 계산된다", async () => {
		setDraftAnswer(SLUG, "is_vip", true);
		setDraftAnswer(SLUG, "phone", "01012345678");
		setDraftAnswer(SLUG, "vip_memo", "김철수");
		setDraftAnswer(SLUG, "note", "잘 부탁해요");
		await renderRunner(makeChatDefinition());

		const editVip = mustButton(
			container,
			'button[aria-label="초청 VIP이신가요? 답변 수정"]',
		);
		await flush(() => editVip.click());
		expect(container.textContent).toContain("답변 수정 중");

		await flush(() => findButton(container, "일반 신청이에요").click());
		expect(container.textContent).toContain("모든 항목을 입력해 주셨어요");
		expect(container.textContent).not.toContain("김철수");
	});

	it("장문 입력창에서 IME 조합 중 Enter는 전송을 막고, 조합 완료 후 Enter는 전송한다", async () => {
		setDraftAnswer(SLUG, "is_vip", false);
		setDraftAnswer(SLUG, "phone", "01012345678");
		await renderRunner(makeChatDefinition());

		const textarea = mustControl(container, "#chat-field-note");
		await flush(() => setControlValue(textarea, "기대됩니다"));
		await flush(() =>
			textarea.dispatchEvent(
				new KeyboardEvent("keydown", {
					bubbles: true,
					cancelable: true,
					isComposing: true,
					key: "Enter",
				}),
			),
		);
		const stayedOnNote = container.querySelector("#chat-field-note") !== null;

		await flush(() =>
			textarea.dispatchEvent(
				new KeyboardEvent("keydown", {
					bubbles: true,
					cancelable: true,
					isComposing: false,
					key: "Enter",
				}),
			),
		);

		expect(stayedOnNote).toBe(true);
		expect(container.textContent).toContain("모든 항목을 입력해 주셨어요");
		expect(draftStore.get().drafts[SLUG]?.note).toBe("기대됩니다");
	});

	it("presentation이 없거나 form 모드이면 기존 폼 UI로 렌더링한다", async () => {
		await renderRunner(makeChatDefinition({ presentation: undefined }));
		expect(container.querySelector('[role="log"]')).toBeNull();
		expect(container.textContent).toContain("기본 정보");
	});
});
