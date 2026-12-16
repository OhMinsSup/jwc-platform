import {
	createPlaywrightConfig,
	DEFAULT_SERVER_START_TIMEOUT_MS,
	isCiEnvironment,
} from "@jwc/playwright-config/base";
import { devices } from "@playwright/test";

/**
 * 공개 신청·관리자 인증 기능 E2E. 개발 서버를 별도 포트로 띄워 사용 중인 로컬 서버(5173)와
 * 겹치지 않게 하고, 응답은 메모리 저장소(SUBMISSION_STORE=memory)에 둬 Google Sheets에 쓰지 않는다.
 * 로컬 D1에는 E2E 전용 폼만 다시 넣는다 (e2e/seed.ts).
 */
const PORT = 5179;
const BASE_URL = `http://localhost:${PORT}`;
const IS_CI = isCiEnvironment();

export default createPlaywrightConfig({
	testDir: "./e2e",
	globalSetup: "./e2e/seed.ts",
	fullyParallel: false,
	forbidOnly: IS_CI,
	retries: IS_CI ? 1 : 0,
	reporter: IS_CI ? [["github"], ["list"]] : "list",
	use: {
		baseURL: BASE_URL,
		trace: "retain-on-failure",
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: {
		command: `pnpm exec vp dev --mode e2e --port ${PORT} --strictPort`,
		url: BASE_URL,
		reuseExistingServer: false,
		timeout: DEFAULT_SERVER_START_TIMEOUT_MS,
		// test:e2e가 config/env/test/defaults.env를 주입한다.
	},
});
