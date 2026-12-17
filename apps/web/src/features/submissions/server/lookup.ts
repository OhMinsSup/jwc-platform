import { BRAND_NAME } from "../../../platform/brand";
import { submissionsRepo } from "../../../platform/server/db";
import { log } from "../../../platform/server/log";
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

/** 신청 내역 찾기: 찾은 내역 링크를 그 번호로 문자 발송 (찾았는지는 돌려주지 않는다) */
export async function requestSubmissionLookup(input: {
	name: string;
	phone: string;
}): Promise<void> {
	const outcome = await defaultLookup(input);
	log.info("submission.lookup_requested", outcome);
}
