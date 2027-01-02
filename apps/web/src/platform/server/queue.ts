import type { QueueBatch, QueueMessage } from "void";

import { classifyError } from "./errors/classify";
import { captureException, log } from "./log";
import { observeTask } from "./telemetry/worker";

/** 로그 이벤트(`sms.processed`)와 오류 작업 이름(`queue.sms`)의 앞부분 */
type QueueName = "push" | "sms";

/** 큐 메시지에서 로그에 남길 수 있는 부분. 개인정보가 아닌 값만 둔다 */
interface LoggableBody {
	kind?: string;
	traceId?: string;
}

type Deliver<Body> = (body: Body) => Promise<string>;

async function handleMessage<Body extends LoggableBody>(
	name: QueueName,
	message: QueueMessage<Body>,
	deliver: Deliver<Body>,
): Promise<void> {
	const { kind, traceId } = message.body;
	try {
		const result = await deliver(message.body);
		log.info(`${name}.processed`, { kind, result, traceId });
		message.ack();
	} catch (error) {
		const failure = classifyError(error);
		log[failure.spec.level](`${name}.failed`, {
			attempts: message.attempts,
			code: failure.code,
			error: failure.internalMessage,
			kind,
			traceId,
		});
		captureException(failure, `queue.${name}`);
		if (failure.spec.retryable) {
			message.retry();
		} else {
			message.ack();
		}
	}
}

/**
 * 큐 배치 1개를 관측 범위 안에서 한 건씩 차례로 처리한다.
 * 다시 시도할 수 있는 실패만 큐에 돌려주고, 나머지는 기록하고 끝낸다.
 */
export function consumeQueue<Body extends LoggableBody>(
	name: QueueName,
	batch: QueueBatch<Body>,
	deliver: Deliver<Body>,
): Promise<void> {
	return observeTask(`queue:${batch.queue}`, async () => {
		for (const message of batch.messages) {
			// oxlint-disable-next-line no-await-in-loop -- 발송처의 속도 제한과 멱등 키 기록 순서를 지키려면 한 건씩 보내야 한다
			await handleMessage(name, message, deliver);
		}
	});
}
