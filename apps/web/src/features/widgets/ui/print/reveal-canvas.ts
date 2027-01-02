export const CANVAS_ID = "print-canvas";

/** 작은 화면에서 패널을 펼쳐도 용지가 위에 보이게 넘긴다. 이미 보이면 그대로 둔다 */
export function revealCanvas(): void {
	if (matchMedia("(width < 64rem)").matches) {
		// 펼친 패널만큼 화면이 길어진 다음에 넘긴다
		requestAnimationFrame(() =>
			document.getElementById(CANVAS_ID)?.scrollIntoView({ block: "nearest" }),
		);
	}
}
