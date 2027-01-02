import { isChoiceField, isDisplayOnly } from "./fields";
import type { FieldDef } from "./fields";
import type {
	DefinitionShape,
	HeaderRules,
	IntegrityIssue,
} from "./integrity-types";

type Notifications = DefinitionShape["notifications"];

/** 빈 문자열 템플릿은 설정되지 않은 것으로 본다 */
function hasTemplate(template: string | undefined): boolean {
	return template !== undefined && template !== "";
}

function hasAnyTemplate(notifications: Notifications): boolean {
	return (
		hasTemplate(notifications?.onCreate) || hasTemplate(notifications?.onUpdate)
	);
}

/** 알림/결제 설정 간 상호 의존성 */
export function checkNotifications(
	definition: DefinitionShape,
): IntegrityIssue[] {
	const { notifications } = definition;
	const exempt = definition.payment?.exemption?.notifications;
	const issues: IntegrityIssue[] = [];
	if (
		(hasAnyTemplate(notifications) || hasAnyTemplate(exempt)) &&
		!definition.contact
	) {
		issues.push({
			path: ["contact"],
			message: "알림을 보내려면 contact.phoneFieldId가 필요합니다",
		});
	}
	return issues;
}

/** 답 대신 시트에 적히는 이름들 */
function answerLabels(field: FieldDef): string[] {
	if (isChoiceField(field)) {
		return field.options.map(({ label }) => label.trim());
	}
	return field.type === "boolean"
		? [field.trueLabel.trim(), field.falseLabel.trim()]
		: [];
}

export function checkFieldRules(
	definition: DefinitionShape,
	rules: HeaderRules,
): IntegrityIssue[] {
	const issues: IntegrityIssue[] = [];
	const headers = new Set<string>(rules.reservedHeaders);
	for (const [index, field] of definition.fields.entries()) {
		if (isDisplayOnly(field)) {
			if (field.required) {
				issues.push({
					path: ["fields", index, "required"],
					message: "안내문(statement)은 필수일 수 없습니다",
				});
			}
			continue;
		}
		for (const header of rules.headersOf(field)) {
			if (headers.has(header)) {
				issues.push({
					path: ["fields", index, "columnHeader"],
					message: `시트 헤더 중복: ${header}`,
				});
			}
			headers.add(header);
		}
		if (
			isChoiceField(field) &&
			new Set(field.options.map((o) => o.value)).size !== field.options.length
		) {
			issues.push({
				path: ["fields", index, "options"],
				message: "옵션 값이 중복됩니다",
			});
		}
		const labels = rules.uniqueLabels ? answerLabels(field) : [];
		if (new Set(labels).size !== labels.length) {
			issues.push({
				path: ["fields", index, "options"],
				message: "선택지 이름이 겹칩니다",
			});
		}
	}
	return issues;
}
