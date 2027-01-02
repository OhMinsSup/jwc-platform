import type { OptimizeJob } from "./image-optimizer";

/** 가로세로 비율이 이보다 어긋나면 회전 정보가 다르게 읽힌 것으로 보고 쓰지 않는다 */
const RATIO_TOLERANCE = 0.02;

/**
 * 크기를 줄여 JPEG로 다시 만든다. 브라우저의 PDF·인쇄는 JPEG만 압축한 채로 담고 WebP·PNG는 풀어서 담는다.
 * 종이가 희므로 투명한 자리는 희게 칠한다.
 */
async function optimized({
	blob,
	compression,
	height,
	width,
}: OptimizeJob): Promise<Blob | null> {
	const bitmap = await createImageBitmap(blob);
	try {
		const stretch = bitmap.width / bitmap.height / (width / height);
		const canvas = new OffscreenCanvas(width, height);
		const context = canvas.getContext("2d");
		if (context === null || Math.abs(stretch - 1) > RATIO_TOLERANCE) {
			return null;
		}
		context.fillStyle = "white";
		context.fillRect(0, 0, width, height);
		// 캔버스가 이 기기의 한계보다 크면 오류 없이 비어 있는 브라우저가 있다. 그대로 쓰면 백지가 인쇄된다
		if (context.getImageData(0, 0, 1, 1).data[3] === 0) {
			return null;
		}
		context.imageSmoothingQuality = "high";
		context.drawImage(bitmap, 0, 0, width, height);
		const made = await canvas.convertToBlob({
			quality: compression,
			type: "image/jpeg",
		});
		return made.size < blob.size ? made : null;
	} finally {
		bitmap.close();
	}
}

/** 일마다 결과를 하나씩 보낸다. 바꿀 수 없으면 null이고, 편집기는 원본을 쓴다 */
async function reply(job: OptimizeJob): Promise<void> {
	let made: Blob | null = null;
	try {
		made = await optimized(job);
	} catch {
		// 이 브라우저가 워커에서 풀지 못하는 형식(SVG 등)은 원본을 쓴다
	}
	postMessage(made);
}

addEventListener("message", ({ data }: MessageEvent<OptimizeJob>) => {
	void reply(data);
});
