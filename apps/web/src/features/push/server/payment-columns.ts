import { computeAmount } from "@jwc/form-core/payment";

import { openFormResponses } from "../../forms/server/form-responses";
import { runAdminStoreOp } from "../../forms/server/response-sheet";
import type { PaymentColumns } from "../domain/push-policy";

/** 한 폼 응답의 id·납입·금액 열 (알림 대상 고르기용) */
export async function readPaymentColumns(
	formId: string,
): Promise<PaymentColumns> {
	const { definition, store } = await openFormResponses(formId);
	const records = await runAdminStoreOp(store.list);
	return {
		ids: records.map((record) => record.id),
		paid: records.map((record) => record.paid),
		amount: records.map((record) => computeAmount(definition, record.answers)),
	};
}
