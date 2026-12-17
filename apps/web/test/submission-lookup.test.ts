import { deriveDataKeys } from "@jwc/common/crypto";
import { bytesToBase64 } from "@jwc/common/encoding";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { bindSubmissionStore } from "@jwc/submission-store/bound";
import { createMemorySubmissionStore } from "@jwc/submission-store/memory";
import { describe, expect, it, vi } from "vite-plus/test";

import {
	answersMatchName,
	composeLookupSms,
	isPhoneIdentified,
	MAX_LOOKUP_ITEMS,
	normalizePersonName,
} from "../src/features/submissions/domain/lookup";
import type { KeyState } from "../src/features/submissions/domain/submission-plan";
import { createSubmissionLookup } from "../src/features/submissions/server/lookup-runner";
import type { LookupDeps } from "../src/features/submissions/server/lookup-runner";
import { createSubmitter } from "../src/features/submissions/server/submit-runner";

const OPEN_AT = Date.UTC(2026, 4, 1, 3, 0, 0);
const RAW = {
	is_vip: false,
	name: "홍길동",
	phone: "010-1234-5678",
	gender: "male",
	department: "youth1",
	age_group: "y95",
	stay_type: "full",
	tf_team: "none",
	can_ride: false,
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

/** 제출(claimKey·markStored)과 찾기(findStoredKeys)가 같은 D1 키 표를 보는 메모리 대역 */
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
				(row) =>
					row.formId === input.formId &&
					row.identityHash === input.identityHash,
			);
			const row = found ?? {
				id: input.id,
				formId: input.formId,
				identityHash: input.identityHash,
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
					(row) => row.storedAt !== null && hashes.includes(row.identityHash),
				),
			),
	};
}

/** 실제 제출 경로로 응답 1건을 저장한 뒤, 같은 키·저장소로 찾기를 만든다 */
async function makeHarness(overrides: Partial<LookupDeps> = {}) {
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
	const sendSms = vi.fn<LookupDeps["sendSms"]>().mockResolvedValue(undefined);
	const lookup = createSubmissionLookup({
		brand: "Formpass",
		dataKeys: () => keyPromise,
		findStoredKeys: table.findStoredKeys,
		listForms: () =>
			Promise.resolve([
				{ id: "f1", definition, read: (id: string) => store.get(id) },
			]),
		sendSms,
		submissionLink: (id) => `https://forms.example.org/r/${id}`,
		...overrides,
	});
	return { lookup, sendSms, submissionId: submitted.submissionId };
}

describe("신청 내역 찾기 순수 판단", () => {
	it("이름은 공백·대소문자·유니코드 조합 차이를 무시하고 비교한다", () => {
		expect(normalizePersonName(" 홍 길동 ")).toBe("홍길동");
		expect(normalizePersonName("Kim  MinSu")).toBe("kimminsu");
		expect(normalizePersonName("\u1112\u1169\u11BC")).toBe("홍");
	});

	it("휴대폰 질문이 식별 키인 폼만 번호로 찾을 수 있다", () => {
		const definition = retreat();
		expect(isPhoneIdentified(definition)).toBe(true);
		expect(
			isPhoneIdentified({ ...definition, identity: { fieldId: "name" } }),
		).toBe(false);
	});

	it("짧은 글 답 중 하나가 이름과 같아야 같은 사람으로 본다", () => {
		const definition = retreat();
		expect(answersMatchName(definition, { name: "홍길동" }, "홍 길동")).toBe(
			true,
		);
		expect(answersMatchName(definition, { name: "김철수" }, "홍길동")).toBe(
			false,
		);
	});

	it("문자는 최근 신청부터 최대 개수까지 담고, 찾은 내역이 없으면 만들지 않는다", () => {
		expect(composeLookupSms("Formpass", [])).toBeNull();
		const items = Array.from({ length: MAX_LOOKUP_ITEMS + 2 }, (_, index) => ({
			formTitle: `폼${index}`,
			link: `https://x/r/${index}`,
			submittedAt: index,
		}));
		const text = composeLookupSms("Formpass", items) ?? "";
		expect(text.startsWith("[Formpass] 신청 내역 안내\n- 폼6\n")).toBe(true);
		expect(text).not.toContain("폼0");
		expect(text.match(/https:\/\/x\/r\//gu)).toHaveLength(MAX_LOOKUP_ITEMS);
	});
});

describe(createSubmissionLookup, () => {
	it("제출 때와 같은 식별 해시로 찾아, 이름이 맞으면 그 번호로 신청 내역 링크를 보낸다", async () => {
		const h = await makeHarness();
		const outcome = await h.lookup({
			name: "홍길동",
			phone: "+82 10 1234 5678",
		});
		expect(outcome).toStrictEqual({ formsChecked: 1, matched: 1 });
		expect(h.sendSms).toHaveBeenCalledOnce();
		const [to, text] = h.sendSms.mock.calls[0] ?? [];
		expect(to).toBe("01012345678");
		expect(text).toContain(`https://forms.example.org/r/${h.submissionId}`);
		expect(text).toContain("2027 겨울 청년부 수련회");
	});

	it("이름이 다르거나 번호가 다르면 문자를 보내지 않는다", async () => {
		const h = await makeHarness();
		await expect(
			h.lookup({ name: "김철수", phone: "010-1234-5678" }),
		).resolves.toStrictEqual({ formsChecked: 1, matched: 0 });
		await expect(
			h.lookup({ name: "홍길동", phone: "010-9999-8888" }),
		).resolves.toStrictEqual({ formsChecked: 1, matched: 0 });
		expect(h.sendSms).not.toHaveBeenCalled();
	});

	it("응답 저장소 하나를 읽지 못해도 찾기는 실패하지 않는다", async () => {
		const definition = retreat();
		const h = await makeHarness({
			listForms: () =>
				Promise.resolve([
					{
						id: "f1",
						definition,
						read: () => Promise.reject(new Error("sheets down")),
					},
				]),
		});
		await expect(
			h.lookup({ name: "홍길동", phone: "010-1234-5678" }),
		).resolves.toStrictEqual({ formsChecked: 1, matched: 0 });
		expect(h.sendSms).not.toHaveBeenCalled();
	});
});
