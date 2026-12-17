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
import { clearDraft, setDraftAnswer } from "../src/features/form-engine/store";

vi.mock(import("@tanstack/react-router"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 테스트에서 라우터 훅만 최소 모킹한다
	useNavigate: () => vi.fn<() => Promise<void>>(),
}));

const SLUG = "chat-interactions-test";

function makeRichChatDefinition(): FormDefinition {
	return {
		schemaVersion: 1,
		title: "에이전트 상호작용 검증",
		timezone: "Asia/Seoul",
		identity: { fieldId: "email" },
		presentation: {
			mode: "chat",
			assistantName: "안내원",
		},
		fields: [
			{
				id: "email",
				type: "email",
				label: "이메일",
				required: true,
			},
			{
				id: "is_vip",
				type: "boolean",
				label: "초청 VIP인가요?",
				required: true,
				trueLabel: "네",
				falseLabel: "아니요",
			},
			{
				id: "tags",
				type: "multi_choice",
				label: "관심 프로그램",
				required: false,
				options: [
					{ value: "worship", label: "찬양" },
					{ value: "talk", label: "특강" },
				],
			},
			{
				id: "vip_host",
				type: "short_text",
				label: "초청자",
				required: true,
				maxLength: 50,
				showIf: { op: "equals", fieldId: "is_vip", value: true },
			},
			{
				id: "note",
				type: "short_text",
				label: "추가 메모",
				required: false,
				maxLength: 100,
			},
		],
		pages: [
			{ id: "p1", title: "기본", fieldIds: ["email", "is_vip", "tags"] },
			{ id: "p2", title: "상세", fieldIds: ["vip_host", "note"] },
		],
	};
}

async function flush(run: () => void) {
	await act(async () => {
		run();
		await Promise.resolve();
	});
}

function setControlValue(element: HTMLInputElement, value: string) {
	const descriptor = Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		"value",
	);
	if (descriptor?.set) {
		// oxlint-disable-next-line typescript/unbound-method -- jsdom에서 제어 input 값을 갱신한다
		Reflect.apply(descriptor.set, element, [value]);
	}
	element.dispatchEvent(new Event("input", { bubbles: true }));
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement {
	const found = [...container.querySelectorAll("button")].find((item) =>
		item.textContent?.includes(text),
	);
	if (!found) {
		throw new Error(`버튼을 찾을 수 없습니다: ${text}`);
	}
	return found;
}

function mustInput(container: HTMLElement, selector: string): HTMLInputElement {
	const found = container.querySelector(selector);
	if (!(found instanceof HTMLInputElement)) {
		throw new TypeError(`input을 찾을 수 없습니다: ${selector}`);
	}
	return found;
}

describe("에이전트 모드 경계 상호작용 회귀 테스트", () => {
	let root: ReturnType<typeof createRoot>;
	let container: HTMLDivElement;

	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		localStorage.clear();
		clearDraft(SLUG);
		container = document.createElement("div");
		// oxlint-disable-next-line unicorn/prefer-modern-dom-apis -- Workers HTMLRewriter 타입 충돌 회피
		document.body.insertAdjacentElement("beforeend", container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await flush(() => root.unmount());
		container.remove();
		clearDraft(SLUG);
		localStorage.clear();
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
						step: { kind: "page", pageId: "p1" },
					}),
				),
			),
		);
	}

	it("선택 질문에서 빈 값으로 전송/선택 완료를 눌러도 멈추지 않고 건너뛰며, 리마운트 후에도 건너뜀을 유지한다", async () => {
		const definition = makeRichChatDefinition();
		setDraftAnswer(SLUG, "email", "user@example.com");
		setDraftAnswer(SLUG, "is_vip", false);
		await renderRunner(definition);

		await flush(() => findButton(container, "선택 완료").click());
		expect(container.querySelector("#chat-field-note")).not.toBeNull();

		// 리마운트(미리보기 전체 화면 전환/새로고침과 동일) 후에도 건너뛴 tags로 되돌아가지 않는다
		await flush(() => root.unmount());
		root = createRoot(container);
		await renderRunner(definition);
		expect(container.querySelector("#chat-field-note")).not.toBeNull();

		const sendBtn = container.querySelector('button[aria-label="답변 보내기"]');
		if (!(sendBtn instanceof HTMLButtonElement)) {
			throw new TypeError("전송 버튼을 찾을 수 없습니다");
		}
		await flush(() => sendBtn.click());
		expect(container.textContent).toContain("모든 항목을 입력해 주셨어요");
	});

	it("이메일 형식 오류는 브라우저 기본 팝업 대신 한국어 오류 배너로 표시된다", async () => {
		await renderRunner(makeRichChatDefinition());
		const emailInput = mustInput(container, "#chat-field-email");
		expect(emailInput.form?.noValidate).toBe(true);
		await flush(() => setControlValue(emailInput, "not-an-email"));
		const sendBtn = container.querySelector('button[aria-label="답변 보내기"]');
		if (!(sendBtn instanceof HTMLButtonElement)) {
			throw new TypeError("전송 버튼을 찾을 수 없습니다");
		}
		await flush(() => sendBtn.click());
		expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy();
	});

	it("확인 화면에서 첫 필드가 조건부 숨김인 페이지의 수정을 누르면 첫 표시 필드로 이동한다", async () => {
		setDraftAnswer(SLUG, "email", "user@example.com");
		setDraftAnswer(SLUG, "is_vip", false);
		setDraftAnswer(SLUG, "tags", ["worship"]);
		setDraftAnswer(SLUG, "note", "기존 메모");
		await renderRunner(makeRichChatDefinition());

		const editButtons = [...container.querySelectorAll("button")].filter(
			(btn) => btn.textContent?.trim() === "수정",
		);
		const secondPageEdit = editButtons.at(-1);
		if (!secondPageEdit) {
			throw new Error("2페이지 수정 버튼을 찾을 수 없습니다");
		}
		await flush(() => secondPageEdit.click());
		expect(container.querySelector("#chat-field-note")).not.toBeNull();
		expect(mustInput(container, "#chat-field-note").value).toBe("기존 메모");
	});
});
