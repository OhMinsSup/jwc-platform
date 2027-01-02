import type { PrintDocument } from "@jwc/print-editor/document";
import { changePlacement, removeImage } from "@jwc/print-editor/edits";
import { importImages } from "@jwc/print-editor/import";
import type { ImportSetup } from "@jwc/print-editor/import";
import type { Size } from "@jwc/print-editor/paper";
// @vitest-environment jsdom
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import type { ImageOptimizer } from "../src/features/widgets/ui/print/image-optimizer";
import { createPrintSession } from "../src/features/widgets/ui/print/print-session";
import type { PrintStorage } from "../src/features/widgets/ui/print/print-storage";

interface Saved {
	document: unknown;
	images: ReadonlyMap<string, Blob>;
}

/** 저장한 것을 들고 있는 가짜 저장소 */
function memoryStorage(saved: Saved | null = null) {
	const held = { saved };
	const save = vi.fn<PrintStorage["save"]>((document, images) => {
		held.saved = { document, images };
		return Promise.resolve();
	});
	return {
		claim: () => () => {},
		held,
		load: () => Promise.resolve(held.saved),
		save,
	};
}

const decode = (): Promise<Size | null> =>
	Promise.resolve({ height: 2, width: 1 });
const broken = () => Promise.reject(new Error("막힘"));
const REPEAT: ImportSetup = {
	arrange: "repeat",
	gap: null,
	orientation: "landscape",
};
const poster = () => new File(["poster"], "poster.png", { type: "image/png" });

/** 워커를 쓸 수 없는 브라우저 */
const noWorker: ImageOptimizer = {
	optimize: () => Promise.resolve(null),
	stop: () => {},
};

async function startSession(
	storage: PrintStorage,
	decoder = decode,
	optimizer = noWorker,
) {
	const session = createPrintSession({ decode: decoder, optimizer, storage });
	const stop = session.start();
	await vi.advanceTimersByTimeAsync(0);
	const current = (): PrintDocument => session.store.get().history.present;
	/** 이미지를 올리고, 이미지마다 한 면을 채우는 배치로 놓는다 */
	const place = async (count = 1) => {
		await session.addFiles(Array.from({ length: count }, poster));
		const { incoming } = session.store.get();
		session.placeIncoming((doc) => importImages(doc, incoming, REPEAT));
	};
	return { current, place, session, stop };
}

describe("인쇄 편집 세션", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		let count = 0;
		// jsdom에는 blob 주소가 없다
		vi.stubGlobal(
			"URL",
			Object.assign(URL, {
				createObjectURL: () => {
					count += 1;
					return `blob:${count}`;
				},
				revokeObjectURL: vi.fn<(url: string) => void>(),
			}),
		);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	describe(createPrintSession, () => {
		it("편집이 멈추면 저장하고, 다시 열면 이미지와 편집을 되살린다", async () => {
			const storage = memoryStorage();
			const first = await startSession(storage);
			await first.place();
			const at = { sheetId: first.current().sheets[0]?.id ?? 0, slot: 0 };
			first.session.edit((doc) =>
				changePlacement(doc, at, (placement) => ({ ...placement, zoom: 2 })),
			);
			expect(storage.save).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.save).toHaveBeenCalledOnce();
			expect(first.session.store.get().status).toBe("saved");

			const second = await startSession(storage);
			expect(second.current()).toStrictEqual(first.current());
			const [image] = second.current().images;
			expect(second.session.urlOf(image?.id ?? "")).toMatch(/^blob:/u);
		});

		it("편집기를 떠나면 기다리던 저장을 바로 한다", async () => {
			const storage = memoryStorage();
			const { place, stop } = await startSession(storage);
			await place();
			stop();
			await vi.advanceTimersByTimeAsync(0);
			expect(storage.held.saved?.images.size).toBe(1);
		});

		it("뺀 이미지는 저장소에서도 사라지고 되돌리면 다시 저장한다", async () => {
			const storage = memoryStorage();
			const { current, place, session } = await startSession(storage);
			await place();
			const id = current().images[0]?.id ?? "";
			session.edit((doc) => removeImage(doc, 0));
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved?.images.has(id)).toBe(false);
			session.undo();
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved?.images.has(id)).toBe(true);
			expect(current().sheets).toHaveLength(1);
		});

		it("처음 올린 이미지는 놓는 법을 고를 때까지 문서에 넣지 않는다", async () => {
			const { current, session } = await startSession(memoryStorage());
			await session.addFiles([poster(), poster()]);
			expect(session.store.get().incoming).toHaveLength(2);
			expect(current().images).toStrictEqual([]);
			session.dropIncoming();
			expect(session.store.get().incoming).toStrictEqual([]);
			expect(session.store.get().opening).toBe(0);
		});

		it("기다리던 이미지는 패널을 접으며 한꺼번에 놓고, 한 번에 되돌린다", async () => {
			const { current, place, session } = await startSession(memoryStorage());
			await place(2);
			expect(session.store.get()).toMatchObject({ incoming: [], panel: null });
			expect(current().images).toHaveLength(2);
			session.undo();
			expect(current().images).toStrictEqual([]);
		});

		it("이어 붙이는 한 장은 바로 놓고, 여러 장이면 순서를 묻는다", async () => {
			const { current, place, session } = await startSession(memoryStorage());
			await place();
			await session.addFiles([poster()]);
			expect(session.store.get().incoming).toStrictEqual([]);
			expect(current().images).toHaveLength(2);
			await session.addFiles([poster(), poster()]);
			expect(session.store.get().incoming).toHaveLength(2);
			expect(current().images).toHaveLength(2);
		});

		it("그릴 수 없는 파일은 이름만 알리고 문서를 바꾸지 않는다", async () => {
			const { current, session } = await startSession(memoryStorage(), () =>
				Promise.resolve(null),
			);
			const before = current();
			await session.addFiles([poster()]);
			expect(session.store.get().rejected).toStrictEqual(["poster.png"]);
			expect(current()).toBe(before);
		});

		it("없어진 칸은 고른 상태에서 풀린다", async () => {
			const { current, place, session } = await startSession(memoryStorage());
			await place();
			session.select({ sheetId: current().sheets[0]?.id ?? 0, slot: 0 });
			session.undo();
			expect(session.store.get().selection).toBeNull();
		});
	});

	describe("편집기를 떠난 뒤", () => {
		it("열던 이미지가 늦게 열려도 저장한 작업을 건드리지 않는다", async () => {
			const storage = memoryStorage();
			const open = vi.fn<(size: Size) => void>();
			let waits = false;
			const { place, session, stop } = await startSession(storage, () =>
				waits
					? // oxlint-disable-next-line promise/avoid-new -- 다 열리는 때를 시험이 정한다
						new Promise((resolve) => {
							open.mockImplementation(resolve);
						})
					: decode(),
			);
			await place(3);
			await vi.advanceTimersByTimeAsync(300);
			const before = storage.held.saved;
			waits = true;
			const adding = session.addFiles([poster()]);
			stop();
			open({ height: 2, width: 1 });
			await adding;
			await vi.advanceTimersByTimeAsync(1000);
			expect(storage.held.saved).toBe(before);
			expect(storage.held.saved?.images.size).toBe(3);
		});
	});

	describe("저장소 문제", () => {
		it("저장한 작업을 읽지 못했으면 새 편집으로 덮지 않는다", async () => {
			const storage = memoryStorage();
			const first = await startSession(storage);
			await first.place(3);
			await vi.advanceTimersByTimeAsync(300);
			const before = storage.held.saved;
			const { place, session } = await startSession({
				...storage,
				load: broken,
			});
			await place();
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved).toBe(before);
			expect(session.store.get()).toMatchObject({
				status: "failed",
				unsaved: "unread",
			});
		});

		it("다른 탭에서 열면 이 탭은 더 저장하지 않는다", async () => {
			const storage = memoryStorage();
			const lose = vi.fn<() => void>();
			const { place, session } = await startSession({
				...storage,
				claim: (onLost) => {
					lose.mockImplementation(onLost);
					return () => {};
				},
			});
			await place();
			await vi.advanceTimersByTimeAsync(300);
			const before = storage.held.saved;
			lose();
			await place();
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved).toBe(before);
			expect(session.store.get()).toMatchObject({
				status: "failed",
				unsaved: "moved",
			});
		});

		it("알 수 없는 모양의 저장 값은 버리고 빈 문서로 시작한다", async () => {
			const storage = memoryStorage({
				document: { old: 1 },
				images: new Map(),
			});
			const { current, session } = await startSession(storage);
			expect(current().sheets).toStrictEqual([]);
			expect(session.store.get().status).toBe("saved");
		});

		it("파일이 사라진 이미지는 문서에서 뺀다", async () => {
			const storage = memoryStorage();
			const { place } = await startSession(storage);
			await place();
			await vi.advanceTimersByTimeAsync(300);
			storage.held.saved = {
				document: storage.held.saved?.document,
				images: new Map(),
			};
			const { current } = await startSession(storage);
			expect(current()).toMatchObject({ images: [], sheets: [] });
		});

		it("파일이 일부만 사라지면 남은 이미지는 제자리를 지킨다", async () => {
			const storage = memoryStorage();
			const first = await startSession(storage);
			await first.place(3);
			await vi.advanceTimersByTimeAsync(300);
			const [, kept] = first.current().images;
			storage.held.saved = {
				document: storage.held.saved?.document,
				images: new Map([[kept?.id ?? "", poster()]]),
			};
			const { current } = await startSession(storage);
			expect(current().images).toStrictEqual([kept]);
			expect(current().sheets).toHaveLength(1);
			expect(current().sheets[0]?.slots).toMatchObject([
				{ image: 0 },
				{ image: 0 },
			]);
		});

		it("저장소를 쓸 수 없어도 편집할 수 있고 실패를 알린다", async () => {
			const { current, place, session } = await startSession({
				claim: () => () => {},
				load: broken,
				save: broken,
			});
			expect(session.store.get().status).toBe("failed");
			await place();
			await vi.advanceTimersByTimeAsync(300);
			expect(current().sheets).toHaveLength(1);
			expect(session.store.get().status).toBe("failed");
		});
	});
});
