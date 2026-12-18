import { hmacHex } from "@jwc/common/crypto";
import type { DataKeys } from "@jwc/common/crypto";
import type {
	LookupVerificationCheck,
	LookupVerificationInsert,
} from "@jwc/db/lookup-verifications";
import type { Answers } from "@jwc/form-core/answers/value";
import { isAcceptingResponses } from "@jwc/form-core/definition/acceptance";
import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { normalizePhone } from "@jwc/form-core/field-types/text";

import { classifyError } from "../../../platform/server/errors/classify";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import {
	answersMatchName,
	composeLookupCodeSms,
	isPhoneIdentified,
	LOOKUP_CODE_TTL_MS,
	normalizeLookupCode,
	normalizePersonName,
	rankLookupSubmissions,
} from "../domain/lookup";
import type { LookupSubmissionItem } from "../domain/lookup";

interface LookupForm {
	definition: FormDefinition;
	id: string;
	/** 응답 원본 1건 읽기 (없으면 null) */
	read: (submissionId: string) => Promise<{ answers: Answers } | null>;
	slug: string;
	status: FormStatus;
}

interface LookupVerificationStore {
	issue: (row: LookupVerificationInsert) => Promise<void>;
	verifyAndConsume: (input: LookupVerificationCheck) => Promise<boolean>;
}

/** 내부 테스트 seam: 프로덕션은 lookup.ts가 D1·저장소·SMS를 연결하고, 테스트는 가짜를 주입한다 */
export interface LookupServiceDeps {
	brand: string;
	dataKeys: () => Promise<DataKeys>;
	findStoredKeys: (
		identityHashes: readonly string[],
	) => Promise<{ createdAt: number; formId: string; id: string }[]>;
	generateCode: () => string;
	listForms: () => Promise<LookupForm[]>;
	otpHost?: () => string | null;
	randomId: () => string;
	sendSms: (to: string, text: string) => Promise<unknown>;
	verifications: LookupVerificationStore;
}

interface LookupOutcome {
	formsChecked: number;
	matched: number;
}

export interface LookupChallengeResult {
	challengeId: string;
	deliver: () => Promise<LookupOutcome>;
}

const INVALID_CODE_MESSAGE =
	"인증번호가 맞지 않거나 만료되었습니다. 다시 요청해주세요.";

async function hashLookupParts(
	keys: DataKeys,
	input: { challengeId: string; code: string; name: string; phone: string },
) {
	const [phoneHash, nameHash, codeHash] = await Promise.all([
		hmacHex(keys.identity, `lookup:phone:${input.phone}`),
		hmacHex(keys.identity, `lookup:name:${normalizePersonName(input.name)}`),
		hmacHex(keys.identity, `lookup:code:${input.challengeId}:${input.code}`),
	]);
	return { codeHash, nameHash, phoneHash };
}

async function matchKey(
	form: LookupForm | undefined,
	key: { createdAt: number; id: string },
	name: string,
	now: number,
): Promise<LookupSubmissionItem | null> {
	const record = form ? await form.read(key.id) : null;
	if (!(
		form &&
		record &&
		answersMatchName(form.definition, record.answers, name)
	)) {
		return null;
	}
	return {
		editable: isAcceptingResponses(form.definition, form.status, now),
		formSlug: form.slug,
		formTitle: form.definition.title,
		submissionId: key.id,
		submittedAt: key.createdAt,
	};
}

async function findMatchingSubmissions(
	deps: Pick<LookupServiceDeps, "findStoredKeys" | "listForms">,
	keys: DataKeys,
	input: { name: string; now: number; phone: string },
): Promise<{ formsChecked: number; items: LookupSubmissionItem[] }> {
	const listed = await deps.listForms();
	const forms = listed.filter((form) => isPhoneIdentified(form.definition));
	const hashes = await Promise.all(
		forms.map((form) => hmacHex(keys.identity, `${form.id}:${input.phone}`)),
	);
	const stored = await deps.findStoredKeys(hashes);
	const byId = new Map(forms.map((form) => [form.id, form]));
	const settled = await Promise.allSettled(
		stored.map((key) =>
			matchKey(byId.get(key.formId), key, input.name, input.now),
		),
	);
	const items: LookupSubmissionItem[] = [];
	for (const result of settled) {
		if (result.status === "fulfilled") {
			if (result.value) {
				items.push(result.value);
			}
		} else {
			const failure = classifyError(result.reason);
			log.warn("submission.lookup_read_failed", {
				code: failure.code,
				error: failure.internalMessage,
			});
		}
	}
	return { formsChecked: forms.length, items: rankLookupSubmissions(items) };
}

async function issueLookupChallenge(
	deps: LookupServiceDeps,
	input: { name: string; now: number; phone: string },
): Promise<LookupChallengeResult> {
	const phone = normalizePhone(input.phone);
	const challengeId = deps.randomId();
	const code = deps.generateCode();
	const keys = await deps.dataKeys();
	const hashes = await hashLookupParts(keys, {
		challengeId,
		code,
		name: input.name,
		phone,
	});
	await deps.verifications.issue({
		id: challengeId,
		...hashes,
		createdAt: input.now,
		expiresAt: input.now + LOOKUP_CODE_TTL_MS,
	});
	const deliver = async (): Promise<LookupOutcome> => {
		const found = await findMatchingSubmissions(deps, keys, {
			name: input.name,
			now: input.now,
			phone,
		});
		if (found.items.length > 0) {
			await deps.sendSms(
				phone,
				composeLookupCodeSms(deps.brand, code, deps.otpHost?.()),
			);
		}
		return { formsChecked: found.formsChecked, matched: found.items.length };
	};
	return { challengeId, deliver };
}

async function verifyLookupChallenge(
	deps: LookupServiceDeps,
	input: {
		challengeId: string;
		code: string;
		name: string;
		now: number;
		phone: string;
	},
): Promise<LookupSubmissionItem[]> {
	const phone = normalizePhone(input.phone);
	const code = normalizeLookupCode(input.code);
	const keys = await deps.dataKeys();
	const hashes = await hashLookupParts(keys, {
		challengeId: input.challengeId,
		code,
		name: input.name,
		phone,
	});
	const ok = await deps.verifications.verifyAndConsume({
		id: input.challengeId,
		...hashes,
		now: input.now,
	});
	if (!ok) {
		throw domainError("invalid_input", INVALID_CODE_MESSAGE);
	}
	const found = await findMatchingSubmissions(deps, keys, {
		name: input.name,
		now: input.now,
		phone,
	});
	return found.items;
}

/**
 * SMS 6자리 인증 기반 신청 내역 불러오기 서비스.
 * 1) issueChallenge: 항상 D1 인증 레코드를 만들고 challengeId를 돌려준다. 일치 내역이 있을 때만 문자를 보낸다.
 * 2) verifyChallenge: 해시·만료·횟수(3회)·1회용을 검증한 뒤 일치하는 신청 내역 목록을 반환한다.
 */
export function createSubmissionLookupService(deps: LookupServiceDeps) {
	return {
		issueChallenge: (input: { name: string; now: number; phone: string }) =>
			issueLookupChallenge(deps, input),
		verifyChallenge: (input: {
			challengeId: string;
			code: string;
			name: string;
			now: number;
			phone: string;
		}) => verifyLookupChallenge(deps, input),
	};
}
