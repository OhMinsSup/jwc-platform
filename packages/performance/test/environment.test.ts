import { spawnSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const PACKAGE_DIR = fileURLToPath(new URL("../", import.meta.url));
const { PATH } = z
	.object({ env: z.object({ PATH: z.string() }) })
	.parse(process).env;

const PROBE = `console.log(JSON.stringify({
	siteUrl: process.env.SITE_URL,
	memory: process.env.SUBMISSION_STORE === "memory",
	noSms: process.env.SMS_MODE === "log" && !process.env.SOLAPI_API_SECRET,
	noGoogle: process.env.GOOGLE_PRIVATE_KEY === "unused-in-memory-store",
	noAnalytics: !process.env.POSTHOG_KEY,
	noTurnstile: !process.env.TURNSTILE_SECRET_KEY,
	noDeploy: !process.env.CLOUDFLARE_API_TOKEN && !process.env.VOID_TOKEN
}));`;

describe("성능 검사 오프라인 환경 선택", () => {
	it("with-env:performance는 공개 성능 더미 설정만 주입한다", () => {
		const result = spawnSync(
			"pnpm",
			["with-env:performance", "node", "--input-type=module", "--eval", PROBE],
			{
				cwd: PACKAGE_DIR,
				encoding: "utf-8",
				env: {
					PATH,
					SUBMISSION_STORE: "sheets",
					SMS_MODE: "live",
					SOLAPI_API_SECRET: "test-inherited-sms",
					GOOGLE_PRIVATE_KEY: "test-inherited-google",
					POSTHOG_KEY: "test-inherited-analytics",
					TURNSTILE_SECRET_KEY: "test-inherited-turnstile",
					CLOUDFLARE_API_TOKEN: "test-inherited-cloudflare",
					VOID_TOKEN: "test-inherited-void",
					SITE_URL: "https://inherited.example.org",
				},
			},
		);
		expect(result.status).toBe(0);
		expect(result.stdout).toContain(
			JSON.stringify({
				siteUrl: "http://localhost:5181",
				memory: true,
				noSms: true,
				noGoogle: true,
				noAnalytics: true,
				noTurnstile: true,
				noDeploy: true,
			}),
		);
	});
});
