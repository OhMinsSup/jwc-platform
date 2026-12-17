import { describe, expect, it } from "vite-plus/test";

import {
	IDEMPOTENCY_TTL_MS,
	openIdempotencyStore,
} from "../../src/server/idempotency";

const REPLY = { status: 200, body: { messageId: "M1" } };

describe("중복 요청 기억 (SQLite)", () => {
	it("저장한 결과를 같은 키로 찾는다", () => {
		const store = openIdempotencyStore(":memory:");
		store.save("k1", REPLY, 0);
		expect(store.lookup("k1", 1)).toStrictEqual(REPLY);
		expect(store.lookup("k2", 1)).toBeNull();
	});

	it("24시간이 지나면 잊는다", () => {
		const store = openIdempotencyStore(":memory:");
		store.save("k1", REPLY, 0);
		expect(store.lookup("k1", IDEMPOTENCY_TTL_MS - 1)).toStrictEqual(REPLY);
		expect(store.lookup("k1", IDEMPOTENCY_TTL_MS)).toBeNull();
	});

	it("같은 키를 다시 저장하면 나중 결과로 바꾼다", () => {
		const store = openIdempotencyStore(":memory:");
		store.save("k1", REPLY, 0);
		store.save(
			"k1",
			{ status: 400, body: { error: "upstream", upstreamStatus: 400 } },
			1,
		);
		expect(store.lookup("k1", 2)?.status).toBe(400);
	});

	it("오래된 기록은 저장할 때 지운다", () => {
		const store = openIdempotencyStore(":memory:");
		store.save("old", REPLY, 0);
		store.save("new", REPLY, IDEMPOTENCY_TTL_MS + 1);
		expect(store.size()).toBe(1);
	});

	it("상태 확인은 열려 있으면 true, 닫은 뒤에는 false", () => {
		const store = openIdempotencyStore(":memory:");
		expect(store.ping()).toBe(true);
		store.close();
		expect(store.ping()).toBe(false);
		store.close();
	});
});
