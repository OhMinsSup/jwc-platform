import type { KnipConfig } from "knip";

/**
 * knip: 쓰이지 않는 파일 / export / 의존성 탐지 (`pnpm check:unused`).
 *
 * 대부분의 entry는 knip 플러그인이 설정 파일(vite, vitest, tanstack router 등)에서 스스로 찾는다.
 * 여기에는 플러그인이 찾지 못하는 entry와 정적 import 밖에서 쓰이는 것만, 이유와 함께 적는다.
 * "안 쓰는데 남겨 둔" 코드를 숨기려고 ignore를 늘리지 않는다. 그런 것은 지우거나 리포트에 남긴다.
 */
const config: KnipConfig = {
	// 에이전트 스킬 (외부 원본을 그대로 커밋, 레포 코드가 아님)
	ignore: [".agents/**"],
	workspaces: {
		".": {
			// 문서·에이전트 안내에서 CLI로만 부르는 진입점·도구 (정적 import 없음)
			entry: ["scripts/security/cli.ts"],
			ignoreDependencies: ["@tanstack/intent", "sfw"],
		},
		"apps/web": {
			entry: [
				// void가 정적으로 읽는 런타임 진입점 (워커, 환경 스키마, 큐/크론 소비자)
				"server.ts",
				"void.config.ts",
				"env.ts",
				"queues/*.ts",
				"crons/*.ts",
				// drizzle 스키마 (void db generate가 읽는다)
				"db/schema.ts",
				// 파일 라우트 (TanStack Router가 디렉터리를 스캔한다)
				"src/routes/**/*.{ts,tsx}",
			],
			project: ["**/*.{ts,tsx,css}"],
		},
		"packages/performance": {
			// database.ts가 apps/web 작업 디렉터리에서 apps/web에 설치된 void CLI를 호출한다
			ignoreBinaries: ["void"],
		},
	},
};

export default config;
