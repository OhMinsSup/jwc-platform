import { deriveDataKeys } from "@jwc/common/crypto";
import { bytesToBase64 } from "@jwc/common/encoding";
import { MAX_LOOKUP_CODE_ATTEMPTS } from "@jwc/db/lookup-verifications";
import type {
	LookupVerificationCheck,
	LookupVerificationInsert,
} from "@jwc/db/lookup-verifications";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { bindSubmissionStore } from "@jwc/submission-store/bound";
import { createMemorySubmissionStore } from "@jwc/submission-store/memory";
import { describe, expect, it, vi } from "vite-plus/test";

import {
	answersMatchName,
	isPhoneIdentified,
	isValidLookupCode,
	LOOKUP_CODE_TTL_MS,
	MAX_LOOKUP_ITEMS,
	normalizeLookupCode,
	normalizePersonName,
	rankLookupSubmissions,
} from "../src/features/submissions/domain/lookup";
import type { KeyState } from "../src/features/submissions/domain/submission-plan";
import { createSubmissionLookupService } from "../src/features/submissions/server/lookup-runner";
import type { LookupServiceDeps } from "../src/features/submissions/server/lookup-runner";
import { createSubmitter } from "../src/features/submissions/server/submit-runner";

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

function retreat(): FormDefinition {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

interface KeyRow {
	createdAt: number;
	formId: string;
	id: string;
	identityHash: string;
	revision: number;
	storedAt: number | null;
}

function makeKeyTable() {
	const rows = new Map<string, KeyRow>();
	return {
		claimKey: (input: {
			formId: string;
			id: string;
			identityHash: string;
			now: number;
		}): Promise<KeyState> => {
			const found = [...rows.values()].find(
				(r) =>
					r.formId === input.formId && r.identityHash === input.identityHash,
			);
			const row = found ?? {
				...input,
				revision: 0,
				createdAt: input.now,
				storedAt: null,
			};
			row.revision += 1;
			rows.set(row.id, row);
			return Promise.resolve({ ...row });
		},
		acquireWriteLock: (_id: string, now: number, ttlMs: number) =>
			Promise.resolve({ leaseUntil: now + ttlMs, storedAt: null }),
		markStored: (id: string, now: number) => {
			const row = rows.get(id);
			if (row) {
				row.storedAt ??= now;
			}
			return Promise.resolve();
		},
		findStoredKeys: (hashes: readonly string[]) =>
			Promise.resolve(
				[...rows.values()].filter(
					(r) => r.storedAt !== null && hashes.includes(r.identityHash),
				),
			),
	};
}

function makeVerificationStore() {
	const rows = new Map<
		string,
		LookupVerificationInsert & { attempts: number; usedAt: number | null }
	>();
	return {
		issue: (row: LookupVerificationInsert) => {
			for (const existing of rows.values()) {
				if (existing.phoneHash === row.phoneHash && existing.usedAt === null) {
					existing.usedAt = row.createdAt;
				}
			}
			rows.set(row.id, { ...row, attempts: 0, usedAt: null });
			return Promise.resolve();
		},
		verifyAndConsume: (input: LookupVerificationCheck) => {
			const row = rows.get(input.id);
			if (
				!row ||
				row.usedAt !== null ||
				row.expiresAt <= input.now ||
				row.attempts >= MAX_LOOKUP_CODE_ATTEMPTS
			) {
				return Promise.resolve(false);
			}
			if (
				row.phoneHash === input.phoneHash &&
				row.nameHash === input.nameHash &&
				row.codeHash === input.codeHash
			) {
				row.usedAt = input.now;
				return Promise.resolve(true);
			}
			row.attempts += 1;
			return Promise.resolve(false);
		},
	};
}

async function makeHarness(overrides: Partial<LookupServiceDeps> = {}) {
	const definition = retreat();
	const store = bindSubmissionStore(createMemorySubmissionStore(), {
		collection: "retreat",
		definition,
	});
	const table = makeKeyTable();
	const keyPromise = deriveDataKeys(bytesToBase64(new Uint8Array(32).fill(7)));
	const submit = createSubmitter({
		acquireWriteLock: table.acquireWriteLock,
		claimKey: table.claimKey,
		clock: () => OPEN_AT,
		dataKeys: () => keyPromise,
		enqueueNotification: () => Promise.resolve(true),
		loadForm: () =>
			Promise.resolve({
				form: { id: "f1", status: "open" },
				definition,
				store,
			}),
		markStored: table.markStored,
		releaseWriteLock: () => Promise.resolve(),
		sleep: () => Promise.resolve(),
	});
	const submitted = await submit("retreat", RAW, OPEN_AT);
	const sendSms = vi
		.fn<LookupServiceDeps["sendSms"]>()
		.mockResolvedValue(undefined);
	let seq = 0;
	const service = createSubmissionLookupService({
		brand: "Formpass",
		dataKeys: () => keyPromise,
		findStoredKeys: table.findStoredKeys,
		generateCode: () => "482910",
		listForms: () =>
			Promise.resolve([
				{
					id: "f1",
					slug: "retreat",
					status: "open",
					definition,
					read: (id: string) => store.get(id),
				},
			]),
		otpHost: () => "forms.example.org",
		randomId: () => {
			seq += 1;
			return `challenge-000${seq}`;
		},
		sendSms,
		verifications: makeVerificationStore(),
		...overrides,
	});
	return { sendSms, service, submissionId: submitted.submissionId };
}

describe("신청 내역 불러오기 순수 판단", () => {
	it("이름·인증번호 정규화와 6자리 유효성을 판정한다", () => {
		expect(normalizePersonName(" 홍 길동 ")).toBe("홍길동");
		expect(normalizePersonName("Kim  MinSu")).toBe("kimminsu");
		expect(normalizeLookupCode("12-34 5678")).toBe("123456");
		expect(isValidLookupCode("482910")).toBe(true);
		expect(isValidLookupCode("4829")).toBe(false);
	});

	it("휴대폰 식별 폼·이름 일치·최신순 상위 N건을 계산한다", () => {
		const definition = retreat();
		expect(isPhoneIdentified(definition)).toBe(true);
		expect(answersMatchName(definition, { name: "홍길동" }, "홍 길동")).toBe(
			true,
		);
		const items = Array.from({ length: MAX_LOOKUP_ITEMS + 2 }, (_, index) => ({
			editable: true,
			formSlug: `f${index}`,
			formTitle: `폼${index}`,
			submissionId: `sub-${index}`,
			submittedAt: index,
		}));
		const ranked = rankLookupSubmissions(items);
		expect(ranked).toHaveLength(MAX_LOOKUP_ITEMS);
		expect(ranked[0]?.formTitle).toBe("폼6");
	});
});

describe(createSubmissionLookupService, () => {
	it("일치하는 내역이 있으면 6자리 인증번호를 문자로 보내고, 검증 통과 시 신청 내역 목록을 반환한다", async () => {
		const h = await makeHarness();
		const issued = await h.service.issueChallenge({
			name: "홍길동",
			phone: "+82 10 1234 5678",
			now: OPEN_AT,
		});
		const outcome = await issued.deliver();
		expect(outcome).toStrictEqual({ formsChecked: 1, matched: 1 });
		expect(h.sendSms).toHaveBeenCalledExactlyOnceWith(
			"01012345678",
			"[Formpass] 인증번호 [482910] (5분 유효)\n\n@forms.example.org #482910",
		);

		const synced = await h.service.verifyChallenge({
			challengeId: issued.challengeId,
			code: "482910",
			name: "홍길동",
			phone: "010-1234-5678",
			now: OPEN_AT + 10_000,
		});
		expect(synced).toStrictEqual([
			{
				editable: true,
				formSlug: "retreat",
				formTitle: "2027 겨울 청년부 수련회",
				submissionId: h.submissionId,
				submittedAt: OPEN_AT,
			},
		]);

		// 1회용: 같은 코드로 재요청하면 거절
		await expect(
			h.service.verifyChallenge({
				challengeId: issued.challengeId,
				code: "482910",
				name: "홍길동",
				phone: "010-1234-5678",
				now: OPEN_AT + 11_000,
			}),
		).rejects.toThrow("인증번호가 맞지 않거나 만료되었습니다");
	});

	it("이름·번호가 다르거나 만료·3회 오입력이면 문자를 보내지 않거나 검증을 거절한다", async () => {
		const h = await makeHarness();
		const base = { name: "홍길동", phone: "010-1234-5678" };
		const wrong = await h.service.issueChallenge({
			name: "김철수",
			phone: base.phone,
			now: OPEN_AT,
		});
		await expect(wrong.deliver()).resolves.toStrictEqual({
			formsChecked: 1,
			matched: 0,
		});
		expect(h.sendSms).not.toHaveBeenCalled();

		const issued = await h.service.issueChallenge({ ...base, now: OPEN_AT });
		await issued.deliver();
		const rejected = "인증번호가 맞지 않거나 만료되었습니다";
		for (let i = 0; i < MAX_LOOKUP_CODE_ATTEMPTS; i += 1) {
			// oxlint-disable-next-line no-await-in-loop -- 3회 연속 실패 차단을 순서대로 검증한다
			await expect(
				h.service.verifyChallenge({
					...base,
					challengeId: issued.challengeId,
					code: "000000",
					now: OPEN_AT + 1000 + i,
				}),
			).rejects.toThrow(rejected);
		}
		await expect(
			h.service.verifyChallenge({
				...base,
				challengeId: issued.challengeId,
				code: "482910",
				now: OPEN_AT + 2000,
			}),
		).rejects.toThrow(rejected);

		const expired = await h.service.issueChallenge({ ...base, now: OPEN_AT });
		await expect(
			h.service.verifyChallenge({
				...base,
				challengeId: expired.challengeId,
				code: "482910",
				now: OPEN_AT + LOOKUP_CODE_TTL_MS + 1,
			}),
		).rejects.toThrow(rejected);
	});
});
