import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { RelayReply } from "@jwc/sms/relay";
import * as kitApi from "drizzle-kit/api";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { replies } from "../../src/server/db/schema";
import { openRelaySqlite } from "../../src/server/db/sqlite";
import { IDEMPOTENCY_TTL_MS } from "../../src/server/idempotency";
import { MIGRATIONS_FOLDER, openTestStore } from "./test-store";

const REPLY = { status: 200, body: { messageId: "M1" } };

/** drizzle-kit/api 타입 선언은 zod 3 타입에 기대어 이 저장소(zod 4)에서 풀리지 않는다. 쓰는 두 함수만 좁혀 받는다 */
interface SnapshotDiff {
	generateSQLiteDrizzleJson: (
		imports: Record<string, unknown>,
	) => Promise<unknown>;
	generateSQLiteMigration: (prev: unknown, cur: unknown) => Promise<string[]>;
}
const kit: SnapshotDiff = kitApi;

const JournalSchema = z.object({
	entries: z.array(z.object({ idx: z.number() })).min(1),
});

const tempDirs: string[] = [];

function tempDbFile(): string {
	const dir = mkdtempSync(path.join(tmpdir(), "sms-relay-db-"));
	tempDirs.push(dir);
	return path.join(dir, "relay.sqlite");
}

function readMigrationJson(file: string): unknown {
	return JSON.parse(readFileSync(path.join(MIGRATIONS_FOLDER, file), "utf-8"));
}

function lastSnapshot(): unknown {
	const { entries } = JournalSchema.parse(
		readMigrationJson("meta/_journal.json"),
	);
	const last = entries.at(-1)?.idx ?? 0;
	return readMigrationJson(
		`meta/${String(last).padStart(4, "0")}_snapshot.json`,
	);
}

describe("중복 요청 기억 (SQLite · Drizzle)", () => {
	it("저장한 결과를 같은 키로 찾는다", async () => {
		const store = await openTestStore();
		await store.save("k1", REPLY, 0);
		await expect(store.lookup("k1", 1)).resolves.toStrictEqual(REPLY);
		await expect(store.lookup("k2", 1)).resolves.toBeNull();
	});

	it("24시간이 지나면 잊는다", async () => {
		const store = await openTestStore();
		await store.save("k1", REPLY, 0);
		await expect(
			store.lookup("k1", IDEMPOTENCY_TTL_MS - 1),
		).resolves.toStrictEqual(REPLY);
		await expect(store.lookup("k1", IDEMPOTENCY_TTL_MS)).resolves.toBeNull();
	});

	it("같은 키를 다시 저장하면 나중 결과로 바꾼다", async () => {
		const store = await openTestStore();
		await store.save("k1", REPLY, 0);
		const rejected: RelayReply = {
			status: 400,
			body: { error: "upstream", upstreamStatus: 400 },
		};
		await store.save("k1", rejected, 1);
		await expect(store.lookup("k1", 2)).resolves.toStrictEqual(rejected);
	});

	it("오래된 기록은 저장할 때 지운다", async () => {
		const store = await openTestStore();
		await store.save("old", REPLY, 0);
		await store.save("new", REPLY, IDEMPOTENCY_TTL_MS + 1);
		await expect(store.lookup("old", 1)).resolves.toBeNull();
		await expect(
			store.lookup("new", IDEMPOTENCY_TTL_MS + 2),
		).resolves.toStrictEqual(REPLY);
	});

	it("상태 확인은 열려 있으면 true, 닫은 뒤에는 false", async () => {
		const store = await openTestStore();
		await expect(store.ping()).resolves.toBe(true);
		store.close();
		await expect(store.ping()).resolves.toBe(false);
		store.close();
	});
});

describe("SQLite 파일과 마이그레이션", () => {
	afterEach(() => {
		for (const dir of tempDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("파일을 다시 열면 마이그레이션을 다시 적용하지 않고 기록이 남아 있다", async () => {
		const file = tempDbFile();
		const first = await openTestStore(file);
		await first.save("k1", REPLY, 0);
		first.close();

		const second = await openTestStore(file);
		await expect(second.lookup("k1", 1)).resolves.toStrictEqual(REPLY);
		second.close();
	});

	it("마이그레이션 폴더가 없으면 열지 못한다", async () => {
		await expect(
			openRelaySqlite(":memory:", path.join(tmpdir(), "no-such-migrations")),
		).rejects.toThrow("_journal.json");
	});

	it("스키마와 마지막 마이그레이션이 같다 (바꿨다면 pnpm -C apps/sms-relay db:generate)", async () => {
		const current = await kit.generateSQLiteDrizzleJson({ replies });
		await expect(
			kit.generateSQLiteMigration(lastSnapshot(), current),
		).resolves.toStrictEqual([]);
	});
});
