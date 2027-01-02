import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

import { PushSendError } from "@jwc/web-push/sender";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import maintenance from "../crons/maintenance";
import paymentPushSync from "../crons/payment-push-sync";
import pushConsumer from "../queues/push";
import smsConsumer from "../queues/sms";

/**
 * 운영 빌드의 void 래퍼는 server.ts를 거치지 않고 crons/·queues/ 핸들러를 직접 부른다 (ADR-0002).
 * 그래서 핸들러를 직접 불러도 작업 지표와 카탈로그 로그가 PostHog로 나가는지 실제 HTTP로 받아 확인한다.
 */

const mocks = vi.hoisted(() => {
	const pending: Promise<unknown>[] = [];
	return {
		config: { apiKey: "phc_test_only_key", host: "" },
		pending,
		deliverSms: vi.fn<() => Promise<"sent">>(),
		deliverPush: vi.fn<() => Promise<"sent">>(),
		syncPayments: vi.fn<
			() => Promise<{
				failedForms: number;
				formsChecked: number;
				notified: number;
			}>
		>(),
		cleanup: vi.fn<() => Promise<void>>(),
	};
});

vi.mock(import("void"), async (importOriginal) => ({
	...(await importOriginal()),
	waitUntil: (promise: Promise<unknown>) => {
		mocks.pending.push(promise);
	},
}));
vi.mock(import("../src/platform/server/runtime"), () => ({
	posthogConfig: () => mocks.config,
}));
vi.mock(import("../src/platform/server/db"), () => ({
	lookupVerificationsRepo: {
		deleteExpired: mocks.cleanup,
		issue: vi.fn<() => Promise<void>>(),
		verifyAndConsume: vi.fn<() => Promise<boolean>>(),
	},
}));
vi.mock(import("../src/platform/server/security/rate-limit"), () => ({
	cleanupRateLimits: mocks.cleanup,
}));
vi.mock(import("../src/features/push/server/payment-sync"), () => ({
	syncPaymentConfirmedPushes: mocks.syncPayments,
}));
vi.mock(import("../src/features/push/server/push"), () => ({
	deliverQueuedPush: mocks.deliverPush,
}));
vi.mock(import("../src/features/submissions/server/notify"), () => ({
	deliverSms: mocks.deliverSms,
}));

interface Received {
	body: string;
	path: string | undefined;
}

const received: Received[] = [];
let server: Server;

async function readBody(request: IncomingMessage): Promise<string> {
	let body = "";
	for await (const chunk of request) {
		body += String(chunk);
	}
	return body;
}

async function collect(
	request: IncomingMessage,
	response: ServerResponse,
): Promise<void> {
	received.push({ body: await readBody(request), path: request.url });
	response.writeHead(200, { "content-type": "application/json" });
	response.end("{}");
}

function bodyOf(path: string): string {
	return received
		.filter((request) => request.path === path)
		.map((request) => request.body)
		.join("\n");
}

function batchOf(queue: string) {
	const message = {
		ack: vi.fn<() => void>(),
		attempts: 1,
		body: { kind: "onCreate", traceId: "trace-1" },
		id: "m1",
		retry: vi.fn<() => void>(),
		timestamp: new Date(0),
	};
	const batch = {
		ackAll: vi.fn<() => void>(),
		messages: [message],
		queue,
		retryAll: vi.fn<() => void>(),
	};
	return { batch, message };
}

/** void 래퍼처럼 핸들러를 직접 부르고, waitUntil에 맡긴 전송까지 기다린다 */
async function invoke(handler: unknown, ...args: unknown[]): Promise<void> {
	if (typeof handler !== "function") {
		throw new TypeError("핸들러는 함수여야 한다");
	}
	const result: unknown = Reflect.apply(handler, undefined, args);
	await result;
	await Promise.all(mocks.pending);
}

describe("void가 직접 부르는 큐·크론 핸들러의 관측", () => {
	beforeAll(async () => {
		server = createServer((request, response) => {
			collect(request, response).catch(() => response.destroy());
		});
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		const address = server.address();
		if (address === null || typeof address === "string") {
			throw new Error("수집 서버 주소를 알 수 없습니다");
		}
		mocks.config.host = `http://127.0.0.1:${address.port}`;
	});

	beforeEach(() => {
		received.length = 0;
		mocks.pending.length = 0;
		mocks.deliverSms.mockReset().mockResolvedValue("sent");
		mocks.deliverPush.mockReset().mockResolvedValue("sent");
		mocks.syncPayments.mockReset().mockResolvedValue({
			failedForms: 0,
			formsChecked: 0,
			notified: 0,
		});
		mocks.cleanup.mockReset().mockResolvedValue();
	});

	afterAll(async () => {
		server.close();
		await once(server, "close");
	});

	it.each([
		["jwc-form-sms", smsConsumer, "sms.processed"],
		["jwc-form-push", pushConsumer, "push.processed"],
	])("%s 큐: 작업 지표와 처리 로그를 보낸다", async (queue, handler, log) => {
		const { batch, message } = batchOf(queue);
		await invoke(handler, batch, {});
		expect(message.ack).toHaveBeenCalledOnce();
		expect(bodyOf("/batch/")).toContain("worker_task_completed");
		expect(bodyOf("/batch/")).toContain(`queue:${queue}`);
		expect(bodyOf("/i/v1/logs")).toContain(log);
	});

	it.each([
		["30 0 * * *", maintenance, mocks.cleanup, 2],
		["0 */3 * * *", paymentPushSync, mocks.syncPayments, 1],
	])("크론 %s: 작업 지표를 보낸다", async (cron, handler, job, calls) => {
		await invoke(handler, { cron, scheduledTime: 0 }, {}, {});
		expect(job).toHaveBeenCalledTimes(calls);
		expect(bodyOf("/batch/")).toContain("worker_task_completed");
		expect(bodyOf("/batch/")).toContain(`cron:${cron}`);
	});

	it("문자 발송이 실패하면 실패 이벤트와 오류를 보내고 원문은 싣지 않는다", async () => {
		mocks.deliverSms.mockRejectedValue(new Error("secret-detail"));
		const { batch } = batchOf("jwc-form-sms");
		await invoke(smsConsumer, batch, {});
		expect(bodyOf("/batch/")).toContain("sms_failed");
		expect(bodyOf("/batch/")).toContain("$exception");
		expect(bodyOf("/batch/")).toContain("queue.sms");
		expect(received.map(({ body }) => body).join("\n")).not.toContain(
			"secret-detail",
		);
	});

	it.each([
		["다시 시도할 수 있는 실패", true, 1, 0],
		["다시 시도해도 같은 실패", false, 0, 1],
	])(
		"%s: 큐에 돌려줄지 끝낼지 정한다",
		async (_name, retryable, retries, acks) => {
			mocks.deliverPush.mockRejectedValue(
				new PushSendError(
					retryable ? 503 : 400,
					retryable,
					"웹푸시 서버 응답 오류",
				),
			);
			const { batch, message } = batchOf("jwc-form-push");
			await invoke(pushConsumer, batch, {});
			expect(message.retry).toHaveBeenCalledTimes(retries);
			expect(message.ack).toHaveBeenCalledTimes(acks);
			expect(bodyOf("/batch/")).toContain("queue.push");
		},
	);

	it("크론이 실패하면 ok:false를 보내고 오류를 void로 다시 던진다", async () => {
		mocks.syncPayments.mockRejectedValue(new Error("sheet down"));
		await expect(
			invoke(paymentPushSync, { cron: "0 */3 * * *", scheduledTime: 0 }, {}),
		).rejects.toThrow("sheet down");
		await Promise.all(mocks.pending);
		expect(bodyOf("/batch/")).toContain('"ok":false');
		expect(bodyOf("/batch/")).toContain("$exception");
	});
});
