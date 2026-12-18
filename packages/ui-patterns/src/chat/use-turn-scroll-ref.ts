import { useCallback, useRef } from "react";

import {
	keepActiveTurnAboveKeyboard,
	scrollActiveTurnIntoView,
} from "./scroll-to-turn";

function noop() {
	// 첫 마운트에서는 정리할 스크롤 예약이 없다
}

/**
 * 현재 질문 영역에 거는 ref 콜백.
 * 두 번째 질문부터 새 질문으로 스크롤하고, 첫 질문을 포함해 늘 키보드가 열리고 닫힐 때 현재 질문을 입력창 위로 다시 맞춘다.
 */
export function useTurnScrollRef() {
	const mountedRef = useRef(false);
	return useCallback((node: HTMLDivElement | null) => {
		if (!node) {
			return noop;
		}
		const stopKeyboardFollow = keepActiveTurnAboveKeyboard(node);
		if (!mountedRef.current) {
			mountedRef.current = true;
			return stopKeyboardFollow;
		}
		const stopScroll = scrollActiveTurnIntoView(node);
		return () => {
			stopScroll();
			stopKeyboardFollow();
		};
	}, []);
}
