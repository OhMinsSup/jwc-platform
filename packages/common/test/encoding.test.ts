import { describe, expect, it } from "vite-plus/test";

import { bytesToHex, hexToBytes } from "../src/encoding";

describe("hex 인코딩", () => {
	it("바이트 → hex → 바이트가 그대로 돌아온다", () => {
		const bytes = Uint8Array.from([0, 1, 127, 128, 254, 255]);
		const hex = bytesToHex(bytes);
		expect(hex).toBe("00017f80feff");
		expect(hexToBytes(hex)).toStrictEqual(bytes);
	});

	it("홀수 길이·hex 밖 글자는 거절한다", () => {
		expect(() => hexToBytes("abc")).toThrow("hex");
		expect(() => hexToBytes("zz")).toThrow("hex");
	});
});
