import { runAfterResponse } from "@jwc/observability/scope";

import { BRAND_NAME } from "../../../platform/brand";
import { submissionsRepo } from "../../../platform/server/db";
import { classifyError } from "../../../platform/server/errors/classify";
import { captureException, log } from "../../../platform/server/log";
import {
	dataKeys,
	smsSender,
	submissionLink,
} from "../../../platform/server/runtime";
import { allPublishedForms } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { createSubmissionLookup } from "./lookup-runner";

const defaultLookup = createSubmissionLookup({
	brand: BRAND_NAME,
	dataKeys,
	findStoredKeys: submissionsRepo.listStoredKeysByIdentity,
	listForms: async () => {
		const published = await allPublishedForms();
		return published.map(({ form, definition, sheet }) => ({
			id: form.id,
			definition,
			read: (submissionId: string) =>
				responseStore(sheet, definition).get(submissionId),
		}));
	},
	sendSms: (to, text) => smsSender().send(to, text),
	submissionLink,
});

/**
 * 신청 내역 찾기: 찾은 내역 링크를 그 번호로 문자 발송한다.
 * 찾기·문자는 응답 뒤에 실행한다 (ctx.waitUntil). 찾았는지가 응답 시간·성공 여부로 드러나지 않게 하고,
 * 저장소·문자 실패도 사용자에게 돌려주지 않고 기록만 남긴다.
 */
export function requestSubmissionLookup(input: {
	name: string;
	phone: string;
}): void {
	runAfterResponse(async () => {
		try {
			const outcome = await defaultLookup(input);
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
}
