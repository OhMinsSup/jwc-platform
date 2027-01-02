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

function carriesFiles(event: DragEvent): boolean {
	const onFileInput =
		event.target instanceof HTMLInputElement && event.target.type === "file";
	return !onFileInput && Boolean(event.dataTransfer?.types.includes("Files"));
}

/** 편집기가 떠 있는 동안의 창 전체 이벤트: 단축키, 파일 끌어다 놓기와 붙여넣기, 떠나기 전 저장 */
export function useEditorEvents(session: PrintSession): void {
	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		const command = historyCommand(event);
		// 놓는 법을 묻는 동안 뒤의 문서를 되돌리면, 놓는 순간 되돌린 작업을 잃는다
		if (command && session.store.get().incoming.length === 0) {
			event.preventDefault();
			session[command]();
		}
	});
	// 막지 않으면 브라우저가 편집기를 닫고 놓은 파일을 연다
	const onDragOver = useEffectEvent((event: DragEvent) => {
		if (carriesFiles(event)) {
			event.preventDefault();
		}
	});
	const onDrop = useEffectEvent((event: DragEvent) => {
		if (carriesFiles(event)) {
			event.preventDefault();
			void session.addFiles([...(event.dataTransfer?.files ?? [])]);
		}
	});
	const onPaste = useEffectEvent((event: ClipboardEvent) => {
		const files = [...(event.clipboardData?.files ?? [])];
		if (files.length > 0) {
			event.preventDefault();
			void session.addFiles(files);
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
		window.addEventListener("dragover", onDragOver, { signal });
		window.addEventListener("drop", onDrop, { signal });
		window.addEventListener("paste", onPaste, { signal });
		document.addEventListener("visibilitychange", onHide, { signal });
		return () => controller.abort();
	}, []);
}
