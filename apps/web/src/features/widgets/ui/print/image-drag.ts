import type { DragEvent } from "react";

/** 보관함의 이미지를 끌 때만 쓰는 자료형. 값은 보관함에서의 차례다. 다른 곳에서 끌어온 글자나 파일과 섞이지 않게 한다 */
export const IMAGE_DRAG_TYPE = "application/x-jwc-print-image";

export function allowImageDrop(event: DragEvent): void {
	if (event.dataTransfer.types.includes(IMAGE_DRAG_TYPE)) {
		event.preventDefault();
	}
}

/** 놓은 보관함 이미지의 차례. 다른 것을 놓았으면 null */
export function droppedImage(event: DragEvent): number | null {
	const dropped = event.dataTransfer.getData(IMAGE_DRAG_TYPE);
	if (dropped === "") {
		return null;
	}
	event.preventDefault();
	return Number(dropped);
}
