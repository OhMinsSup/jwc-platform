import { NO_RESPONSE_STATUS } from "@jwc/common/http";
import { hangingFetch, rejectionOf } from "@jwc/common/testing";
import { describe, expect, it, vi } from "vite-plus/test";

import {
	createSheetsClient,
	DEFAULT_RETRY,
	SheetsApiError,
} from "../src/sheets-client";

function clientOver(fetchImpl: typeof fetch) {
	const sleep = vi
		.fn<(ms: number) => Promise<void>>()
		.mockResolvedValue(undefined);
	const client = createSheetsClient(
		"id",
		() => Promise.resolve("t"),
		fetchImpl,
		{ ...DEFAULT_RETRY, sleep },
	);
	return { client, sleep };
}

describe("Sheets 서버의 응답을 받지 못할 때", () => {
	it("끊긴 읽기는 다시 보내고, 끊긴 행 추가는 다시 보내지 않는다", async () => {
		const offline = vi
			.fn<typeof fetch>()
			.mockRejectedValue(new TypeError("fetch failed"));
		const { client } = clientOver(offline);

		const read = await rejectionOf(client.getValues("'a'!1:1"), SheetsApiError);
		expect(read.status).toBe(NO_RESPONSE_STATUS);
		expect(read.retryable).toBe(true);
		expect(offline).toHaveBeenCalledTimes(DEFAULT_RETRY.maxAttempts);

		offline.mockClear();
		await rejectionOf(
			client.appendValues("'a'!A1:B1", [["x"]]),
			SheetsApiError,
		);
		expect(offline).toHaveBeenCalledOnce();
	});

	it("신호가 멈추면 걸려 있던 요청을 끊고 다시 보내지 않는다", async () => {
		const stop = new AbortController();
		const onCall = vi.fn<() => void>(() => {
			queueMicrotask(() => stop.abort());
		});
		const { client, sleep } = clientOver(hangingFetch(onCall));
		const error = await rejectionOf(
			client.withSignal(stop.signal).getValues("'a'!1:1"),
			SheetsApiError,
		);
		expect(error.status).toBe(NO_RESPONSE_STATUS);
		expect(onCall).toHaveBeenCalledOnce();
		expect(sleep).not.toHaveBeenCalled();
	});
});
