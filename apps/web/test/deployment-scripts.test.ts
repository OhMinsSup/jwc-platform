import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PRODUCTION_ENV = "config/env/production/.env";
const SCRIPTS = z.object({ scripts: z.record(z.string(), z.string()) });
/** 배포 작업: 루트는 Vite+ 작업 실행기(vp run)로 앱 스크립트를 캐시 없이 호출한다 */
const DEPLOY_TASKS = ["env:sync", "deploy", "deploy:production"] as const;

function scriptsOf(relativePath: string) {
	const file = new URL(`../../../${relativePath}`, import.meta.url);
	return SCRIPTS.parse(JSON.parse(readFileSync(file, "utf-8"))).scripts;
}

/** env.ts에 선언된 키 (void secret sync는 선언되지 않은 키를 거절한다) */
function declaredEnvKeys() {
	const source = readFileSync(new URL("../env.ts", import.meta.url), "utf-8");
	return new Set(
		[...source.matchAll(/^\t(?<key>[A-Z][A-Z0-9_]*):/gmu)].map(
			(m) => m.groups?.key,
		),
	);
}

/** 예시·더미 파일의 키 이름만 (값은 읽지 않는다) */
function envFileKeys(relativePath: string) {
	const source = readFileSync(`${ROOT}${relativePath}`, "utf-8");
	return [...source.matchAll(/^(?<key>[A-Z][A-Z0-9_]*)=/gmu)].map(
		(m) => m.groups?.key,
	);
}

const EXAMPLE_ENV_FILES = [
	"config/env/development/.env.example",
	`${PRODUCTION_ENV}.example`,
] as const;

const DUMMY_ENV_FILES = [
	"config/env/test/defaults.env",
	"config/env/performance/.dev.vars",
] as const;

/** 중계 서버(SMS_TRANSPORT=relay) 기본 구성에서는 Worker 예시 파일에서 생략하는 직접 발송 전용 선택 키 */
const RELAY_OMITTED_EXAMPLE_KEYS = new Set([
	"SOLAPI_API_KEY",
	"SOLAPI_API_SECRET",
	"SOLAPI_SENDER",
]);

describe("운영 비밀값 동기화와 배포 스크립트", () => {
	it("env:sync는 운영 파일 하나만 Worker Secrets로 올린다", () => {
		expect(scriptsOf("apps/web/package.json")["env:sync"]).toBe(
			`void secret sync ../../${PRODUCTION_ENV}`,
		);
	});

	it("deploy:production은 동기화가 성공한 뒤에만 배포한다", () => {
		// `pnpm deploy`는 pnpm 내장 명령이라 스크립트를 부르려면 `pnpm run`이 필요하다.
		expect(scriptsOf("apps/web/package.json")["deploy:production"]).toBe(
			"pnpm run env:sync && pnpm run deploy",
		);
	});

	it("루트는 Vite+ 작업 실행기(vp run --no-cache)로 앱 배포 스크립트를 부른다", () => {
		const root = scriptsOf("package.json");
		expect(DEPLOY_TASKS.map((task) => root[task])).toStrictEqual(
			DEPLOY_TASKS.map((task) => `vp run -F web --no-cache ${task}`),
		);
	});

	it("운영 파일은 Git 추적에서 빠져 있다", () => {
		const ignored = spawnSync("git", ["check-ignore", "-q", PRODUCTION_ENV], {
			cwd: ROOT,
		});
		expect(ignored.status).toBe(0);
	});

	it("개발·운영 예시 파일의 키 집합이 env.ts 선언(직접 발송 선택 키 제외)과 일치한다", () => {
		const declared = declaredEnvKeys();
		for (const file of EXAMPLE_ENV_FILES) {
			const keys = envFileKeys(file);
			const keySet = new Set(keys);
			expect(keys.length).toBeGreaterThan(0);
			expect(keys.filter((key) => !declared.has(key))).toStrictEqual([]);
			expect(
				[...declared].filter(
					(key) =>
						key !== undefined &&
						!RELAY_OMITTED_EXAMPLE_KEYS.has(key) &&
						!keySet.has(key),
				),
			).toStrictEqual([]);
		}
	});

	it("E2E·성능 공개 더미 파일이 env.ts의 모든 키를 포함한다", () => {
		const declared = declaredEnvKeys();
		for (const file of DUMMY_ENV_FILES) {
			const keySet = new Set(envFileKeys(file));
			expect([...declared].filter((key) => !keySet.has(key))).toStrictEqual([]);
		}
	});
});
