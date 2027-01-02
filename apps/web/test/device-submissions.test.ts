// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
	isDevicePushPreferred,
	setDevicePushPreference,
} from "../src/features/push/ui/device-push-preference";
import {
	readDeviceSubmissions,
	recordDeviceSubmission,
	recordDeviceSubmissions,
} from "../src/features/submissions/ui/device-submissions";

describe("기기 최근 신청 내역 및 웹푸시 선호 저장소", () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it("최근 신청을 최신순으로 중복 없이 최대 5건까지 보관한다", () => {
		for (let i = 1; i <= 6; i += 1) {
			recordDeviceSubmission({
				formTitle: `폼 ${i}`,
				submissionId: `sub-id-000${i}`,
			});
		}
		recordDeviceSubmission({
			formTitle: "폼 4 수정",
			submissionId: "sub-id-0004",
		});

		const list = readDeviceSubmissions();
		expect(list.map((item) => item.submissionId)).toStrictEqual([
			"sub-id-0004",
			"sub-id-0006",
			"sub-id-0005",
			"sub-id-0003",
			"sub-id-0002",
		]);
		expect(list[0]?.formTitle).toBe("폼 4 수정");
	});

	it("손상된 localStorage 값과 잘못된 submissionId를 안전하게 무시한다", () => {
		localStorage.setItem("jwc-form-device-submissions", "{broken");
		expect(readDeviceSubmissions()).toStrictEqual([]);

		recordDeviceSubmission({
			formTitle: "잘못된 ID",
			submissionId: "bad!",
		});
		expect(readDeviceSubmissions()).toStrictEqual([]);
	});

	it("다른 기기에서 불러온 여러 건을 기존 목록과 중복 없이 병합한다", () => {
		recordDeviceSubmission({
			formTitle: "기존 폼",
			submissionId: "sub-id-old1",
		});
		recordDeviceSubmissions([
			{
				formTitle: "수련회",
				submissionId: "sub-id-new1",
			},
			{
				formTitle: "기존 폼 최신",
				submissionId: "sub-id-old1",
			},
		]);
		const list = readDeviceSubmissions();
		expect(list.map((item) => item.submissionId)).toStrictEqual([
			"sub-id-new1",
			"sub-id-old1",
		]);
		expect(list[1]?.formTitle).toBe("기존 폼 최신");
	});

	it("모르는 필드가 섞인 저장값도 읽는다", () => {
		localStorage.setItem(
			"jwc-form-device-submissions",
			JSON.stringify([
				{
					formSlug: "retreat",
					formTitle: "수련회",
					submissionId: "sub-id-0001",
					submittedAt: 2000,
				},
			]),
		);
		expect(readDeviceSubmissions()).toStrictEqual([
			{ formTitle: "수련회", submissionId: "sub-id-0001" },
		]);
	});

	it("기기 웹푸시 선호 상태를 저장하고 토글한다", () => {
		expect(isDevicePushPreferred()).toBe(false);
		setDevicePushPreference(true);
		expect(isDevicePushPreferred()).toBe(true);
		setDevicePushPreference(false);
		expect(isDevicePushPreferred()).toBe(false);
	});
});
