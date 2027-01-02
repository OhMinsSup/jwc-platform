/** 기기에서 "동작 줄이기"를 켰는지. 서버나 matchMedia가 없는 환경에서는 false */
export function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}
