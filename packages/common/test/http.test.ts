import { describe, expect, it } from "vite-plus/test";

import { isRetryableStatus, NO_RESPONSE_STATUS } from "../src/http";

describe("다시 보낼 가치가 있는 상태", () => {
	it.each([
		[NO_RESPONSE_STATUS, true],
		[429, true],
		[500, true],
		[503, true],
		[200, false],
		[400, false],
		[404, false],
		[499, false],
	])("%i → %s", (status, retryable) => {
		expect(isRetryableStatus(status)).toBe(retryable);
	});
});
