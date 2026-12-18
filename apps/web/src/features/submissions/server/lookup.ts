import { randomId } from "@jwc/common/encoding";
import { runAfterResponse } from "@jwc/observability/scope";

import { BRAND_NAME } from "../../../platform/brand";
import {
	lookupVerificationsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import { classifyError } from "../../../platform/server/errors/classify";
import { captureException, log } from "../../../platform/server/log";
import {
	dataKeys,
	siteOrigin,
	smsSender,
} from "../../../platform/server/runtime";
import { openAllFormResponses } from "../../forms/server/form-responses";
import { extractOtpHost } from "../domain/lookup";
import type { LookupSubmissionItem } from "../domain/lookup";
import { createSubmissionLookupService } from "./lookup-runner";

const SIX_DIGIT_SPACE = 1_000_000;
const UNBIASED_LIMIT =
	Math.floor(0x1_00_00_00_00 / SIX_DIGIT_SPACE) * SIX_DIGIT_SPACE;

/** 모듈러 편향 없이 000000~999999 6자리 난수 인증번호를 생성한다 */
function generateSixDigitCode(): string {
	const buf = new Uint32Array(1);
	for (;;) {
		crypto.getRandomValues(buf);
		const value = buf[0] ?? 0;
		if (value < UNBIASED_LIMIT) {
			return String(value % SIX_DIGIT_SPACE).padStart(6, "0");
		}
	}
}

const lookupService = createSubmissionLookupService({
	brand: BRAND_NAME,
	dataKeys,
	findStoredKeys: submissionsRepo.listStoredKeysByIdentity,
	generateCode: generateSixDigitCode,
	listForms: async () => {
		const opened = await openAllFormResponses();
		return opened.map(({ definition, form, store }) => ({
			id: form.id,
			slug: form.slug,
			status: form.status,
			definition,
			read: store.get,
		}));
	},
	otpHost: () => extractOtpHost(siteOrigin()),
	randomId,
	sendSms: (to, text) => smsSender().send(to, text),
	verifications: lookupVerificationsRepo,
});

/**
 * 신청 내역 불러오기 1단계: 인증 챌린지를 D1에 만들고, 일치 내역 조회·SMS 발송은 응답 뒤 실행한다.
 * 찾았는지 여부나 저장소/문자 실패가 응답 시간·결과로 드러나지 않는다.
 */
export async function requestSubmissionLookupCode(
	input: { name: string; phone: string },
	now: number,
): Promise<{ challengeId: string }> {
	const { challengeId, deliver } = await lookupService.issueChallenge({
		...input,
		now,
	});
	runAfterResponse(async () => {
		try {
			const outcome = await deliver();
			log.info("submission.lookup_requested", outcome);
		} catch (error) {
			const failure = classifyError(error);
			log.warn("submission.lookup_failed", {
				code: failure.code,
				error: failure.internalMessage,
			});
			captureException(failure, "submission.lookup");
		}
	});
	return { challengeId };
}

/** 신청 내역 불러오기 2단계: 6자리 인증번호 확인 후 일치하는 신청 내역 목록을 반환한다 */
export async function verifySubmissionLookupCode(
	input: {
		challengeId: string;
		code: string;
		name: string;
		phone: string;
	},
	now: number,
): Promise<{ items: LookupSubmissionItem[] }> {
	const items = await lookupService.verifyChallenge({ ...input, now });
	log.info("submission.lookup_verified", { matched: items.length });
	return { items };
}
