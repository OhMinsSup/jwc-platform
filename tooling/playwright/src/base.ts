import process from "node:process";

import { defineConfig } from "@playwright/test";
import type { PlaywrightTestConfig } from "@playwright/test";
import { z } from "zod";

export const PLAYWRIGHT_LOCALE = "ko-KR";
export const PLAYWRIGHT_TIMEZONE = "Asia/Seoul";
export const DEFAULT_SERVER_START_TIMEOUT_MS = 120_000;

const CiEnvSchema = z.object({
	env: z.object({
		CI: z.string().optional(),
	}),
});

/** Workers 선언의 process:any와 분리해 Node 환경의 CI 여부를 경계에서 판별한다. */
export function isCiEnvironment(input: unknown = process): boolean {
	return Boolean(CiEnvSchema.parse(input).env.CI);
}

/** 워크스페이스 공용 로캘·시간대 기본값을 합쳐 Playwright 설정을 만든다. */
export function createPlaywrightConfig(
	config: PlaywrightTestConfig,
): PlaywrightTestConfig {
	return defineConfig({
		...config,
		use: {
			locale: PLAYWRIGHT_LOCALE,
			timezoneId: PLAYWRIGHT_TIMEZONE,
			...config.use,
		},
	});
}
