import { spawn } from "node:child_process";
import { closeSync, openSync, writeFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_TIMEOUT_MS = 600_000;

export interface ExecutionContext {
	directory: string;
	name: string;
	root: string;
	env: NodeJS.ProcessEnv;
	timeout?: number;
}

function openLogFds(context: ExecutionContext): [number, number] {
	const stdout = openSync(
		path.join(context.directory, `${context.name}.json`),
		"w",
		0o600,
	);
	try {
		const stderr = openSync(
			path.join(context.directory, `${context.name}.log`),
			"w",
			0o600,
		);
		return [stdout, stderr];
	} catch (error) {
		closeSync(stdout);
		throw error;
	}
}

export function execute(
	command: string,
	args: string[],
	context: ExecutionContext,
): Promise<number> {
	const [stdout, stderr] = openLogFds(context);
	const { promise, resolve } = Promise.withResolvers<number>();
	const child = spawn(command, args, {
		cwd: context.root,
		env: context.env,
		stdio: ["ignore", stdout, stderr],
	});
	let failed = false;
	let settled = false;
	const timer = setTimeout(() => {
		failed = true;
		child.kill("SIGKILL");
	}, context.timeout ?? DEFAULT_TIMEOUT_MS);
	const finish = (code: number | null) => {
		if (settled) {
			return;
		}
		settled = true;
		clearTimeout(timer);
		closeSync(stdout);
		closeSync(stderr);
		resolve(failed ? 2 : (code ?? 2));
	};
	child.once("error", (error) => {
		failed = true;
		const code =
			"code" in error && typeof error.code === "string"
				? error.code
				: "UNKNOWN";
		writeFileSync(stderr, `도구 실행 실패: ${code}\n`);
		finish(2);
	});
	child.once("close", finish);
	return promise;
}
