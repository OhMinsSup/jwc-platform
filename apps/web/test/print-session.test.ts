import type { PrintDocument } from "@jwc/print-editor/document";
import { changePlacement, removeImage } from "@jwc/print-editor/edits";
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
	return { held, load: () => Promise.resolve(held.saved), save };
}

const decode = (): Promise<Size | null> =>
	Promise.resolve({ height: 2, width: 1 });
const broken = () => Promise.reject(new Error("막힘"));
const poster = () => new File(["poster"], "poster.png", { type: "image/png" });

async function startSession(storage: PrintStorage, decoder = decode) {
	const session = createPrintSession({ decode: decoder, storage });
	const stop = session.start();
	await vi.advanceTimersByTimeAsync(0);
	const current = (): PrintDocument => session.store.get().history.present;
	return { current, session, stop };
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
			await first.session.addFiles([poster()]);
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
			const { session, stop } = await startSession(storage);
			await session.addFiles([poster()]);
			stop();
			await vi.advanceTimersByTimeAsync(0);
			expect(storage.held.saved?.images.size).toBe(1);
		});

		it("뺀 이미지는 저장소에서도 사라지고 되돌리면 다시 저장한다", async () => {
			const storage = memoryStorage();
			const { current, session } = await startSession(storage);
			await session.addFiles([poster()]);
			const id = current().images[0]?.id ?? "";
			session.edit((doc) => removeImage(doc, 0));
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved?.images.has(id)).toBe(false);
			session.undo();
			await vi.advanceTimersByTimeAsync(300);
			expect(storage.held.saved?.images.has(id)).toBe(true);
			expect(current().sheets).toHaveLength(1);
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
			const { current, session } = await startSession(memoryStorage());
			await session.addFiles([poster()]);
			session.select({ sheetId: current().sheets[0]?.id ?? 0, slot: 0 });
			session.undo();
			expect(session.store.get().selection).toBeNull();
		});
	});

	describe("저장소 문제", () => {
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
			const { session } = await startSession(storage);
			await session.addFiles([poster()]);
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
			await first.session.addFiles([poster(), poster(), poster()]);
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
			const { current, session } = await startSession({
				load: broken,
				save: broken,
			});
			expect(session.store.get().status).toBe("failed");
			await session.addFiles([poster()]);
			await vi.advanceTimersByTimeAsync(300);
			expect(current().sheets).toHaveLength(1);
			expect(session.store.get().status).toBe("failed");
		});
	});
});
