import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { bytesToBase64Url } from "@jwc/common/encoding";
import { createFormsRepository } from "@jwc/db/forms";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { createSqliteTestDb } from "@jwc/db/testing";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { afterAll, afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { env as RuntimeEnv } from "void/env";

import { subscribeBrowserPush } from "../src/features/push/ui/device-push";
import { SERVICE_WORKER_SCRIPT } from "../src/routes/sw[.]js";

function migrationSqlList(): string[] {
	const directory = new URL("../db/migrations/", import.meta.url);
	return readdirSync(directory)
		.filter((name) => name.endsWith(".sql"))
		.toSorted()
		.map((file) => readFileSync(new URL(file, directory), "utf-8"));
}

const { mockEnqueuePaymentPush, testEnv } = vi.hoisted(() => {
	const enqueuePush = vi.fn<
		(formTitle: string, submissionId: string) => Promise<boolean>
	>(() => Promise.resolve(true));
	const env = {
		SITE_URL: "https://forms.example.org",
		BETTER_AUTH_SECRET: "test-only-auth-secret-longer-than-32-characters",
		ADMIN_EMAILS: "admin@example.org",
		ADMIN_PHONES: "admin@example.org=01012345678",
		DATA_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
		GOOGLE_SERVICE_ACCOUNT_EMAIL: "test@example.org",
		GOOGLE_PRIVATE_KEY: "unused",
		GOOGLE_SPREADSHEET_ID: "test-sheet",
		SUBMISSION_STORE: "memory",
		SMS_MODE: "log",
		SOLAPI_API_KEY: "",
		SOLAPI_API_SECRET: "",
		SOLAPI_SENDER: "",
		SMS_TRANSPORT: "solapi",
		SMS_RELAY_URL: undefined,
		SMS_RELAY_SECRET: undefined,
		PUSH_MODE: "log",
		VAPID_PUBLIC_KEY: "test-vapid-public",
		VAPID_PRIVATE_KEY: "test-vapid-private",
		VAPID_SUBJECT: "https://forms.example.org",
		POSTHOG_KEY: undefined,
		POSTHOG_HOST: "https://us.i.posthog.com",
		TURNSTILE_SITE_KEY: undefined,
		TURNSTILE_SECRET_KEY: undefined,
		ADMIN_SIGNUP_ENABLED: true,
	} satisfies typeof RuntimeEnv;
	return { mockEnqueuePaymentPush: enqueuePush, testEnv: env };
});

let activeSqlite: ReturnType<typeof createSqliteTestDb> | null = null;

vi.mock(import("../src/platform/server/db"), () => {
	activeSqlite = createSqliteTestDb(migrationSqlList());
	return {
		formsRepo: createFormsRepository(activeSqlite.db),
		pushSubscriptionsRepo: createPushSubscriptionsRepository(activeSqlite.db),
		submissionsRepo: createSubmissionsRepository(activeSqlite.db),
	};
});
vi.mock(import("void/env"), () => ({ env: testEnv }));
vi.mock(import("../src/features/push/server/push"), () => ({
	enqueuePaymentConfirmedPushBestEffort: mockEnqueuePaymentPush,
}));

function makeP256KeyBytes(fill: number): Uint8Array<ArrayBuffer> {
	const bytes = new Uint8Array(65);
	bytes[0] = 0x04;
	bytes.fill(fill, 1);
	return bytes;
}

function makeFakeSubscription(
	endpoint: string,
	serverKey: Uint8Array<ArrayBuffer>,
) {
	const unsubscribe = vi.fn<() => Promise<boolean>>(() =>
		Promise.resolve(true),
	);
	return {
		endpoint,
		options: { applicationServerKey: serverKey.buffer, userVisibleOnly: true },
		toJSON: () => ({
			endpoint,
			keys: {
				auth: bytesToBase64Url(new Uint8Array(16).fill(2)),
				p256dh: bytesToBase64Url(makeP256KeyBytes(3)),
			},
		}),
		unsubscribe,
	};
}

const PAID_FORM_DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "수련회",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	fields: [{ id: "phone", type: "phone", label: "전화번호", required: true }],
	pages: [{ id: "p1", title: "기본", fieldIds: ["phone"] }],
	payment: { account: "은행 123", amount: { kind: "fixed", value: 30_000 } },
};

describe("웹푸시 경계: VAPID 키 교체·SW 경로 검증·중복 입금 알림 차단", () => {
	afterEach(() => {
		mockEnqueuePaymentPush.mockClear();
		vi.unstubAllGlobals();
	});

	afterAll(() => {
		activeSqlite?.close();
		activeSqlite = null;
	});

	it("VAPID 공개 키가 교체되면 기존 브라우저 구독을 해지하고 새 키로 재구독한다", async () => {
		const oldKey = makeP256KeyBytes(0x11);
		const newKey = makeP256KeyBytes(0x22);
		const existing = makeFakeSubscription(
			"https://fcm.googleapis.com/fcm/send/old",
			oldKey,
		);
		const renewed = makeFakeSubscription(
			"https://fcm.googleapis.com/fcm/send/new",
			newKey,
		);
		const subscribe = vi.fn<() => Promise<typeof renewed>>(() =>
			Promise.resolve(renewed),
		);
		const registration = {
			pushManager: {
				getSubscription: vi.fn<() => Promise<typeof existing>>(() =>
					Promise.resolve(existing),
				),
				subscribe,
			},
		};
		vi.stubGlobal("Notification", {
			permission: "granted",
			requestPermission: () => Promise.resolve("granted"),
		});
		vi.stubGlobal("navigator", {
			serviceWorker: {
				ready: Promise.resolve(registration),
				register: () => Promise.resolve(registration),
			},
		});

		const result = await subscribeBrowserPush(bytesToBase64Url(newKey));
		expect(existing.unsubscribe).toHaveBeenCalledOnce();
		expect(subscribe).toHaveBeenCalledOnce();
		expect(result).toMatchObject({
			ok: true,
			subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/new" },
		});
	});

	it("Service Worker는 백슬래시(/\\evil.com)와 외부 출처 URL을 루트(/)로 안전하게 차단한다", async () => {
		const listeners = new Map<string, (event: unknown) => void>();
		const openedUrls: string[] = [];
		runInNewContext(SERVICE_WORKER_SCRIPT, {
			URL,
			self: {
				addEventListener: (type: string, fn: (event: unknown) => void) =>
					listeners.set(type, fn),
				clients: {
					claim: () => Promise.resolve(),
					matchAll: () => Promise.resolve([]),
					openWindow: (url: string) => {
						openedUrls.push(url);
						return Promise.resolve(null);
					},
				},
				location: { origin: "https://forms.example.org" },
				registration: { showNotification: () => Promise.resolve() },
				skipWaiting: () => Promise.resolve(),
			},
		});

		const onClick = listeners.get("notificationclick");
		const dispatchClick = async (url: string) => {
			let pending: Promise<unknown> = Promise.resolve();
			onClick?.({
				notification: { close: () => {}, data: { url } },
				waitUntil: (promise: Promise<unknown>) => {
					pending = promise;
				},
			});
			await pending;
		};
		await dispatchClick("/\\evil.com");
		await dispatchClick("//evil.com/phish");
		await dispatchClick("/r/sub-123?tab=info");

		expect(openedUrls).toStrictEqual([
			"https://forms.example.org/",
			"https://forms.example.org/",
			"https://forms.example.org/r/sub-123?tab=info",
		]);
	});

	it("markPaid는 미납 → 납입 전환 시에만 입금 확인 푸시를 적재하고 이미 납입된 응답에는 중복 발송하지 않는다", async () => {
		const { formsRepo, pushSubscriptionsRepo, submissionsRepo } =
			await import("../src/platform/server/db");
		const { responseStore } =
			await import("../src/features/forms/server/response-sheet");
		const { markPaid } =
			await import("../src/features/submissions/server/mark-paid");

		await formsRepo.insertForm({
			id: "f-paid",
			slug: "paid-camp",
			status: "draft",
			draftDefinition: PAID_FORM_DEFINITION,
			sheetName: "paid-camp",
			createdAt: 1,
			updatedAt: 1,
		});
		await formsRepo.publishVersion(
			{
				id: "v-paid",
				formId: "f-paid",
				version: 1,
				definition: PAID_FORM_DEFINITION,
				publishedAt: 2,
				publishedBy: "admin@example.org",
			},
			2,
		);
		await submissionsRepo.claimKey({
			id: "s-paid",
			formId: "f-paid",
			identityHash: "h-paid",
			now: 3,
		});
		await submissionsRepo.markStored("s-paid", 4, 0);
		await pushSubscriptionsRepo.upsertSubscription({
			id: "p-paid",
			submissionId: "s-paid",
			deviceId: "dev-paid-1",
			endpointHash: "eh-paid",
			encryptedSubscription: "enc-paid",
			createdAt: 5,
			updatedAt: 5,
		});

		const store = responseStore(
			{ spreadsheetId: "test-sheet", sheetName: "paid-camp" },
			PAID_FORM_DEFINITION,
		);
		await store.prepare();
		await store.put({
			id: "s-paid",
			submittedAt: 1000,
			paid: false,
			answers: { phone: "01012345678" },
		});

		await markPaid("s-paid", true);
		expect(mockEnqueuePaymentPush).toHaveBeenCalledOnce();

		await markPaid("s-paid", true);
		expect(mockEnqueuePaymentPush).toHaveBeenCalledOnce();

		await markPaid("s-paid", false);
		expect(mockEnqueuePaymentPush).toHaveBeenCalledOnce();
	});

	it("시트에서 이미 납입 완료된 신청 내역을 구독 전에 열람하면 뒤늦은 입금 확인 푸시 후보에서 제외된다", async () => {
		const { pushSubscriptionsRepo, submissionsRepo } =
			await import("../src/platform/server/db");
		const { responseStore } =
			await import("../src/features/forms/server/response-sheet");
		const { loadSubmissionView } =
			await import("../src/features/submissions/server/submission-view");

		await submissionsRepo.claimKey({
			id: "s-already-paid",
			formId: "f-paid",
			identityHash: "h-already-paid",
			now: 10,
		});
		await submissionsRepo.markStored("s-already-paid", 11, 0);
		const store = responseStore(
			{ spreadsheetId: "test-sheet", sheetName: "paid-camp" },
			PAID_FORM_DEFINITION,
		);
		await store.put({
			id: "s-already-paid",
			submittedAt: 1000,
			paid: true,
			answers: { phone: "01099998888" },
		});

		const view = await loadSubmissionView("s-already-paid");
		expect(view.paid).toBe(true);

		await pushSubscriptionsRepo.upsertSubscription({
			id: "p-late",
			submissionId: "s-already-paid",
			deviceId: "dev-late-1",
			endpointHash: "eh-late",
			encryptedSubscription: "enc-late",
			createdAt: 20,
			updatedAt: 20,
		});
		const candidates =
			await pushSubscriptionsRepo.listPendingPaymentPushCandidates();
		expect(
			candidates.some((item) => item.submissionId === "s-already-paid"),
		).toBe(false);
	});
});
