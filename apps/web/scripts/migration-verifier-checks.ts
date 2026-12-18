import type { FormDefinition } from "@jwc/form-core/definition/definition";
import {
	columnHeaderOf,
	isChoiceField,
	isDisplayOnly,
} from "@jwc/form-core/definition/fields";
import { RESERVED_TEMPLATE_KEYS } from "@jwc/form-core/definition/reserved";
import { RETREAT_RIDE_FIELD_IDS } from "@jwc/form-core/samples/retreat-ride";
import type { FakeSheets } from "@jwc/google/testing";

const TEMPLATE_TOKEN = /\{\{\s*(?<key>[a-z][a-z0-9_]*)\s*\}\}/gu;
const CANONICAL_RETREAT_IDS = new Set([
	"department",
	"arrival_at",
	"arrival_note",
	"can_ride",
	...RETREAT_RIDE_FIELD_IDS,
	"tf_team",
]);
const HINT_KEYWORDS = ["소속", "차량", "픽업", "섬김", "TF", "참석"] as const;

export interface FieldSummary {
	columnHeader: string;
	id: string;
	label: string;
	required: boolean;
	type: string;
}

export function detectUnmatchedHints(definition: FormDefinition): string[] {
	const hints: string[] = [];
	for (const field of definition.fields) {
		if (isDisplayOnly(field) || CANONICAL_RETREAT_IDS.has(field.id)) {
			continue;
		}
		const text = `${field.label} ${columnHeaderOf(field)}`;
		if (HINT_KEYWORDS.some((keyword) => text.includes(keyword))) {
			hints.push(
				`질문 id="${field.id}" (제목: "${field.label}", 열: "${columnHeaderOf(field)}")는 표준 ID가 아니므로 자동 변환 규칙 확인이 필요합니다`,
			);
		}
	}
	return hints;
}

export function summarizeFields(definition: FormDefinition): FieldSummary[] {
	return definition.fields
		.filter((field) => !isDisplayOnly(field))
		.map((field) => ({
			id: field.id,
			type: field.type,
			label: field.label,
			columnHeader: columnHeaderOf(field),
			required: field.required,
		}));
}

interface SheetTableColumnSummary {
	header: string;
	type: string;
}

export interface SheetTablesSummary {
	afterActive: { columns: SheetTableColumnSummary[]; name: string }[];
	afterBackup: string[];
	before: string[];
}

function templateKeysOf(template: string): string[] {
	return [...template.matchAll(TEMPLATE_TOKEN)]
		.map((match) => match.groups?.key ?? "")
		.filter((key) => key.length > 0);
}

function collectTemplates(definition: FormDefinition): string[] {
	const exempt = definition.payment?.exemption?.notifications;
	return [
		definition.notifications?.onCreate,
		definition.notifications?.onUpdate,
		exempt?.onCreate,
		exempt?.onUpdate,
	].filter((item): item is string => Boolean(item));
}

/** 알림 문자 템플릿에서 삭제됐거나 존재하지 않는 질문 변수를 찾는다 */
export function findDanglingTemplateKeys(definition: FormDefinition): string[] {
	const validKeys = new Set<string>([
		...RESERVED_TEMPLATE_KEYS,
		...definition.fields.map((field) => field.id),
	]);
	const keys = collectTemplates(definition).flatMap(templateKeysOf);
	return [...new Set(keys.filter((key) => !validKeys.has(key)))];
}

/** 업그레이드된 정의의 섬김 영역(tf_team) 선택지 라벨 목록 */
export function extractTfTeamLabels(definition: FormDefinition): string[] {
	const field = definition.fields.find((item) => item.id === "tf_team");
	if (!field || !isChoiceField(field)) {
		return [];
	}
	return field.options.map((opt) => opt.label);
}

/** 마이그레이션 전후 Google Sheets Table 이름과 열 타입을 요약한다 */
export function summarizeSheetTables(
	sheets: FakeSheets,
	activeSheetName: string,
	backupSheetName: string | null,
	activeHeaders: readonly string[],
	beforeTables: readonly string[],
): SheetTablesSummary {
	const activeMeta = sheets.meta.get(activeSheetName);
	const backupMeta = backupSheetName
		? sheets.meta.get(backupSheetName)
		: undefined;
	return {
		before: [...beforeTables],
		afterActive: (activeMeta?.tables ?? []).map((table) => ({
			name: table.name,
			columns: table.columnProperties.map((col) => ({
				header: activeHeaders[col.columnIndex] ?? `#${col.columnIndex}`,
				type: col.columnType ?? "UNKNOWN",
			})),
		})),
		afterBackup: (backupMeta?.tables ?? []).map((table) => table.name),
	};
}
