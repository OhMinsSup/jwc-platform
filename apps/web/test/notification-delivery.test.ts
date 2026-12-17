import { decryptJson, deriveDataKeys, encryptJson } from "@jwc/common/crypto";
import { bytesToBase64 } from "@jwc/common/encoding";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import type { SmsSender } from "@jwc/sms/sender";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { createSmsDelivery } from "../src/features/submissions/server/sms-delivery";
import type { SmsDeliveryDeps } from "../src/features/submissions/server/sms-delivery";

const NOW = Date.UTC(2026, 10, 6);
const QUEUED = {
	submissionId: "sub_1",
	idempotencyKey: "sub_1:onCreate:1",
	payload: "not-an-encrypted-payload",
};

function createHarness() {
	const queueSend = vi.fn<SmsDeliveryDeps["enqueue"]>().mockResolvedValue();
	const claim = vi
		.fn<SmsDeliveryDeps["claimDelivery"]>()
		.mockResolvedValue(true);
	const complete = vi
		.fn<SmsDeliveryDeps["completeDelivery"]>()
		.mockResolvedValue();
	const release = vi
		.fn<SmsDeliveryDeps["releaseDeliveryClaim"]>()
		.mockResolvedValue();
	const send = vi
		.fn<SmsSender["send"]>()
		.mockResolvedValue({ messageId: "fake-message" });
	const keys = vi.fn<SmsDeliveryDeps["dataKeys"]>();
	const delivery = createSmsDelivery({
		claimDelivery: claim,
		completeDelivery: complete,
		dataKeys: keys,
		enqueue: queueSend,
		releaseDeliveryClaim: release,
		smsMode: () => "log",
		smsSender: () => ({ send }),
		submissionLink: () => "https://example.test/r/sub_1",
	});
	return { delivery, queueSend, claim, complete, release, send, keys };
}

describe(createSmsDelivery, () => {
	let h: ReturnType<typeof createHarness>;

	beforeEach(async () => {
		h = createHarness();
		h.keys.mockResolvedValue(
			await deriveDataKeys(bytesToBase64(new Uint8Array(32).fill(7))),
		);
	});

	it("신규 큐 메시지는 조회 토큰·멱등 키·연락처를 모두 암호화하고 그대로 발송한다", async () => {
		const parsed = parseFormDefinition(retreat2026Definition);
		if (!parsed.ok) {
			throw new Error("잘못된 테스트 폼 정의");
		}
		const intent = {
			submissionId: "private-capability-token-fixture",
			idempotencyKey: "private-capability-token-fixture:onCreate:1",
			kind: "onCreate" as const,
		};
		await expect(
			h.delivery.enqueueNotification(
				parsed.definition,
				{ name: "테스트", phone: "01012345678" },
				intent,
			),
		).resolves.toBe(true);
		const queued: unknown = h.queueSend.mock.calls[0]?.[0];
		const envelope = z
			.object({ version: z.literal(2), payload: z.string() })
			.parse(queued);
		expect(JSON.stringify(queued)).not.toMatch(
			/private-capability-token-fixture|01012345678/u,
		);
		const dataKeys = await h.keys();
		await expect(
			decryptJson(dataKeys.encryption, envelope.payload),
		).resolves.toMatchObject({ ...intent, to: "01012345678" });
		await expect(h.delivery.deliverSms(queued, NOW)).resolves.toBe("sent");
		expect(h.claim).toHaveBeenCalledWith(
			expect.objectContaining({
				submissionId: intent.submissionId,
				idempotencyKey: intent.idempotencyKey,
			}),
		);
	});

	it("발송기에 알림의 멱등 키와 큐 메시지의 traceId를 넘긴다", async () => {
		const keys = await h.keys();
		const payload = await encryptJson(keys.encryption, {
			...QUEUED,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		await expect(
			h.delivery.deliverSms({ version: 2, payload, traceId: "ray-1" }, NOW),
		).resolves.toBe("sent");
		expect(h.send).toHaveBeenCalledWith("01012345678", "안내", {
			idempotencyKey: QUEUED.idempotencyKey,
			requestId: "ray-1",
		});
	});

	it("암호화된 신규 메시지에 잘못된 키를 사용하면 발송하지 않는다", async () => {
		const original = await h.keys();
		const payload = await encryptJson(original.encryption, {
			...QUEUED,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		h.keys.mockResolvedValue(
			await deriveDataKeys(bytesToBase64(new Uint8Array(32).fill(8))),
		);
		await expect(
			h.delivery.deliverSms({ version: 2, payload }, NOW),
		).rejects.toMatchObject({ name: "OperationError" });
		expect(h.send).not.toHaveBeenCalled();
	});

	it("신규 메시지의 바깥 ID를 바꿔도 암호문에 묶인 발송 문맥을 바꿀 수 없다", async () => {
		const dataKeys = await h.keys();
		const payload = await encryptJson(dataKeys.encryption, {
			submissionId: QUEUED.submissionId,
			idempotencyKey: QUEUED.idempotencyKey,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		await expect(
			h.delivery.deliverSms(
				{
					version: 2,
					payload,
					submissionId: "forged-id",
					idempotencyKey: "forged-key",
					kind: "onUpdate",
				},
				NOW,
			),
		).resolves.toBe("sent");
		expect(h.claim).toHaveBeenCalledWith(
			expect.objectContaining({
				submissionId: QUEUED.submissionId,
				idempotencyKey: QUEUED.idempotencyKey,
				kind: "onCreate",
			}),
		);
	});

	it.each(["onReminder", "unsupported"])(
		"지원하지 않는 %s 대기 문자는 복호화·발송·기록 없이 소진한다",
		async (kind) => {
			await expect(
				h.delivery.deliverSms({ ...QUEUED, kind }, NOW),
			).resolves.toBe("discarded");
			expect(h.keys).not.toHaveBeenCalled();
			expect(h.claim).not.toHaveBeenCalled();
			expect(h.send).not.toHaveBeenCalled();
		},
	);

	it("구조가 잘못된 메시지는 발송하지 않는다", async () => {
		await expect(
			h.delivery.deliverSms(
				{ ...QUEUED, kind: "onCreate", payload: null },
				NOW,
			),
		).rejects.toMatchObject({ name: "ZodError" });
		expect(h.send).not.toHaveBeenCalled();
		expect(h.claim).not.toHaveBeenCalled();
	});

	it.each(["onCreate", "onUpdate"])(
		"%s 문자는 계속 발송하고 발송 사실을 기록한다",
		async (kind) => {
			const dataKeys = await h.keys();
			const payload = { to: "01012345678", text: "신청 내용 안내" };
			const message = {
				...QUEUED,
				kind,
				payload: await encryptJson(dataKeys.encryption, payload),
			};
			await expect(h.delivery.deliverSms(message, NOW)).resolves.toBe("sent");
			expect(h.send).toHaveBeenCalledExactlyOnceWith(payload.to, payload.text, {
				idempotencyKey: QUEUED.idempotencyKey,
				requestId: undefined,
			});
			expect(h.claim).toHaveBeenCalledWith(
				expect.objectContaining({ kind, createdAt: NOW, status: "logged" }),
			);
		},
	);

	it("이미 선점·발송한 신청 알림은 외부 발송 없이 건너뛴다", async () => {
		const dataKeys = await h.keys();
		const payload = await encryptJson(dataKeys.encryption, {
			submissionId: QUEUED.submissionId,
			idempotencyKey: QUEUED.idempotencyKey,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		h.claim.mockResolvedValue(false);
		await expect(
			h.delivery.deliverSms({ version: 2, payload }, NOW),
		).resolves.toBe("duplicate");
		expect(h.send).not.toHaveBeenCalled();
		expect(h.complete).not.toHaveBeenCalled();
	});

	it("외부 발송이 실패하면 선점 행을 해제해 재시도가 다시 보낼 수 있게 한다", async () => {
		const dataKeys = await h.keys();
		const payload = await encryptJson(dataKeys.encryption, {
			submissionId: QUEUED.submissionId,
			idempotencyKey: QUEUED.idempotencyKey,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		h.send.mockRejectedValueOnce(new Error("temporary failure"));
		await expect(
			h.delivery.deliverSms({ version: 2, payload }, NOW),
		).rejects.toThrow("temporary failure");
		expect(h.release).toHaveBeenCalledOnce();
		expect(h.complete).not.toHaveBeenCalled();
	});

	it("외부 발송 성공 후 기록 갱신이 실패해도 선점 행을 지우지 않는다 (중복 SMS 방지)", async () => {
		const dataKeys = await h.keys();
		const payload = await encryptJson(dataKeys.encryption, {
			submissionId: QUEUED.submissionId,
			idempotencyKey: QUEUED.idempotencyKey,
			kind: "onCreate",
			to: "01012345678",
			text: "안내",
		});
		h.complete.mockRejectedValueOnce(new Error("D1 busy"));
		await expect(
			h.delivery.deliverSms({ version: 2, payload }, NOW),
		).resolves.toBe("sent");
		expect(h.send).toHaveBeenCalledOnce();
		expect(h.release).not.toHaveBeenCalled();
	});
});
