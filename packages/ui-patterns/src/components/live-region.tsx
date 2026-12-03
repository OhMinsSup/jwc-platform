import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";

/** 부모가 ref로 받는 알림 함수 */
export interface LiveRegionHandle {
	announce: (message: string) => void;
}

/**
 * 스크린리더 알림 영역. 상태를 이 컴포넌트 안에만 두어 알림이 편집기 전체를 리렌더하지 않게 한다.
 * 부모는 ref로 받은 announce를 호출한다 (마운트 전·해제 후에는 ref가 null).
 */
export function LiveRegion({ ref }: { ref: Ref<LiveRegionHandle> }) {
	const [message, setMessage] = useState("");
	const rafRef = useRef<number | null>(null);
	// 언마운트 시 예약된 requestAnimationFrame 콜백을 취소해 해제된 컴포넌트 상태 갱신을 막는다
	useEffect(
		() => () => {
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
				rafRef.current = null;
			}
		},
		[],
	);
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
		<p aria-live="polite" className="sr-only">
			{message}
		</p>
	);
}
