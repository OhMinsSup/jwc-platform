import type { Rendition } from "@jwc/print-editor/quality";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import type { ImageOptimizer } from "../src/features/widgets/ui/print/image-optimizer";
import {
	createRenditions,
	NO_RENDITIONS,
} from "../src/features/widgets/ui/print/renditions";
import type { RenditionState } from "../src/features/widgets/ui/print/renditions";

const DELAY_MS = 400;
const original = new Blob(["original photo"]);
const small = new Blob(["small"]);

function spec(width: number): Rendition {
	return { compression: 0.9, height: width * 2, width };
}

/** 지금 필요한 크기(plan)를 바꿔 가며 맞추기를 시킨다 */
function setup(optimize: ImageOptimizer["optimize"]) {
	const held = {
		plan: new Map<string, Rendition>(),
		state: NO_RENDITIONS,
	};
	const optimizer = {
		optimize: vi.fn<ImageOptimizer["optimize"]>(optimize),
		stop: vi.fn<() => void>(),
	};
	const renditions = createRenditions({
		blobOf: () => original,
		decode: () => Promise.resolve({ height: 2, width: 1 }),
		onChange: (state: RenditionState) => {
			held.state = state;
		},
		optimizer,
		plan: () => held.plan,
	});
	const sync = async (plan: [string, Rendition][]) => {
		held.plan = new Map(plan);
		renditions.schedule();
		await vi.advanceTimersByTimeAsync(DELAY_MS);
	};
	return { held, optimizer, renditions, sync };
}

describe(createRenditions, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("편집이 이어지는 동안에는 기다렸다가 마지막 크기로 한 번만 줄인다", async () => {
		const { held, optimizer, renditions, sync } = setup(() =>
			Promise.resolve(small),
		);
		held.plan = new Map([["a", spec(256)]]);
		renditions.schedule();
		await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
		await sync([["a", spec(512)]]);
		expect(optimizer.optimize).toHaveBeenCalledExactlyOnceWith({
			blob: original,
			...spec(512),
		});
		expect(held.state.optimizing).toBe(0);
		expect(held.state.renditions.get("a")).toMatchObject({
			bytes: small.size,
			width: 512,
		});
	});

	it("크기가 바뀌면 줄인 것이 아니라 원본에서 다시 만들고, 쓰지 않는 주소는 놓는다", async () => {
		const revoke = vi.spyOn(URL, "revokeObjectURL");
		const { held, optimizer, sync } = setup(() => Promise.resolve(small));
		await sync([["a", spec(512)]]);
		const before = held.state.renditions.get("a")?.url;
		await sync([["a", spec(256)]]);
		expect(optimizer.optimize.mock.lastCall?.[0].blob).toBe(original);
		expect(held.state.renditions.get("a")?.width).toBe(256);
		expect(revoke).toHaveBeenCalledWith(before);
		await sync([]);
		expect(held.state.renditions.size).toBe(0);
	});

	it("더 좋은 화질이 필요해지면 새로 만들기 전부터 인쇄에 모자란다고 알린다", async () => {
		const { held, renditions, sync } = setup(() => Promise.resolve(small));
		await sync([["a", spec(512)]]);
		const change = (next: Rendition | null) => {
			held.plan = new Map(next ? [["a", next]] : []);
			renditions.schedule();
			return held.state.renditions.get("a")?.enough;
		};
		expect(held.state.renditions.get("a")?.enough).toBe(true);
		expect(change(spec(640))).toBe(false);
		expect(change(spec(256))).toBe(true);
		expect(change({ ...spec(512), compression: 0.95 })).toBe(false);
		expect(change(null)).toBe(false);
	});

	it("인쇄에 쓸 수 있는지가 그대로면 편집마다 알리지 않는다", async () => {
		const { held, renditions, sync } = setup(() => Promise.resolve(small));
		await sync([["a", spec(512)]]);
		const before = held.state;
		held.plan = new Map([["a", spec(384)]]);
		renditions.schedule();
		expect(held.state).toBe(before);
	});

	it("줄이지 못하면 원본을 쓰게 두고 같은 크기로 다시 시키지 않는다", async () => {
		const { held, optimizer, sync } = setup(() => Promise.resolve(null));
		await sync([["a", spec(512)]]);
		await sync([["a", spec(512)]]);
		expect(optimizer.optimize).toHaveBeenCalledOnce();
		expect(held.state).toStrictEqual(NO_RENDITIONS);
	});

	it("편집기를 떠난 뒤에 끝난 결과는 버린다", async () => {
		const finish = vi.fn<(made: Blob) => void>();
		const { held, optimizer, renditions, sync } = setup(
			() =>
				// oxlint-disable-next-line promise/avoid-new -- 끝나는 때를 시험이 정한다
				new Promise((resolve) => {
					finish.mockImplementation(resolve);
				}),
		);
		await sync([["a", spec(512)]]);
		expect(held.state.optimizing).toBe(1);
		renditions.stop();
		finish(small);
		await vi.advanceTimersByTimeAsync(0);
		expect(optimizer.stop).toHaveBeenCalledOnce();
		expect(held.state.renditions.size).toBe(0);
	});
});
