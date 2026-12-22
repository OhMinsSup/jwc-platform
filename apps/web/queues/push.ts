import { defineQueue } from "void";
import type { QueueBatch } from "void";

import type { PushQueueMessage } from "../src/features/push/server/messages";
import { deliverQueuedPush } from "../src/features/push/server/push";
import { classifyError } from "../src/platform/server/errors/classify";
import { captureException, log } from "../src/platform/server/log";
import { observeTask } from "../src/platform/server/telemetry/worker";

/** 배치/재시도 옵션은 void.config.ts(QUEUES 상수)에서 선언한다. */

async function consume(batch: QueueBatch<PushQueueMessage>): Promise<void> {
	for (const message of batch.messages) {
		try {
			// oxlint-disable-next-line no-await-in-loop -- 푸시 서버별 속도 제한과 만료 구독 정리를 순차 처리한다
			const result = await deliverQueuedPush(message.body);
			log.info("push.processed", {
				kind: message.body.kind,
				result,
				traceId: message.body.traceId,
			});
			message.ack();
		} catch (error) {
			const failure = classifyError(error);
			log[failure.spec.level]("push.failed", {
				attempts: message.attempts,
				code: failure.code,
				error: failure.internalMessage,
				kind: message.body.kind,
				traceId: message.body.traceId,
			});
			captureException(failure, "queue.push");
			if (failure.spec.retryable) {
				message.retry();
			} else {
				message.ack();
			}
		}
	}
}

export default defineQueue<PushQueueMessage>((batch) =>
	observeTask(`queue:${batch.queue}`, () => consume(batch)),
);
