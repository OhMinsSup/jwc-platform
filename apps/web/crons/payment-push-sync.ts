import { defineScheduled } from "void";

import { syncPaymentConfirmedPushes } from "../src/features/push/server/payment-sync";
import { observeTask } from "../src/platform/server/telemetry/worker";

/** 3시간마다 실행 (00/03/06/09/12/15/18/21 UTC = 09/12/15/18/21/00/03/06 KST). void가 정적으로 읽으므로 리터럴이어야 한다. */
export const cron = "0 */3 * * *";

/** Google Sheets에서 직접 납입 완료로 변경된 응답을 찾아 입금 확인 웹푸시를 자동 적재한다. */
export default defineScheduled((controller) =>
	observeTask(`cron:${cron}`, async () => {
		await syncPaymentConfirmedPushes(controller.scheduledTime);
	}),
);
