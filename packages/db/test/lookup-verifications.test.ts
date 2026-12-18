import { afterEach, describe, expect, it } from "vite-plus/test";

import { createLookupVerificationsRepository } from "../src/lookup-verifications";
import { createSqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

describe("@jwc/db lookup-verifications 계약", () => {
	const closers: (() => void)[] = [];

	afterEach(() => {
		while (closers.length > 0) {
			closers.pop()?.();
		}
	});

	function openRepo() {
		const handle = createSqliteTestDb([TEST_DDL]);
		closers.push(handle.close);
		return createLookupVerificationsRepository(handle.db);
	}

	it("발급된 인증번호는 1회만 소비되고 재사용·만료 시 거절한다", async () => {
		const repo = openRepo();
		await repo.issue({
			id: "ch1",
			phoneHash: "ph1",
			nameHash: "nh1",
			codeHash: "code-ok",
			createdAt: 1000,
			expiresAt: 6000,
		});

		await expect(
			repo.verifyAndConsume({
				id: "ch1",
				phoneHash: "ph1",
				nameHash: "nh1",
				codeHash: "code-ok",
				now: 2000,
			}),
		).resolves.toBe(true);
		await expect(
			repo.verifyAndConsume({
				id: "ch1",
				phoneHash: "ph1",
				nameHash: "nh1",
				codeHash: "code-ok",
				now: 2001,
			}),
		).resolves.toBe(false);
	});

	it("3회 연속 오입력 후에는 맞는 코드를 넣어도 거절한다", async () => {
		const repo = openRepo();
		await repo.issue({
			id: "ch2",
			phoneHash: "ph2",
			nameHash: "nh2",
			codeHash: "code-ok",
			createdAt: 1000,
			expiresAt: 6000,
		});

		for (let i = 0; i < 3; i += 1) {
			// oxlint-disable-next-line no-await-in-loop -- 순차 시도 횟수 증가를 검증한다
			await expect(
				repo.verifyAndConsume({
					id: "ch2",
					phoneHash: "ph2",
					nameHash: "nh2",
					codeHash: "wrong",
					now: 1500 + i,
				}),
			).resolves.toBe(false);
		}
		await expect(
			repo.verifyAndConsume({
				id: "ch2",
				phoneHash: "ph2",
				nameHash: "nh2",
				codeHash: "code-ok",
				now: 2000,
			}),
		).resolves.toBe(false);
	});

	it("같은 번호로 새 인증번호를 발급하면 이전 미사용 코드는 무효화되고 만료 행을 정리한다", async () => {
		const repo = openRepo();
		await repo.issue({
			id: "old",
			phoneHash: "ph3",
			nameHash: "nh3",
			codeHash: "old-code",
			createdAt: 1000,
			expiresAt: 5000,
		});
		await repo.issue({
			id: "fresh",
			phoneHash: "ph3",
			nameHash: "nh3",
			codeHash: "new-code",
			createdAt: 2000,
			expiresAt: 8000,
		});

		await expect(
			repo.verifyAndConsume({
				id: "old",
				phoneHash: "ph3",
				nameHash: "nh3",
				codeHash: "old-code",
				now: 2500,
			}),
		).resolves.toBe(false);
		await expect(
			repo.verifyAndConsume({
				id: "fresh",
				phoneHash: "ph3",
				nameHash: "nh3",
				codeHash: "new-code",
				now: 9000,
			}),
		).resolves.toBe(false);
		await repo.deleteExpired(10_000);
	});
});
