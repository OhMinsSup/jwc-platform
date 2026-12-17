import { afterEach, describe, expect, it } from "vite-plus/test";

import { commitKeepingKeyboard } from "../src/chat/keyboard-handoff";

/** 대화 셸 안 입력창 하나를 그리고 포커스를 준다 */
function mountComposer(id: string) {
	document.body.innerHTML = `
		<div class="ob-chat-shell">
			<div class="ob-composer-dock">
				<form class="ob-composer"><input id="${id}" /></form>
			</div>
		</div>`;
	const input = document.querySelector<HTMLInputElement>(`#${id}`);
	const form = document.querySelector<HTMLFormElement>("form");
	if (!input || !form) {
		throw new Error("테스트 DOM 구성 실패");
	}
	input.focus();
	return { form, input };
}

/** 다음 질문으로 넘어가며 입력창을 새 것으로 바꾸거나(nextId) 없앤다(null) */
function replaceComposer(form: HTMLFormElement, nextId: string | null) {
	form.innerHTML = nextId === null ? "" : `<input id="${nextId}" />`;
}

describe("다음 질문으로 넘어갈 때 키보드 유지", () => {
	afterEach(() => {
		document.body.innerHTML = "";
	});

	it("입력 중 다음 질문의 입력창으로 바로 포커스를 넘겨 키보드를 유지한다", () => {
		const { form } = mountComposer("chat-field-name");

		commitKeepingKeyboard(form, () =>
			replaceComposer(form, "chat-field-phone"),
		);

		expect(document.activeElement?.id).toBe("chat-field-phone");
	});

	it("다음 질문에 입력창이 없으면 포커스를 넘기지 않아 키보드가 닫힌다", () => {
		const { form } = mountComposer("chat-field-name");

		commitKeepingKeyboard(form, () => replaceComposer(form, null));

		expect(document.activeElement).toBe(document.body);
	});

	it("입력창에 포커스가 없던 경우(키보드가 닫혀 있음)에는 포커스를 주지 않는다", () => {
		const { form, input } = mountComposer("chat-field-name");
		input.blur();

		commitKeepingKeyboard(form, () =>
			replaceComposer(form, "chat-field-phone"),
		);

		expect(document.activeElement).toBe(document.body);
	});
});
