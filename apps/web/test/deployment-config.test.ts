import { existsSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { cron as maintenanceCron } from "../crons/maintenance";
import { cron as paymentPushSyncCron } from "../crons/payment-push-sync";
import { QUEUES } from "../src/platform/server/queue-config";
import config from "../void.config";

describe("Cloudflare 배포 대상과 큐 이름 계약", () => {
	it("Secret 등록과 배포가 명시한 같은 Worker를 사용한다", () => {
		expect(config.cloudflare?.name).toBe("jwc-form");
		expect(config.cloudflare?.main).toBe("./server.ts");
	});

	it("사용자가 연결한 운영 Custom Domain을 배포 설정에 유지한다", () => {
		expect(config.cloudflare?.routes).toStrictEqual([
			{ pattern: "veloss-todo.uk", custom_domain: true },
		]);
	});

	it("운영 주소는 Custom Domain만 열고, 배포 준비 확인용 미리보기 URL은 켠다", () => {
		expect(config.cloudflare?.workers_dev).toBe(false);
		expect(config.cloudflare?.preview_urls).toBe(true);
	});

	it("발견된 SMS·웹푸시 큐의 자동 생성 이름이 생산자와 소비자에 일치한다", () => {
		const worker = config.cloudflare?.name ?? "";
		const expectedQueues = [
			{ file: "../queues/sms.ts", spec: QUEUES.sms, suffix: "sms" },
			{ file: "../queues/push.ts", spec: QUEUES.push, suffix: "push" },
		];
		for (const item of expectedQueues) {
			expect(existsSync(new URL(item.file, import.meta.url))).toBe(true);
			expect(`${worker}-${item.suffix}`).toBe(item.spec.name);
		}
		expect(config.cloudflare?.queues?.producers).toStrictEqual(
			expectedQueues.map(({ spec }) => ({
				binding: spec.binding,
				queue: spec.name,
			})),
		);
	});

	it("큐 소비자 설정이 QUEUES 단일 소스와 일치한다", () => {
		expect(config.cloudflare?.queues?.consumers).toStrictEqual(
			Object.values(QUEUES).map((spec) => ({
				max_batch_size: spec.maxBatchSize,
				max_retries: spec.maxRetries,
				queue: spec.name,
				retry_delay: spec.retryDelay,
			})),
		);
	});

	it("등록된 Cron 작업 파일이 존재하고 3시간 입금 확인 동기화 주기를 유지한다", () => {
		expect(
			existsSync(new URL("../crons/maintenance.ts", import.meta.url)),
		).toBe(true);
		expect(
			existsSync(new URL("../crons/payment-push-sync.ts", import.meta.url)),
		).toBe(true);
		expect(maintenanceCron).toBe("30 0 * * *");
		expect(paymentPushSyncCron).toBe("0 */3 * * *");
	});
});
