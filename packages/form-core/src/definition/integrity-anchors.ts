import { ANCHOR_ALLOWED_TYPES, anchorIneligibilityReason } from "./anchors";
import type { AnchorRole } from "./anchors";
import type { FieldDef } from "./fields";
import type { DefinitionShape, IntegrityIssue } from "./integrity-types";

/**
 * 기준 질문(식별·연락처·회비·진입)과 회비 면제 질문의 참조 무결성.
 * 기준 질문은 항상 표시되는 필수 질문이어야 하고 허용 타입은 anchors.ts가 정한다.
 */

function findField(
	definition: DefinitionShape,
	id: string,
): FieldDef | undefined {
	return definition.fields.find((field) => field.id === id);
}

function requireUnconditionalField(
	definition: DefinitionShape,
	fieldId: string,
	path: string[],
	role: AnchorRole,
): IntegrityIssue[] {
	const allowedTypes: readonly FieldDef["type"][] = ANCHOR_ALLOWED_TYPES[role];
	const field = findField(definition, fieldId);
	if (!field) {
		return [{ path, message: `존재하지 않는 필드: ${fieldId}` }];
	}
	if (!allowedTypes.includes(field.type)) {
		return [
			{
				path,
				message: `허용되지 않는 필드 타입(${field.type}). 허용: ${allowedTypes.join(", ")}`,
			},
		];
	}
	const page = definition.pages.find((p) => p.fieldIds.includes(fieldId));
	if (anchorIneligibilityReason(field, Boolean(page?.showIf))) {
		return [
			{
				path,
				message: `${fieldId} 필드는 필수이고 조건 없이 항상 표시되어야 합니다`,
			},
		];
	}
	return [];
}

export function checkIdentityAndContact(
	definition: DefinitionShape,
): IntegrityIssue[] {
	const issues = requireUnconditionalField(
		definition,
		definition.identity.fieldId,
		["identity", "fieldId"],
		"identity",
	);
	if (definition.contact) {
		issues.push(
			...requireUnconditionalField(
				definition,
				definition.contact.phoneFieldId,
				["contact", "phoneFieldId"],
				"contact",
			),
		);
	}
	return issues;
}

export function checkPayment(definition: DefinitionShape): IntegrityIssue[] {
	const amount = definition.payment?.amount;
	if (amount?.kind !== "byOption") {
		return [];
	}
	const issues = requireUnconditionalField(
		definition,
		amount.fieldId,
		["payment", "amount", "fieldId"],
		"payment",
	);
	const field = findField(definition, amount.fieldId);
	if (field?.type !== "single_choice") {
		return issues;
	}
	for (const option of field.options) {
		if (amount.amounts[option.value] === undefined) {
			issues.push({
				path: ["payment", "amount", "amounts"],
				message: `옵션 금액 누락: ${option.value}`,
			});
		}
	}
	return issues;
}

/** 진입 질문: 팝업으로 가장 먼저 묻는다 → 첫 페이지(조건 없음)의 첫 질문이어야 뒤 질문·페이지 조건이 참조할 수 있다 */
export function checkEntry(definition: DefinitionShape): IntegrityIssue[] {
	if (!definition.entry) {
		return [];
	}
	const { fieldId } = definition.entry;
	const path = ["entry", "fieldId"];
	const issues = requireUnconditionalField(definition, fieldId, path, "entry");
	if (issues.length > 0) {
		return issues;
	}
	const [firstPage] = definition.pages;
	if (firstPage?.fieldIds[0] !== fieldId) {
		return [{ path, message: "진입 질문은 첫 페이지의 첫 질문이어야 합니다" }];
	}
	return [];
}

/** 회비 면제 질문: 예/아니오 질문이면 된다 (숨겨져 답이 없으면 면제되지 않는다) */
export function checkExemption(definition: DefinitionShape): IntegrityIssue[] {
	const exemption = definition.payment?.exemption;
	if (!exemption) {
		return [];
	}
	const path = ["payment", "exemption", "fieldId"];
	const field = findField(definition, exemption.fieldId);
	if (!field) {
		return [{ path, message: `존재하지 않는 필드: ${exemption.fieldId}` }];
	}
	if (field.type !== "boolean") {
		return [{ path, message: "면제 기준은 예/아니오 질문이어야 합니다" }];
	}
	return [];
}
