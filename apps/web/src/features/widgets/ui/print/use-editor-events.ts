import { useEffect, useEffectEvent } from "react";

import type { PrintSession } from "./print-session";

/** 되돌리기 ⌘Z / Ctrl+Z, 다시 실행 ⇧⌘Z / Ctrl+Y */
function historyCommand(event: KeyboardEvent): "redo" | "undo" | null {
	if (!(event.metaKey || event.ctrlKey)) {
		return null;
	}
	const key = event.key.toLowerCase();
	if (key === "z") {
		return event.shiftKey ? "redo" : "undo";
	}
	return key === "y" && event.ctrlKey ? "redo" : null;
}

/** 편집기가 떠 있는 동안의 창 전체 이벤트: 단축키, 떠나기 전 저장 */
export function useEditorEvents(session: PrintSession): void {
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		const command = historyCommand(event);
		// 놓는 법을 묻는 동안 뒤의 문서를 되돌리면, 놓는 순간 되돌린 작업을 잃는다
		if (command && session.store.get().incoming.length === 0) {
			event.preventDefault();
			session[command]();
		}
	});
	const onHide = useEffectEvent(() => {
		if (document.visibilityState === "hidden") {
			session.flush();
		}
	});
	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		window.addEventListener("keydown", onKeyDown, { signal });
		document.addEventListener("visibilitychange", onHide, { signal });
		return () => controller.abort();
	}, []);
}
