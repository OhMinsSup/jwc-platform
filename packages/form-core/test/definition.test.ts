import { describe, expect, it } from "vite-plus/test";

import { parseFormDefinition } from "../src/definition/definition";
import { retreat2026Definition } from "../src/samples/retreat-2026";

const clone = () => structuredClone(retreat2026Definition);

/** 인덱스 접근 결과를 확정한다 (샘플 정의 구조가 바뀌면 테스트가 바로 실패하도록) */
function itemAt<T>(items: T[], index: number): T {
	const item = items[index];
	if (item === undefined) {
		throw new Error(`샘플 정의에 ${index}번 항목이 없습니다`);
	}
	return item;
}

function issuesOf(input: unknown): string[] {
	const result = parseFormDefinition(input);
	return result.ok ? [] : result.issues.map((issue) => issue.message);
}

describe(parseFormDefinition, () => {
	it("샘플 수련회 정의는 유효하다", () => {
		expect(parseFormDefinition(retreat2026Definition).ok).toBe(true);
	});

	it("필드 id 중복을 거부한다", () => {
		const input = clone();
		input.fields.push({ ...itemAt(input.fields, 0), id: "name" });
		expect(issuesOf(input).join(",")).toContain("필드 id 중복");
	});

	it("뒤쪽 필드를 참조하는 조건을 거부한다 (순환 방지)", () => {
		const input = clone();
		const name = input.fields.find((f) => f.id === "name");
		if (name) {
			name.showIf = { op: "answered", fieldId: "stay_type" };
		}
		expect(issuesOf(input).join(",")).toContain("앞쪽 필드만");
	});

	it("페이지에 배치되지 않은 필드를 거부한다", () => {
		const input = clone();
		const attendance = itemAt(input.pages, 1);
		input.pages[1] = {
			...attendance,
			fieldIds: attendance.fieldIds.filter((id) => id !== "ride_details"),
		};
		expect(issuesOf(input).join(",")).toContain(
			"배치되지 않은 필드: ride_details",
		);
	});

	it("옵션별 금액이 빠지면 거부한다", () => {
		const input = clone();
		if (input.payment?.amount.kind === "byOption") {
			const { day: _removed, ...rest } = input.payment.amount.amounts;
			input.payment.amount.amounts = rest;
		}
		expect(issuesOf(input).join(",")).toContain("옵션 금액 누락: day");
	});

	it("조건부 필드를 identity로 쓰면 거부한다", () => {
		const input = clone();
		input.identity = { fieldId: "pickup_time" };
		expect(issuesOf(input).length).toBeGreaterThan(0);
	});

	it("예약어 필드 id를 거부한다", () => {
		const input = clone();
		input.fields.push({ id: "amount", type: "number", label: "금액" });
		input.pages[0]?.fieldIds.push("amount");
		expect(issuesOf(input).join(",")).toContain("예약어");
	});

	it("알림 템플릿이 있는데 contact가 없으면 거부한다", () => {
		const input = clone();
		input.contact = undefined;
		expect(issuesOf(input).join(",")).toContain("contact.phoneFieldId");
	});
});

describe("이전 정의 호환성", () => {
	it("기존 미입금 알림 설정을 제거해 읽고 신청·수정 알림과 회비는 유지한다", () => {
		const legacy = {
			...clone(),
			payment: {
				...retreat2026Definition.payment,
				reminder: { firstAfterDays: 7, intervalDays: 7, maxCount: 3 },
			},
			notifications: {
				...retreat2026Definition.notifications,
				onReminder: "기존 미입금 안내",
			},
		};
		const parsed = parseFormDefinition(legacy);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) {
			throw new Error("이전 정의를 읽을 수 없습니다");
		}
		expect(parsed.definition.payment).not.toHaveProperty("reminder");
		expect(parsed.definition.notifications).not.toHaveProperty("onReminder");
		expect(parsed.definition.payment?.amount).toStrictEqual(
			legacy.payment.amount,
		);
		expect(parsed.definition.notifications).toMatchObject({
			onCreate: legacy.notifications.onCreate,
			onUpdate: legacy.notifications.onUpdate,
		});
	});
});

describe("수련회 예시 정의", () => {
	it("소속 없이 또래만 받고, 섬김 영역은 체크박스 다중 선택이며 시트 열 이름은 '섬김 지원'이다", () => {
		expect(
			retreat2026Definition.fields.some((item) => item.id === "department"),
		).toBe(false);
		const field = retreat2026Definition.fields.find(
			(item) => item.id === "tf_team",
		);
		expect(field).toMatchObject({
			type: "multi_choice",
			label: "섬김 영역",
			columnHeader: "섬김 지원",
		});
		expect(
			field?.type === "multi_choice" && field.options.map((o) => o.label),
		).toStrictEqual(["행정팀", "프로그램팀", "찬양팀", "미디어팀", "자막팀"]);
	});

	it("또래 선택지는 최신 또래(08또래)부터 내림차순(86또래)으로 정렬된다", () => {
		const age = retreat2026Definition.fields.find(
			(item) => item.id === "age_group",
		);
		const labels =
			age?.type === "single_choice" ? age.options.map((o) => o.label) : [];
		expect(labels[0]).toBe("08또래");
		expect(labels[8]).toBe("00또래");
		expect(labels[9]).toBe("99또래");
		expect(labels.at(-1)).toBe("86또래");
	});
});
