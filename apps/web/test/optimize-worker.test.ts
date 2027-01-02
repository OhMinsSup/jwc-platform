import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

const photo = new Blob(["original photo"]);
const small = new Blob(["small"]);
const OPAQUE = 255;

/** 워커가 받는 일 하나를 시키고 답을 돌려준다. alpha는 흰 바탕을 칠한 뒤 읽은 불투명도 */
async function reply(alpha: number) {
	const answered = vi.fn<(made: Blob | null) => void>();
	const context = {
		drawImage: () => {},
		fillRect: () => {},
		getImageData: () => ({ data: [OPAQUE, OPAQUE, OPAQUE, alpha] }),
	};
	const scope = new EventTarget();
	vi.stubGlobal("addEventListener", scope.addEventListener.bind(scope));
	vi.stubGlobal("postMessage", answered);
	vi.stubGlobal("createImageBitmap", () =>
		Promise.resolve({ close: () => {}, height: 200, width: 100 }),
	);
	vi.stubGlobal("OffscreenCanvas", function FakeCanvas() {
		return {
			convertToBlob: () => Promise.resolve(small),
			getContext: () => context,
		};
	});
	await import("../src/features/widgets/ui/print/optimize.worker");
	const data = { blob: photo, compression: 0.9, height: 100, width: 50 };
	scope.dispatchEvent(new MessageEvent("message", { data }));
	await vi.waitFor(() => expect(answered).toHaveBeenCalledOnce());
	return answered.mock.lastCall?.[0];
}

describe("이미지 줄이는 워커", () => {
	beforeEach(() => {
		vi.resetModules();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("줄인 이미지를 돌려준다", async () => {
		await expect(reply(OPAQUE)).resolves.toBe(small);
	});

	it("캔버스가 너무 커서 아무것도 그려지지 않으면 원본을 쓰게 한다", async () => {
		await expect(reply(0)).resolves.toBeNull();
	});
});
