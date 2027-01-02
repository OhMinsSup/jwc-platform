import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createImageOptimizer } from "../src/features/widgets/ui/print/image-optimizer";

const job = {
	blob: new Blob(["photo"]),
	compression: 0.9,
	height: 20,
	width: 10,
};

/** 시험이 응답을 정하는 가짜 워커 */
class FakeWorker extends EventTarget {
	static opened: FakeWorker[] = [];
	postMessage = vi.fn<(message: unknown) => void>();
	terminate = vi.fn<() => void>();

	constructor() {
		super();
		FakeWorker.opened.push(this);
	}
}

function useWorkers() {
	FakeWorker.opened = [];
	vi.stubGlobal("Worker", FakeWorker);
	vi.stubGlobal("OffscreenCanvas", FakeWorker);
	return FakeWorker.opened;
}

describe(createImageOptimizer, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("워커나 OffscreenCanvas가 없는 브라우저에서는 원본을 쓰게 한다", async () => {
		await expect(createImageOptimizer().optimize(job)).resolves.toBeNull();
	});

	it("워커 하나로 이어서 줄인다", async () => {
		const opened = useWorkers();
		const optimizer = createImageOptimizer();
		const made = new Blob(["small"]);
		for (const data of [made, null]) {
			const result = optimizer.optimize(job);
			opened[0]?.dispatchEvent(new MessageEvent("message", { data }));
			// oxlint-disable-next-line no-await-in-loop -- 한 번에 한 장씩 맡긴다
			await expect(result).resolves.toBe(data);
		}
		expect(opened).toHaveLength(1);
	});

	it("워커가 죽으면 하던 일도 남은 일도 원본을 쓰게 한다", async () => {
		const opened = useWorkers();
		const optimizer = createImageOptimizer();
		const result = optimizer.optimize(job);
		opened[0]?.dispatchEvent(new Event("error"));
		await expect(result).resolves.toBeNull();
		await expect(optimizer.optimize(job)).resolves.toBeNull();
		expect(opened).toHaveLength(1);
	});

	it("멈추면 기다리던 일을 끝내고, 다시 쓰면 새로 켠다", async () => {
		const opened = useWorkers();
		const optimizer = createImageOptimizer();
		const result = optimizer.optimize(job);
		optimizer.stop();
		await expect(result).resolves.toBeNull();
		expect(opened[0]?.terminate).toHaveBeenCalledOnce();
		void optimizer.optimize(job);
		expect(opened).toHaveLength(2);
	});
});
