import { describe, expect, it } from "vite-plus/test";

import { validateAnswers } from "../src/answers/validate";
import { parseFormDefinition } from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import { formLayout } from "../src/definition/layout";
import { nextStep, resolveVisibility } from "../src/logic/visibility";
import {
	messageVariables,
	renderTemplate,
	templateFor,
} from "../src/messaging";
import { computeAmount, exemptionOf } from "../src/payment";
import { columnCellOf, headerRow, sheetPlan } from "../src/sheet/columns";
import { createSheetRowParser, toSheetRow } from "../src/sheet/rows";
import { retreat, validRetreatAnswers } from "./fixtures";

const VIP_ANSWERS = {
	...validRetreatAnswers,
	is_vip: true,
	inviter: "김친구 (95또래)",
};

const LINK = { submissionId: "s1", link: "https://x/r/s1" };

function issuesOf(definition: unknown): string[] {
	const parsed = parseFormDefinition(definition);
	return parsed.ok ? [] : parsed.issues.map((issue) => issue.message);
}

function withPersonalOrder(
	definition: FormDefinition,
	fieldIds: string[],
): FormDefinition {
	return {
		...definition,
		pages: definition.pages.map((page) =>
			page.id === "personal" ? { ...page, fieldIds } : page,
		),
	};
}

describe("진입 질문(entry) 무결성", () => {
	it("수련회 샘플(VIP 진입 질문)은 유효하다", () => {
		expect(issuesOf(retreat())).toStrictEqual([]);
	});

	it("첫 페이지의 첫 질문이 아니면 거부한다", () => {
		const base = retreat();
		const [first, ...rest] = base.pages[0]?.fieldIds ?? [];
		const moved = withPersonalOrder(base, [
			...rest.slice(0, 3),
			first ?? "",
			...rest.slice(3),
		]);
		expect(issuesOf(moved)).toContain(
			"진입 질문은 첫 페이지의 첫 질문이어야 합니다",
		);
	});

	it("예/아니오 질문이 아니면 거부한다", () => {
		const definition = { ...retreat(), entry: { fieldId: "name" } };
		expect(issuesOf(definition).join("\n")).toContain(
			"허용되지 않는 필드 타입",
		);
	});

	it("필수가 아니면 거부한다", () => {
		const base = retreat();
		const definition = {
			...base,
			fields: base.fields.map((field) =>
				field.id === "is_vip" ? { ...field, required: false } : field,
			),
		};
		expect(issuesOf(definition).join("\n")).toContain("필수이고 조건 없이");
	});
});

describe("회비 면제(exemption)", () => {
	const definition = retreat();

	it("면제 질문에 '예'면 0원과 면제 이름, '아니오'면 옵션 금액", () => {
		expect(computeAmount(definition, VIP_ANSWERS)).toBe(0);
		expect(exemptionOf(definition, VIP_ANSWERS)).toBe("VIP");
		expect(computeAmount(definition, validRetreatAnswers)).toBe(45_000);
		expect(exemptionOf(definition, validRetreatAnswers)).toBeNull();
	});

	it("면제 응답에는 면제 전용 문구를, 아니면 기본 문구를 쓴다", () => {
		const vipText = renderTemplate(
			templateFor(definition, "onCreate", VIP_ANSWERS) ?? "",
			messageVariables(definition, VIP_ANSWERS, LINK),
		);
		expect(vipText).toContain("VIP로 수련회 신청완료");
		expect(vipText).toContain("초대해 준 친구: 김친구 (95또래)");
		expect(vipText).not.toContain("계좌");
		expect(templateFor(definition, "onCreate", validRetreatAnswers)).toBe(
			definition.notifications?.onCreate,
		);
	});

	it("면제 전용 문구가 없는 알림은 기본 문구로 돌아간다", () => {
		const { payment } = definition;
		if (!payment?.exemption) {
			throw new Error("샘플에 면제 설정이 없습니다");
		}
		const noUpdate: FormDefinition = {
			...definition,
			payment: {
				...payment,
				exemption: {
					...payment.exemption,
					notifications: { onCreate: "VIP {{link}}" },
				},
			},
		};
		expect(templateFor(noUpdate, "onUpdate", VIP_ANSWERS)).toBe(
			definition.notifications?.onUpdate,
		);
	});

	it("면제 기준이 예/아니오 질문이 아니면 거부한다", () => {
		const { payment } = definition;
		if (!payment?.exemption) {
			throw new Error("샘플에 면제 설정이 없습니다");
		}
		const broken = {
			...definition,
			payment: {
				...payment,
				exemption: { ...payment.exemption, fieldId: "name" },
			},
		};
		expect(issuesOf(broken)).toContain(
			"면제 기준은 예/아니오 질문이어야 합니다",
		);
	});

	it("면제 전용 문구가 있으면 연락처 설정이 필요하다", () => {
		const { contact: _contact, notifications: _n, ...rest } = definition;
		expect(issuesOf(rest).join("\n")).toContain("contact.phoneFieldId");
	});
});

describe("VIP 분기", () => {
	const definition = retreat();

	it("VIP는 초대한 친구를 필수로 입력하고, 일반 신청자에게는 그 질문이 없다", () => {
		const { inviter: _inviter, ...missing } = VIP_ANSWERS;
		const vip = validateAnswers(definition, missing);
		expect(vip.ok).toBe(false);
		expect(vip.ok ? {} : vip.errors).toHaveProperty("inviter");

		const normal = validateAnswers(definition, {
			...validRetreatAnswers,
			inviter: "새어 나가면 안 되는 값",
		});
		expect(normal.ok && normal.answers).not.toHaveProperty("inviter");
	});

	it("진입 질문에 답하지 않으면 첫 페이지를 넘어갈 수 없다", () => {
		const { is_vip: _vip, ...rest } = validRetreatAnswers;
		const result = validateAnswers(definition, rest);
		expect(result.ok ? {} : result.errors).toHaveProperty("is_vip");
		const layout = formLayout(definition);
		const visibility = resolveVisibility(layout, VIP_ANSWERS);
		expect(nextStep(layout, visibility, "personal")).toStrictEqual({
			kind: "page",
			pageId: "attendance",
		});
	});
});

describe("회비 면제(VIP) 시트 코덱", () => {
	const definition = retreat();
	const plan = sheetPlan(definition);

	it("면제 응답은 납입여부에 '면제'를 쓰고 읽으면 paid=false", () => {
		const headers = headerRow(definition);
		const vip = validateAnswers(definition, VIP_ANSWERS);
		if (!vip.ok) {
			throw new Error("vip answers invalid");
		}
		const row = toSheetRow(plan, headers, {
			id: "sub_vip",
			submittedAt: Date.UTC(2026, 4, 1, 3, 0, 0),
			paid: undefined,
			answers: vip.answers,
		});
		expect(row[headers.indexOf("VIP")]).toBe("네, 초대받았어요");
		expect(row[headers.indexOf("초대자")]).toBe("김친구 (95또래)");
		expect(row[headers.indexOf("납입여부")]).toBe("면제");
		const parsed = createSheetRowParser(
			plan,
			headers,
		)(row.map((cell) => cell ?? ""));
		expect(parsed.paid).toBe(false);
		expect(parsed.answers.is_vip).toBe(true);
	});

	it("납입여부 드롭다운은 면제 설정이 있으면 '면제'를 포함하고 없으면 뺀다", () => {
		const paidColumn = plan.byHeader.get("납입여부");
		if (!paidColumn) {
			throw new Error("paid column missing");
		}
		expect(columnCellOf(paidColumn, definition).choices).toStrictEqual([
			"납입",
			"미납",
			"면제",
		]);
		const noExemption = parseFormDefinition({
			...definition,
			payment: definition.payment
				? { ...definition.payment, exemption: undefined }
				: undefined,
		});
		if (!noExemption.ok) {
			throw new Error("noExemption invalid");
		}
		expect(
			columnCellOf(paidColumn, noExemption.definition).choices,
		).toStrictEqual(["납입", "미납"]);
	});
});
