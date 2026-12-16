import { defineConfig } from "vite-plus";

/** 단위 테스트는 집계/라우트 커버리지/환경 선택만 검증하며 Playwright 스펙(e2e/*.spec.ts)은 제외한다 */
export default defineConfig({
	test: { include: ["test/**/*.test.ts"], environment: "node" },
});
