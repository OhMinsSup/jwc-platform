import { flushSync } from "react-dom";

const COMPOSER_FIELD = ".ob-composer input, .ob-composer textarea";

function composerFieldIn(
	shell: HTMLElement,
): HTMLInputElement | HTMLTextAreaElement | null {
	return shell.querySelector<HTMLInputElement | HTMLTextAreaElement>(
		COMPOSER_FIELD,
	);
}

/**
 * 입력창에서 답을 보내 다음 질문으로 넘어갈 때 화면 키보드를 닫지 않는다.
 *
 * 다음 질문을 같은 입력 이벤트 안에서 바로 그리고(flushSync) 새 입력창으로 포커스를 넘긴다.
 * 그리기를 미루면 이전 입력창이 사라진 사이 포커스가 빠져 키보드가 닫혔다 다시 열리며 화면 높이가 출렁이고,
 * iOS는 사용자 동작 밖에서 준 포커스로는 키보드를 다시 열지 않는다.
 * 다음 질문에 입력창이 없으면(선택형·확인 화면) 포커스를 넘기지 않아 키보드가 자연스럽게 닫힌다.
 */
export function commitKeepingKeyboard(
	from: HTMLElement,
	commit: () => void,
): void {
	const shell = from.closest<HTMLElement>(".ob-chat-shell");
	const typing =
		shell !== null &&
		composerFieldIn(shell) !== null &&
		composerFieldIn(shell) === document.activeElement;
	flushSync(commit);
	if (typing) {
		composerFieldIn(shell)?.focus({ preventScroll: true });
	}
}

/**
 * 보내기·건너뛰기 버튼을 눌러도 입력창 포커스를 지켜 키보드가 닫히지 않게 한다 (메신저 입력창과 같은 동작).
 * 포커스 이동은 mousedown의 기본 동작이라 그것만 막는다. 키보드·보조기기의 버튼 사용에는 영향이 없다.
 */
export function keepComposerFocus(event: { preventDefault: () => void }) {
	event.preventDefault();
}
