import { defineQueue } from "void";

import type { PushQueueMessage } from "../src/features/push/server/messages";
import { deliverQueuedPush } from "../src/features/push/server/push";
import { consumeQueue } from "../src/platform/server/queue";

/** 배치/재시도 옵션은 void.config.ts(QUEUES 상수)에서 선언한다. */
export default defineQueue<PushQueueMessage>((batch) =>
	consumeQueue("push", batch, (body) => deliverQueuedPush(body)),
);
