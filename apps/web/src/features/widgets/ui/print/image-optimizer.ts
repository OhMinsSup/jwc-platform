import type { Rendition } from "@jwc/print-editor/quality";

export interface OptimizeJob extends Rendition {
	blob: Blob;
}

/** 한 번에 한 장씩 맡긴다. 줄이지 못하면 null */
export interface ImageOptimizer {
	optimize: (job: OptimizeJob) => Promise<Blob | null>;
	stop: () => void;
}

function startWorker(): Worker | null {
	if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
		return null;
	}
	try {
		return new Worker(new URL("optimize.worker.ts", import.meta.url), {
			type: "module",
		});
	} catch {
		return null;
	}
}

/**
 * 이미지를 Web Worker에서 줄인다. 큰 사진을 풀고 다시 압축하는 동안에도 편집이 멈추지 않는다.
 * 워커를 쓸 수 없는 브라우저에서는 늘 null을 돌려주어 원본을 그대로 쓰게 한다.
 */
export function createImageOptimizer(): ImageOptimizer {
	/** undefined: 아직 켜지 않음, null: 쓸 수 없음 */
	let worker: Worker | null | undefined;
	let settle: ((made: Blob | null) => void) | null = null;
	const finish = (made: Blob | null) => {
		settle?.(made);
		settle = null;
	};
	const open = (): Worker | null => {
		const opened = startWorker();
		opened?.addEventListener("message", ({ data }: MessageEvent<unknown>) =>
			finish(data instanceof Blob ? data : null),
		);
		opened?.addEventListener("error", () => {
			// 스크립트를 받지 못했거나 워커가 죽었다. 남은 이미지도 원본을 쓴다
			opened.terminate();
			worker = null;
			finish(null);
		});
		return opened;
	};
	return {
		optimize: (job) => {
			if (worker === undefined) {
				worker = open();
			}
			const ready = worker;
			return ready === null
				? Promise.resolve(null)
				: // oxlint-disable-next-line promise/avoid-new -- 워커의 응답 이벤트(콜백 API)를 Promise로 바꾼다
					new Promise((resolve) => {
						settle = resolve;
						ready.postMessage(job, []);
					});
		},
		stop: () => {
			worker?.terminate();
			worker = undefined;
			finish(null);
		},
	};
}
