import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinitionInput } from "@jwc/form-core/definition/definition";

/** 성능 측정 전용 대표 폼 fixture (apps/web 코드에 직접 의존하지 않는다). */
export const PERFORMANCE_FORM = {
	id: "e2e-public-form",
	slug: "e2e-public-form",
	versionId: "e2e-public-form-v1",
	sheetName: "e2e-public-form",
} as const;

const PUBLISHED_BY = "performance";

const PERFORMANCE_DEFINITION: FormDefinitionInput = {
	schemaVersion: 1,
	title: "E2E 신청서",
	description: "E2E 폼의 신청 안내입니다.",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	fields: [
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			maxLength: 20,
		},
		{ id: "phone", type: "phone", label: "전화번호", required: true },
		{
			id: "visit_date",
			type: "date",
			label: "방문 날짜",
			required: true,
			min: "2030-01-01",
			max: "2030-01-31",
		},
		{
			id: "has_note",
			type: "boolean",
			label: "추가 요청 여부",
			required: false,
			trueLabel: "추가 요청 있음",
			falseLabel: "추가 요청 없음",
		},
		{
			id: "note",
			type: "short_text",
			label: "추가 요청 내용",
			required: true,
			maxLength: 200,
			showIf: { op: "equals", fieldId: "has_note", value: true },
		},
	],
	pages: [
		{
			id: "basic",
			title: "기본 정보",
			fieldIds: ["name", "phone", "visit_date", "has_note", "note"],
		},
	],
};

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function performanceFormSeedSql(now: number): string {
	const parsed = parseFormDefinition(PERFORMANCE_DEFINITION);
	if (!parsed.ok) {
		throw new Error(
			`성능 검사 폼 정의가 올바르지 않습니다: ${JSON.stringify(parsed.issues)}`,
		);
	}
	const definition = sqlText(JSON.stringify(parsed.definition));
	const id = sqlText(PERFORMANCE_FORM.id);
	const versionId = sqlText(PERFORMANCE_FORM.versionId);
	return [
		`DELETE FROM message_log WHERE submission_id IN (SELECT id FROM submission_keys WHERE form_id = ${id});`,
		`DELETE FROM submission_keys WHERE form_id = ${id};`,
		`DELETE FROM form_versions WHERE form_id = ${id};`,
		`DELETE FROM forms WHERE id = ${id};`,
		`INSERT INTO forms (id, slug, status, draft_definition, published_version_id, sheet_name, created_at, updated_at) VALUES (${id}, ${sqlText(PERFORMANCE_FORM.slug)}, 'open', ${definition}, ${versionId}, ${sqlText(PERFORMANCE_FORM.sheetName)}, ${now}, ${now});`,
		`INSERT INTO form_versions (id, form_id, version, definition, published_at, published_by) VALUES (${versionId}, ${id}, 1, ${definition}, ${now}, ${sqlText(PUBLISHED_BY)});`,
	].join("\n");
}
