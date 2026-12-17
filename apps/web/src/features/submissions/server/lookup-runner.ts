import { hmacHex } from "@jwc/common/crypto";
import type { DataKeys } from "@jwc/common/crypto";
import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { normalizePhone } from "@jwc/form-core/field-types/text";

import { classifyError } from "../../../platform/server/errors/classify";
import { log } from "../../../platform/server/log";
import {
	answersMatchName,
	composeLookupSms,
	isPhoneIdentified,
} from "../domain/lookup";
import type { LookupItem } from "../domain/lookup";

interface LookupForm {
	definition: FormDefinition;
	id: string;
	/** 응답 원본 1건 읽기 (없으면 null) */
	read: (submissionId: string) => Promise<{ answers: Answers } | null>;
}

/** 내부 테스트 seam: 프로덕션은 lookup.ts가 D1·저장소·SMS를 연결하고, 테스트는 가짜를 주입한다 */
export interface LookupDeps {
	brand: string;
	dataKeys: () => Promise<DataKeys>;
	findStoredKeys: (
		identityHashes: readonly string[],
	) => Promise<{ createdAt: number; formId: string; id: string }[]>;
	listForms: () => Promise<LookupForm[]>;
	sendSms: (to: string, text: string) => Promise<unknown>;
	submissionLink: (submissionId: string) => string;
}

export interface LookupOutcome {
	formsChecked: number;
	matched: number;
}

/** 저장된 키 하나 → 이름이 맞으면 문자에 담을 항목 (폼이 목록에 없거나 이름이 다르면 null) */
async function matchKey(
	form: LookupForm | undefined,
	key: { createdAt: number; id: string },
	name: string,
	link: string,
): Promise<LookupItem | null> {
	const record = form ? await form.read(key.id) : null;
	if (!(
		form &&
		record &&
		answersMatchName(form.definition, record.answers, name)
	)) {
		return null;
	}
	return { formTitle: form.definition.title, link, submittedAt: key.createdAt };
}

/**
 * 이름 + 휴대폰 번호로 신청 내역을 찾아 그 번호로 문자를 보낸다.
 * 결과(찾았는지)는 돌려주지 않는다: 화면은 늘 같은 안내를 보여 남의 신청 여부를 알 수 없게 한다.
 * 저장소 하나를 읽지 못해도 나머지 폼은 계속 찾는다.
 */
export function createSubmissionLookup(deps: LookupDeps) {
	return async (input: {
		name: string;
		phone: string;
	}): Promise<LookupOutcome> => {
		const phone = normalizePhone(input.phone);
		const listed = await deps.listForms();
		const forms = listed.filter((form) => isPhoneIdentified(form.definition));
		const keys = await deps.dataKeys();
		const hashes = await Promise.all(
			forms.map((form) => hmacHex(keys.identity, `${form.id}:${phone}`)),
		);
		const stored = await deps.findStoredKeys(hashes);
		const byId = new Map(forms.map((form) => [form.id, form]));
		const settled = await Promise.allSettled(
			stored.map((key) =>
				matchKey(
					byId.get(key.formId),
					key,
					input.name,
					deps.submissionLink(key.id),
				),
			),
		);
		const items: LookupItem[] = [];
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
		const text = composeLookupSms(deps.brand, items);
		if (text) {
			await deps.sendSms(phone, text);
		}
		return { formsChecked: forms.length, matched: items.length };
	};
}
