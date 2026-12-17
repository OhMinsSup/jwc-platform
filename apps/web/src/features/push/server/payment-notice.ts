import { classifyError } from "../../../platform/server/errors/classify";
import { log } from "../../../platform/server/log";

export interface PaymentNoticeDeps {
	claim: (submissionId: string, now: number) => Promise<boolean>;
	enqueue: (formTitle: string, submissionId: string) => Promise<number>;
	release: (submissionId: string, claimedAt: number) => Promise<void>;
}

/**
 * 입금 확인 알림을 응답마다 한 번만 큐에 넣는다. D1 선점을 먼저 잡고, 적재가 실패하면
 * 선점을 풀어 다음 기회(콘솔 납입 처리·주기 동기화)에 다시 보낸다. 실패는 기록만 하고 던지지 않는다.
 * 실제로 한 건 이상 적재했으면 true.
 */
export function createPaymentNotice(deps: PaymentNoticeDeps) {
	return async (
		formTitle: string,
		submissionId: string,
		now: number,
	): Promise<boolean> => {
		if (!(await deps.claim(submissionId, now))) {
			return false;
		}
		try {
			return (await deps.enqueue(formTitle, submissionId)) > 0;
		} catch (error) {
			await deps.release(submissionId, now);
			const failure = classifyError(error);
			log.warn("push.enqueue_failed", {
				code: failure.code,
				error: failure.internalMessage,
				kind: "payment_confirmed",
			});
			return false;
		}
	};
}
