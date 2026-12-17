import { recordingFetch } from "@jwc/common/testing";
import { describe, expect, it } from "vite-plus/test";

import { selectSmsSender } from "../src/platform/server/sms-transport";
import type { SmsEnv } from "../src/platform/server/sms-transport";

const LIVE_SOLAPI: SmsEnv = {
	SMS_MODE: "live",
	SMS_TRANSPORT: "solapi",
	SOLAPI_API_KEY: "key",
	SOLAPI_API_SECRET: "secret",
	SOLAPI_SENDER: "0212345678",
};

const LIVE_RELAY: SmsEnv = {
	SMS_MODE: "live",
	SMS_TRANSPORT: "relay",
	SMS_RELAY_URL: "https://relay.example.org",
	SMS_RELAY_SECRET: "relay-secret-for-tests-only-0123456789",
};

function sentUrls(responses: number) {
	const fake = recordingFetch(
		Array.from({ length: responses }, () => Response.json({ messageId: "M1" })),
	);
	return { impl: fake.impl, urls: () => fake.calls.map((call) => call.url) };
}

describe(selectSmsSender, () => {
	it("log 모드는 어떤 경로든 보내지 않는다", async () => {
		const fake = sentUrls(1);
		for (const env of [LIVE_SOLAPI, LIVE_RELAY]) {
			const sender = selectSmsSender(
				{ ...env, SMS_MODE: "log" },
				{ fetch: fake.impl },
			);
			// oxlint-disable-next-line no-await-in-loop -- 경로마다 차례로 확인한다
			await expect(sender.send("01012345678", "x")).resolves.toStrictEqual({
				messageId: "logged",
			});
		}
		expect(fake.urls()).toStrictEqual([]);
	});

	it.each([
		{ env: LIVE_SOLAPI, url: "https://api.solapi.com/messages/v4/send" },
		{ env: LIVE_RELAY, url: "https://relay.example.org/send" },
	])(
		"live 모드는 SMS_TRANSPORT=$env.SMS_TRANSPORT 경로로 보낸다",
		async ({ env, url }) => {
			const fake = sentUrls(1);
			await selectSmsSender(env, { fetch: fake.impl }).send("01012345678", "x");
			expect(fake.urls()).toStrictEqual([url]);
		},
	);

	it.each([
		{
			env: { ...LIVE_SOLAPI, SOLAPI_SENDER: "" },
			message:
				"SMS_TRANSPORT=solapi 에는 SOLAPI_API_KEY / SOLAPI_API_SECRET / SOLAPI_SENDER 가 필요합니다",
		},
		{
			env: { ...LIVE_RELAY, SMS_RELAY_SECRET: undefined },
			message:
				"SMS_TRANSPORT=relay 에는 SMS_RELAY_URL / SMS_RELAY_SECRET 가 필요합니다",
		},
	])(
		"필요한 설정이 빠지면 이름을 알려 주며 거절한다: $message",
		({ env, message }) => {
			expect(() => selectSmsSender(env)).toThrow(message);
		},
	);

	it.each(["http://relay.example.org", "relay.example.org"])(
		"SMS_RELAY_URL이 https 주소가 아니면 거절한다: %s",
		(url) => {
			expect(() =>
				selectSmsSender({ ...LIVE_RELAY, SMS_RELAY_URL: url }),
			).toThrow("SMS_RELAY_URL 은 https 주소여야 합니다");
		},
	);
});
