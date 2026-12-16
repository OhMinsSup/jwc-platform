import { describe, expect, it } from "vite-plus/test";

import {
	messageVariables,
	renderTemplate,
	templateFor,
} from "../src/messaging";
import { computeAmount } from "../src/payment";
import { createZoneClock } from "../src/time";
import { retreat, validRetreatAnswers } from "./fixtures";

describe("메시지", () => {
	const definition = retreat();

	it("옵션별 금액을 계산한다", () => {
		expect(computeAmount(definition, { stay_type: "full" })).toBe(65_000);
		expect(computeAmount(definition, {})).toBeNull();
	});

	it("템플릿에 필드 라벨과 내장 변수를 채운다", () => {
		const variables = messageVariables(definition, validRetreatAnswers, {
			submissionId: "s1",
			link: "https://x/r/s1",
		});
		const text = renderTemplate(
			templateFor(definition, "onCreate", validRetreatAnswers) ?? "",
			variables,
		);
		expect(text).toContain("홍길동님, 수련회 신청완료");
		expect(text).toContain("금액: 45,000원 (1박2일)");
		expect(text).toContain("https://x/r/s1");
	});

	it("알 수 없는 변수는 빈 문자열", () => {
		expect(renderTemplate("a{{nope}}b", {})).toBe("ab");
	});
});

describe(createZoneClock, () => {
	it("KST로 변환한다 (자정 경계)", () => {
		expect(
			createZoneClock("Asia/Seoul").dateTime(Date.UTC(2026, 5, 24, 15, 0, 0)),
		).toBe("2026-06-25 00:00:00");
	});

	it("DST가 있는 타임존도 Intl이 처리한다", () => {
		expect(
			createZoneClock("America/New_York").dateTime(
				Date.UTC(2026, 2, 8, 7, 30, 0),
			),
		).toBe("2026-03-08 03:30:00");
		expect(
			createZoneClock("America/New_York").dateTime(
				Date.UTC(2026, 2, 8, 6, 30, 0),
			),
		).toBe("2026-03-08 01:30:00");
	});

	it("마감 비교용 로컬 시각은 분까지 T로 잇는다", () => {
		expect(
			createZoneClock("Asia/Seoul").local(Date.UTC(2026, 5, 24, 15, 0, 0)),
		).toBe("2026-06-25T00:00");
	});
});
