import { deriveDataKeys } from "@jwc/common/crypto";
import { bytesToBase64 } from "@jwc/common/encoding";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { bindSubmissionStore } from "@jwc/submission-store/bound";
import { createMemorySubmissionStore } from "@jwc/submission-store/memory";
import { describe, expect, it, vi } from "vite-plus/test";

import type { KeyState } from "../src/features/submissions/domain/submission-plan";
import { createSubmitter } from "../src/features/submissions/server/submit-runner";
import type { SubmitDeps } from "../src/features/submissions/server/submit-runner";

const OPEN_AT = Date.UTC(2026, 4, 1, 3, 0, 0);
const RAW = {
	is_vip: false,
	name: "홍길동",
	phone: "010-1234-5678",
	gender: "male",
	age_group: "y95",
	stay_type: "full",
	tf_team: ["praise"],
};

interface KeyRecord extends KeyState {
	writeLockUntil: number | null;
}

function makeMemoryKeys() {
	const byIdentity = new Map<string, KeyRecord>();
	const byId = new Map<string, KeyRecord>();
	return {
		byId,
		claimKey: (input: {
			editId?: string;
			formId: string;
			id: string;
			identityHash: string;
			now: number;
		}): Promise<KeyState | null> => {
			if (input.editId !== undefined) {
				const existing = byId.get(input.editId);
				if (
					!existing ||
					existing.storedAt === null ||
					byIdentity.get(input.identityHash)?.id !== existing.id
				) {
					return Promise.resolve(null);
				}
				existing.revision += 1;
				return Promise.resolve({
					id: existing.id,
					revision: existing.revision,
					createdAt: existing.createdAt,
					storedAt: existing.storedAt,
				});
			}
			const existing = byIdentity.get(input.identityHash);
			if (existing) {
				if (existing.storedAt !== null) {
					return Promise.resolve(null);
				}
				existing.revision += 1;
				return Promise.resolve({
					id: existing.id,
					revision: existing.revision,
					createdAt: existing.createdAt,
					storedAt: existing.storedAt,
				});
			}
			const row: KeyRecord = {
				id: input.id,
				revision: 1,
				createdAt: input.now,
				storedAt: null,
				writeLockUntil: null,
			};
			byIdentity.set(input.identityHash, row);
			byId.set(row.id, row);
			return Promise.resolve({
				id: row.id,
				revision: row.revision,
				createdAt: row.createdAt,
				storedAt: row.storedAt,
			});
		},
		acquireWriteLock: (id: string, now: number, ttlMs: number) => {
			const row = byId.get(id);
			if (!row || (row.writeLockUntil !== null && row.writeLockUntil >= now)) {
				return Promise.resolve(null);
			}
			row.writeLockUntil = now + ttlMs;
			return Promise.resolve({
				leaseUntil: row.writeLockUntil,
				storedAt: row.storedAt,
			});
		},
		markStored: (id: string, now: number, leaseUntil: number) => {
			const row = byId.get(id);
			if (row) {
				row.storedAt ??= now;
				if (row.writeLockUntil === leaseUntil) {
					row.writeLockUntil = null;
				}
			}
			return Promise.resolve();
		},
		releaseWriteLock: (id: string, leaseUntil: number) => {
			const row = byId.get(id);
			if (row && row.writeLockUntil === leaseUntil) {
				row.writeLockUntil = null;
			}
			return Promise.resolve();
		},
	};
}

function makeHarness(overrides: Partial<SubmitDeps> = {}) {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	const store = bindSubmissionStore(createMemorySubmissionStore(), {
		collection: "retreat",
		definition: parsed.definition,
	});
	const keys = makeMemoryKeys();
	const enqueue = vi
		.fn<SubmitDeps["enqueueNotification"]>()
		.mockResolvedValue(true);
	const keyPromise = deriveDataKeys(bytesToBase64(new Uint8Array(32).fill(5)));
	const submit = createSubmitter({
		acquireWriteLock: keys.acquireWriteLock,
		claimKey: keys.claimKey,
		clock: () => OPEN_AT,
		dataKeys: () => keyPromise,
		enqueueNotification: enqueue,
		loadForm: () =>
			Promise.resolve({
				form: { id: "f1", status: "open" },
				definition: parsed.definition,
				store,
			}),
		markStored: keys.markStored,
		releaseWriteLock: keys.releaseWriteLock,
		sleep: () => Promise.resolve(),
		...overrides,
	});
	return { submit, store, keys, enqueue };
}

describe(createSubmitter, () => {
	it("신규 제출은 저장·onCreate 알림, editId 없는 동일 연락처 재제출은 덮어쓰기·토큰 노출 없이 conflict로 거절한다", async () => {
		const h = makeHarness();
		const first = await h.submit("retreat", RAW, OPEN_AT);
		expect(first.isNew).toBe(true);
		await h.store.setPaid(first.submissionId, true);

		await expect(
			h.submit("retreat", { ...RAW, name: "공격자" }, OPEN_AT + 1000),
		).rejects.toMatchObject({ code: "conflict" });

		const stored = await h.store.get(first.submissionId);
		expect(stored?.paid).toBe(true);
		expect(stored?.answers.name).toBe("홍길동");
		expect(h.enqueue.mock.calls.map((c) => c[2].kind)).toStrictEqual([
			"onCreate",
		]);
	});

	it("수정하기(editId)로 재제출하면 기존 납입 여부를 보존하며 onUpdate 알림을 보낸다", async () => {
		const h = makeHarness();
		const first = await h.submit("retreat", RAW, OPEN_AT);
		await h.store.setPaid(first.submissionId, true);

		const edited = await h.submit(
			"retreat",
			{ ...RAW, name: "김철수" },
			OPEN_AT + 1000,
			first.submissionId,
		);
		expect(edited).toStrictEqual({
			submissionId: first.submissionId,
			isNew: false,
		});
		const stored = await h.store.get(first.submissionId);
		expect(stored?.paid).toBe(true);
		expect(stored?.answers.name).toBe("김철수");
		expect(h.enqueue.mock.calls.map((c) => c[2].kind)).toStrictEqual([
			"onCreate",
			"onUpdate",
		]);
	});

	it("신규 제출이 claimKey 당시 storedAt=null을 받았어도 락 획득 시 이미 저장 완료됐으면 락을 해제하고 conflict로 거절한다", async () => {
		const h = makeHarness();
		const first = await h.submit("retreat", RAW, OPEN_AT);
		await h.store.setPaid(first.submissionId, true);

		// 동시 요청 B가 editId 없이 storedAt=null을 쥐고 있었으나, 락 획득 시점에는 A가 이미 저장 완료한 상황
		const staleClaimSubmit = makeHarness({
			claimKey: () =>
				Promise.resolve({
					id: first.submissionId,
					revision: 2,
					createdAt: OPEN_AT,
					storedAt: null,
				}),
			acquireWriteLock: h.keys.acquireWriteLock,
			markStored: h.keys.markStored,
			releaseWriteLock: h.keys.releaseWriteLock,
			loadForm: () => {
				const parsed = parseFormDefinition(retreat2026Definition);
				if (!parsed.ok) {
					throw new Error("fixture invalid");
				}
				return Promise.resolve({
					form: { id: "f1", status: "open" },
					definition: parsed.definition,
					store: h.store,
				});
			},
		});
		await expect(
			staleClaimSubmit.submit(
				"retreat",
				{ ...RAW, name: "동시덮어쓰기" },
				OPEN_AT + 500,
			),
		).rejects.toMatchObject({ code: "conflict" });
		const stored = await h.store.get(first.submissionId);
		expect(stored?.paid).toBe(true);
		expect(stored?.answers.name).toBe("홍길동");
		expect(h.keys.byId.get(first.submissionId)?.writeLockUntil).toBeNull();
		expect(staleClaimSubmit.enqueue).not.toHaveBeenCalled();
	});

	it("수정하기(editId)는 가려진 전화번호 없이 보내도 저장된 번호로 같은 신청을 덮어쓴다", async () => {
		const h = makeHarness();
		const first = await h.submit("retreat", RAW, OPEN_AT);
		const { phone: _hidden, ...withoutPhone } = RAW;

		const edited = await h.submit(
			"retreat",
			{ ...withoutPhone, name: "김철수" },
			OPEN_AT + 1000,
			first.submissionId,
		);
		expect(edited).toStrictEqual({
			submissionId: first.submissionId,
			isNew: false,
		});
		const stored = await h.store.get(first.submissionId);
		expect(stored?.answers.name).toBe("김철수");
		expect(stored?.answers.phone).toBe("01012345678");
	});

	it("수정하기(editId)로 전화번호를 바꿔 보내도 저장된 번호를 지킨다", async () => {
		const h = makeHarness();
		const first = await h.submit("retreat", RAW, OPEN_AT);
		const edited = await h.submit(
			"retreat",
			{ ...RAW, phone: "010-9999-9999" },
			OPEN_AT + 1000,
			first.submissionId,
		);
		expect(edited.submissionId).toBe(first.submissionId);
		const stored = await h.store.get(first.submissionId);
		expect(stored?.answers.phone).toBe("01012345678");
	});

	it("이 신청서에 없는 editId면 not_found로 거절한다", async () => {
		const h = makeHarness();
		await expect(
			h.submit("retreat", RAW, OPEN_AT, "missing-submission-id"),
		).rejects.toMatchObject({ code: "not_found" });
	});

	it("저장소 쓰기가 실패하면 임대 락을 즉시 해제해 다음 시도가 막히지 않게 한다", async () => {
		const h = makeHarness();
		const failingStore = {
			...h.store,
			put: () => Promise.reject(new Error("sheets down")),
		};
		const failing = makeHarness({
			acquireWriteLock: h.keys.acquireWriteLock,
			claimKey: h.keys.claimKey,
			markStored: h.keys.markStored,
			releaseWriteLock: h.keys.releaseWriteLock,
			loadForm: () => {
				const parsed = parseFormDefinition(retreat2026Definition);
				if (!parsed.ok) {
					throw new Error("fixture invalid");
				}
				return Promise.resolve({
					form: { id: "f1", status: "open" },
					definition: parsed.definition,
					store: failingStore,
				});
			},
		});
		await expect(failing.submit("retreat", RAW, OPEN_AT)).rejects.toThrow(
			"sheets down",
		);
		const [key] = [...h.keys.byId.values()];
		expect(key?.writeLockUntil).toBeNull();
		expect(key?.storedAt).toBeNull();
	});

	it("알림 큐 등록이 실패해도 이미 저장된 제출은 성공으로 돌려준다", async () => {
		const h = makeHarness({
			enqueueNotification: () => Promise.reject(new Error("queue error")),
		});
		const result = await h.submit("retreat", RAW, OPEN_AT);
		expect(result.isNew).toBe(true);
		await expect(h.store.get(result.submissionId)).resolves.not.toBeNull();
	});
});
