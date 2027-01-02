import { defineQueue } from "void";

import type { SmsMessage } from "../src/features/submissions/server/messages";
import { deliverSms } from "../src/features/submissions/server/notify";
import { consumeQueue } from "../src/platform/server/queue";

/** 배치/재시도 옵션은 void.config.ts(QUEUES 상수)에서 선언한다. */
export default defineQueue<SmsMessage>((batch) =>
	consumeQueue("sms", batch, (body) => deliverSms(body, Date.now())),
);
