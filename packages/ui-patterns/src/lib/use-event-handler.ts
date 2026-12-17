import { useCallback, useInsertionEffect, useRef } from "react";

/**
 * 참조가 바뀌지 않는 이벤트 핸들러. 부를 때는 마지막 렌더의 핸들러를 실행한다.
 * memo 된 자식에 넘겨도 핸들러 때문에 다시 그려지지 않는다. 렌더 중에는 부르지 않는다.
 */
export function useEventHandler<Args extends unknown[]>(
	handler: (...args: Args) => void,
): (...args: Args) => void {
	const latest = useRef(handler);
	useInsertionEffect(() => {
		latest.current = handler;
	});
	return useCallback((...args: Args) => latest.current(...args), []);
}
