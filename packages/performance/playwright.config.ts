import process from "node:process";

import {
	createPlaywrightConfig,
	DEFAULT_SERVER_START_TIMEOUT_MS,
} from "@jwc/playwright-config/base";
import { devices } from "@playwright/test";
import { z } from "zod";

import { PERFORMANCE_ORIGIN } from "./e2e/settings";

const settings = z
	.object({
		env: z.object({
			PERFORMANCE_SAMPLES: z.coerce.number().int().min(1).max(10).default(5),
		}),
	})
	.parse(process);

export default createPlaywrightConfig({
	testDir: "./e2e",
	globalSetup: "./e2e/seed.ts",
	workers: 1,
	retries: 0,
	timeout: 1_200_000,
	reporter: "list",
	metadata: { samples: settings.env.PERFORMANCE_SAMPLES },
	use: {
		...devices["Pixel 7"],
		actionTimeout: 15_000,
		navigationTimeout: 30_000,
		baseURL: PERFORMANCE_ORIGIN,
		trace: "off",
	},
	projects: [{ name: "mobile-production", use: { browserName: "chromium" } }],
	webServer: {
		command:
			"pnpm -C ../../apps/web exec vp build --mode performance && node e2e/configure-preview.mjs && node e2e/serve.mjs",
		url: `${PERFORMANCE_ORIGIN}/admin/login`,
		reuseExistingServer: false,
		timeout: DEFAULT_SERVER_START_TIMEOUT_MS,
		// test:performance가 config/env/performance/.dev.vars를 주입한다.
	},
});
