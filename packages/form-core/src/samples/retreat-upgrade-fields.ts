import type { FieldDef } from "../definition/fields";
import { retreat2026Definition } from "./retreat-2026";

const AGE_VALUE_YEAR = /^y(?<yy>\d{2})$/u;
const AGE_LABEL_YEAR = /(?<yy>\d{2})또래/u;
const CENTURY_CUTOFF = 30;

const DEFAULT_DESCRIPTION_IDS = [
	"name",
	"phone",
	"gender",
	"age_group",
	"stay_type",
	"ride_origin",
	"pickup_place",
] as const;

const DEFAULT_DESCRIPTION_TEXTS: readonly string[] =
	DEFAULT_DESCRIPTION_IDS.map(
		(id) =>
			retreat2026Definition.fields.find((field) => field.id === id)
				?.description ?? "",
	);

const CANONICAL_TF_TEAM = retreat2026Definition.fields.find(
	(field) => field.id === "tf_team",
);
const TF_TEAM_LABEL = CANONICAL_TF_TEAM?.label ?? "섬김 영역";
const TF_TEAM_DESCRIPTION = CANONICAL_TF_TEAM?.description ?? "";
const TF_TEAM_HEADER = CANONICAL_TF_TEAM?.columnHeader ?? "섬김 지원";

const REPLACED_DESCRIPTIONS: readonly (readonly [string, string])[] = [
	["age_group", "조 편성과 방 배정에 참고할 또래를 선택해 주세요."],
	[
		"ride_origin",
		"어디서 출발하시는지 선택해 주세요.\n구체적인 역이나 경유지는 아래 메모에 적을 수 있어요.",
	],
	[
		"ride_origin",
		"어디서 출발하시는지 선택해 주세요.\n기타를 선택하면 직접 입력할 수 있어요.",
	],
	["pickup_place", "픽업 차량을 탑승하실 장소를 선택해 주세요."],
];

export type TfTeamUpgradeKind = "none" | "converted" | "renamed";

export interface NormalizedRetreatFields {
	ageGroupSorted: boolean;
	descriptionsUpdated: boolean;
	fields: readonly FieldDef[];
	tfTeamChange: TfTeamUpgradeKind;
}

function birthYearOf(option: { label: string; value: string }): number | null {
	const match =
		AGE_VALUE_YEAR.exec(option.value) ?? AGE_LABEL_YEAR.exec(option.label);
	const raw = match?.groups?.yy;
	if (raw === undefined) {
		return null;
	}
	const yy = Number(raw);
	return yy <= CENTURY_CUTOFF ? 2000 + yy : 1900 + yy;
}

function sortAgeGroupNewestFirst<T extends { label: string; value: string }>(
	options: readonly T[],
): T[] | null {
	const count = options.length;
	const years = new Int16Array(count);
	let prevYear = Number.POSITIVE_INFINITY;
	let alreadySorted = true;
	for (let i = 0; i < count; i += 1) {
		const option = options[i];
		const year = option ? (birthYearOf(option) ?? 0) : 0;
		years[i] = year;
		if (year > prevYear) {
			alreadySorted = false;
		}
		prevYear = year;
	}
	if (alreadySorted) {
		return null;
	}
	const order = new Uint16Array(count);
	for (let i = 0; i < count; i += 1) {
		order[i] = i;
	}
	order.sort((a, b) => (years[b] ?? 0) - (years[a] ?? 0));
	const sorted: T[] = [];
	for (let i = 0; i < count; i += 1) {
		const option = options[order[i] ?? 0];
		if (option) {
			sorted.push(option);
		}
	}
	return sorted;
}

function upgradeInviterField(field: FieldDef): FieldDef {
	if (field.id !== "inviter" || !field.description?.includes("또래·소속")) {
		return field;
	}
	return {
		...field,
		description: field.description.replaceAll("또래·소속", "또래"),
	};
}

function upgradeTfTeamField(field: FieldDef): {
	field: FieldDef;
	kind: TfTeamUpgradeKind;
} {
	if (field.id !== "tf_team") {
		return { kind: "none", field };
	}
	const columnHeader =
		!field.columnHeader || field.columnHeader === "TF팀"
			? TF_TEAM_HEADER
			: field.columnHeader;
	if (field.type === "single_choice") {
		const filteredOptions = field.options.filter(
			(option) => option.value !== "none" && option.label !== "없음",
		);
		return {
			kind: "converted",
			field: {
				id: field.id,
				type: "multi_choice",
				label: TF_TEAM_LABEL,
				description: TF_TEAM_DESCRIPTION,
				columnHeader,
				required: false,
				showIf: field.showIf,
				options: filteredOptions.length > 0 ? filteredOptions : field.options,
			},
		};
	}
	if (field.type === "multi_choice" && field.columnHeader === "TF팀") {
		return { kind: "renamed", field: { ...field, columnHeader } };
	}
	return { kind: "none", field };
}

function defaultDescriptionFor(fieldId: string): string | null {
	for (let i = 0; i < DEFAULT_DESCRIPTION_IDS.length; i += 1) {
		if (DEFAULT_DESCRIPTION_IDS[i] === fieldId) {
			return DEFAULT_DESCRIPTION_TEXTS[i] ?? null;
		}
	}
	return null;
}

function isReplacedDescription(fieldId: string, current: string): boolean {
	for (const [id, replaced] of REPLACED_DESCRIPTIONS) {
		if (id === fieldId && replaced === current) {
			return true;
		}
	}
	return false;
}

function withUpdatedDescription(field: FieldDef): FieldDef {
	const fallback = defaultDescriptionFor(field.id);
	if (!fallback) {
		return field;
	}
	const current = field.description?.trim() ?? "";
	if (current && !isReplacedDescription(field.id, current)) {
		return field;
	}
	return { ...field, description: fallback };
}

interface NormalizationFlags {
	ageGroupSorted: boolean;
	descriptionsUpdated: boolean;
	tfTeamChange: TfTeamUpgradeKind;
}

function normalizeSingleField(
	original: FieldDef,
	options: { hasSignature: boolean; removedDepartment: boolean },
	flags: NormalizationFlags,
): FieldDef {
	let current = options.removedDepartment
		? upgradeInviterField(original)
		: original;
	if (current.id === "age_group" && current.type === "single_choice") {
		const sorted = sortAgeGroupNewestFirst(current.options);
		if (sorted) {
			current = { ...current, options: sorted };
			flags.ageGroupSorted = true;
		}
	}
	const tf = upgradeTfTeamField(current);
	if (tf.kind !== "none") {
		current = tf.field;
		flags.tfTeamChange = tf.kind;
	}
	if (options.hasSignature) {
		const described = withUpdatedDescription(current);
		if (described !== current) {
			current = described;
			flags.descriptionsUpdated = true;
		}
	}
	return current;
}

/** 수련회 질문의 또래 정렬·섬김 영역·초대자·기본 안내 문구를 한 번의 순회로 정규화한다 */
export function normalizeRetreatFields(
	fields: readonly FieldDef[],
	options: { hasSignature: boolean; removedDepartment: boolean },
): NormalizedRetreatFields {
	let nextFields: FieldDef[] | null = null;
	const flags: NormalizationFlags = {
		ageGroupSorted: false,
		descriptionsUpdated: false,
		tfTeamChange: "none",
	};
	for (let i = 0; i < fields.length; i += 1) {
		const original = fields[i];
		if (!original) {
			continue;
		}
		const current = normalizeSingleField(original, options, flags);
		if (current !== original) {
			nextFields ??= [...fields];
			nextFields[i] = current;
		}
	}
	return { ...flags, fields: nextFields ?? fields };
}
