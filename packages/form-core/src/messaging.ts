import type { Answers } from "./answers/value";
import type { FormDefinition, NotificationKind } from "./definition/definition";
import type { BuiltinTemplateKey } from "./definition/reserved";
import { formatFieldValue } from "./field-types/values";

const TEMPLATE_TOKEN = /\{\{\s*(?<key>[a-z][a-z0-9_]*)\s*\}\}/gu;
const KO_NUMBER_FORMAT = new Intl.NumberFormat("ko-KR");

/** 면제 응답이면 면제 이름(예: "VIP"), 아니면 null. 면제 질문에 "예"로 답한 경우만 면제다 */
export function exemptionOf(
	definition: FormDefinition,
	answers: Answers,
): string | null {
	const exemption = definition.payment?.exemption;
	return exemption && answers[exemption.fieldId] === true
		? exemption.label
		: null;
}

/** 결제 금액. 결제 설정이 없거나 금액을 정할 수 없으면 null, 면제 응답이면 0 */
export function computeAmount(
	definition: FormDefinition,
	answers: Answers,
): number | null {
	const amount = definition.payment?.amount;
	if (!amount) {
		return null;
	}
	if (exemptionOf(definition, answers) !== null) {
		return 0;
	}
	if (amount.kind === "fixed") {
		return amount.value;
	}
	const selected = answers[amount.fieldId];
	return typeof selected === "string"
		? (amount.amounts[selected] ?? null)
		: null;
}

export interface MessageContext {
	link: string;
	submissionId: string;
}

/** 템플릿 변수 = 필드 표시값(fieldId 키) + 내장 변수 */
export function messageVariables(
	definition: FormDefinition,
	answers: Answers,
	context: MessageContext,
): Record<string, string> {
	const variables: Record<string, string> = {};
	for (const field of definition.fields) {
		const value = answers[field.id];
		variables[field.id] =
			value === undefined ? "" : formatFieldValue(field, value);
	}
	const amount = computeAmount(definition, answers);
	const builtins: Record<BuiltinTemplateKey, string> = {
		title: definition.title,
		amount: amount === null ? "" : KO_NUMBER_FORMAT.format(amount),
		account: definition.payment?.account ?? "",
		link: context.link,
		submission_id: context.submissionId,
	};
	return { ...variables, ...builtins };
}

/** {{key}} 치환. 알 수 없는 키는 빈 문자열 */
export function renderTemplate(
	template: string,
	variables: Record<string, string>,
): string {
	return template.replaceAll(
		TEMPLATE_TOKEN,
		(_, key: string) => variables[key] ?? "",
	);
}

/** 보낼 알림 문구. 면제 응답이고 면제 전용 문구가 있으면 그 문구, 아니면 기본 문구 */
export function templateFor(
	definition: FormDefinition,
	kind: NotificationKind,
	answers: Answers,
): string | undefined {
	const exempt = exemptionOf(definition, answers) !== null;
	const exemptTemplate = definition.payment?.exemption?.notifications?.[kind];
	return exempt && exemptTemplate !== undefined
		? exemptTemplate
		: definition.notifications?.[kind];
}
