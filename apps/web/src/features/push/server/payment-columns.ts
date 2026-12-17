import { computeAmount } from "@jwc/form-core/payment";

import { publishedFormById } from "../../forms/server/definitions";
import {
	responseStore,
	runAdminStoreOp,
} from "../../forms/server/response-sheet";
import type { PaymentColumns } from "../domain/push-policy";

/** 한 폼 응답의 id·납입·금액 열 (알림 대상 고르기용) */
export async function readPaymentColumns(
	formId: string,
): Promise<PaymentColumns> {
	const { definition, sheet } = await publishedFormById(formId);
	const records = await runAdminStoreOp(() =>
		responseStore(sheet, definition).list(),
	);
	return {
		ids: records.map((record) => record.id),
		paid: records.map((record) => record.paid),
		amount: records.map((record) => computeAmount(definition, record.answers)),
	};
}
