import { describe, expect, it } from "vite-plus/test";

import { readConfig } from "../../src/platform/config";

function configError(env: Record<string, string | undefined>): string {
	try {
		readConfig(env);
	} catch (error) {
		return String(error);
	}
	return "";
}

const BASE = {
	SOLAPI_API_KEY: "key",
	SOLAPI_API_SECRET: "api-secret-value",
	SOLAPI_SENDER: "0212345678",
	SMS_RELAY_SECRET: "x".repeat(32),
};

describe("중계 서버 설정", () => {
	it("필수 값과 기본값을 읽는다", () => {
		expect(readConfig(BASE)).toStrictEqual({
			solapi: { apiKey: "key", apiSecret: "api-secret-value" },
			sender: "0212345678",
			relaySecret: "x".repeat(32),
			port: 8787,
			databasePath: "/data/relay.sqlite",
		});
	});

	it("포트와 DB 경로를 바꿀 수 있다", () => {
		const config = readConfig({
			...BASE,
			PORT: "9000",
			DATABASE_PATH: "/tmp/r.sqlite",
		});
		expect(config.port).toBe(9000);
		expect(config.databasePath).toBe("/tmp/r.sqlite");
	});

	it("빠지거나 약한 값은 이름만 알려 주고 값은 오류에 넣지 않는다", () => {
		const env = {
			...BASE,
			SOLAPI_API_KEY: undefined,
			SMS_RELAY_SECRET: "short-secret-value",
		};
		expect(() => readConfig(env)).toThrow(
			"설정을 확인하세요: SOLAPI_API_KEY, SMS_RELAY_SECRET",
		);
		expect(configError(env)).not.toContain("short-secret-value");
	});
});
