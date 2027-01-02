import { describe, expect, it } from "vite-plus/test";

import { keysOf, sameData } from "../src/object";

describe(keysOf, () => {
	it("returns the declared keys in insertion order", () => {
		const record = { draft: 1, open: 2, closed: 3 } as const;
		expect(keysOf(record)).toStrictEqual(["draft", "open", "closed"]);
	});

	it("returns an empty list for an empty record", () => {
		expect(keysOf({})).toStrictEqual([]);
	});
});

describe(sameData, () => {
	it.each([
		["키 순서만 다르다", { a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }],
		["undefined인 키는 없는 키와 같다", { a: 1, b: undefined }, { a: 1 }],
		["깊은 곳까지 같다", { a: [{ b: null }] }, { a: [{ b: null }] }],
	])("%s → 같다", (_name, left, right) => {
		expect(sameData(left, right)).toBe(true);
		expect(sameData(right, left)).toBe(true);
	});

	it.each([
		["배열 순서가 다르다", [1, 2], [2, 1]],
		["배열과 객체는 다르다", [], {}],
		["값이 다르다", { a: { b: 1 } }, { a: { b: 2 } }],
		["키 이름이 다르다", { a: 1 }, { b: 1 }],
		["null과 빈 객체는 다르다", null, {}],
	])("%s → 다르다", (_name, left, right) => {
		expect(sameData(left, right)).toBe(false);
		expect(sameData(right, left)).toBe(false);
	});
});
