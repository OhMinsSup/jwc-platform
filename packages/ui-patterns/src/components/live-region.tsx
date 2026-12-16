import { useCallback, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";

/** 부모가 ref로 받는 알림 함수 */
export interface LiveRegionHandle {
	announce: (message: string) => void;
}

function noopCleanup() {
	// 해제 시 별도 rAF가 없다
}

/**
 * 스크린리더 알림 영역. 상태를 이 컴포넌트 안에만 두어 알림이 편집기 전체를 리렌더하지 않게 한다.
 * React 19 ref prop과 ref cleanup 함수로 별도 useEffect 없이 예약된 rAF를 정리한다.
 */
export function LiveRegion({ ref }: { ref: Ref<LiveRegionHandle> }) {
	const [message, setMessage] = useState("");
	const rafRef = useRef<number | null>(null);
	const bindCleanup = useCallback((node: HTMLParagraphElement | null) => {
		if (!node) {
			return noopCleanup;
		}
		return () => {
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
				rafRef.current = null;
			}
		};
	}, []);
	useImperativeHandle(
		ref,
		() => ({
			announce: (next) => {
				if (rafRef.current !== null) {
					cancelAnimationFrame(rafRef.current);
				}
				// 같은 문장을 연속으로 알려도 다시 읽히도록 한 번 비운다
				setMessage("");
				rafRef.current = requestAnimationFrame(() => {
					rafRef.current = null;
					setMessage(next);
				});
			},
		}),
		[],
	);
	return (
		<p aria-live="polite" className="sr-only" ref={bindCleanup}>
			{message}
		</p>
	);
}
