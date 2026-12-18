import { parseFormDefinition } from "../definition/definition";
import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import {
	hasRetreatSignature,
	RETREAT_RIDE_FIELD_IDS,
	RETREAT_RIDE_FIELDS,
} from "./retreat-ride";

/**
 * 2027 수련회 질문 구조(retreat2026Definition) 기준 초안 변환기 (순수 함수).
 * 제목·설명·마감일·입금 계좌·회비·문자 알림·채팅 설정·커스텀 질문은 보존한다.
 */

export interface RetreatDraftUpgradePlan {
	applicable: boolean;
	definition: FormDefinition;
	issues: { message: string; path: string }[];
	summary: string[];
}

const REPLACED_RIDE_IDS = new Set([
	"arrival_at",
	"arrival_note",
	"can_ride",
	...RETREAT_RIDE_FIELD_IDS,
]);

const AGE_VALUE_YEAR = /^y(?<yy>\d{2})$/u;
const AGE_LABEL_YEAR = /(?<yy>\d{2})또래/u;
const CENTURY_CUTOFF = 30;
const NEW_TF_HEADER = "섬김 지원";

const DEFAULT_DESCRIPTIONS: Readonly<Record<string, string>> = {
	name: "접수 확인과 명찰 제작에 사용될 실명을 입력해 주세요.",
	phone:
		"신청 완료 안내와 수정 링크를 문자로 보내드려요.\n본인 휴대전화 번호를 입력해 주세요.",
	gender: "숙소 배정에 참고할 성별을 선택해 주세요.",
	age_group: "조 편성과 방 배정에 참고할 또래를 선택해 주세요.",
	stay_type:
		"참석 일정에 따라 수련회 회비가 달라져요.\n해당하는 숙박 형태를 선택해 주세요.",
};

function canonicalRideFields(): FieldDef[] {
	return RETREAT_RIDE_FIELDS.map((field) => structuredClone(field));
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
): { changed: boolean; options: T[] } {
	const dated: { option: T; year: number }[] = [];
	const other: T[] = [];
	for (const option of options) {
		const year = birthYearOf(option);
		if (year === null) {
			other.push(option);
		} else {
			dated.push({ option, year });
		}
	}
	dated.sort((a, b) => b.year - a.year);
	const sorted = [...dated.map((entry) => entry.option), ...other];
	const changed = sorted.some(
		(option, index) => option.value !== options[index]?.value,
	);
	return { changed, options: sorted };
}

function nextTfColumnHeader(current: string | undefined): string {
	return !current || current === "TF팀" ? NEW_TF_HEADER : current;
}

function upgradeTfTeamField(field: FieldDef): {
	field: FieldDef;
	kind: "none" | "converted" | "renamed";
} {
	if (field.id !== "tf_team") {
		return { kind: "none", field };
	}
	const columnHeader = nextTfColumnHeader(field.columnHeader);
	if (field.type === "single_choice") {
		const filteredOptions = field.options.filter(
			(option) => option.value !== "none" && option.label !== "없음",
		);
		return {
			kind: "converted",
			field: {
				id: field.id,
				type: "multi_choice",
				label: "섬김 영역",
				description:
					"수련회를 함께 만들어 갈 섬김 영역을 골라 주세요.\n여러 팀을 중복 선택할 수 있고, 선택하지 않아도 괜찮아요.",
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

function insertRideIds(
	pages: FormDefinition["pages"],
	stayPageIndex: number,
): FormDefinition["pages"] {
	return pages
		.map((page, index) => {
			const cleaned = page.fieldIds.filter((id) => !REPLACED_RIDE_IDS.has(id));
			if (index !== stayPageIndex) {
				return { ...page, fieldIds: cleaned };
			}
			const stayAt = cleaned.indexOf("stay_type");
			const insertAt = stayAt === -1 ? cleaned.length : stayAt + 1;
			return {
				...page,
				title: page.title === "참석 정보" ? "참석 및 이동 정보" : page.title,
				fieldIds: [
					...cleaned.slice(0, insertAt),
					...RETREAT_RIDE_FIELD_IDS,
					...cleaned.slice(insertAt),
				],
			};
		})
		.filter((page) => page.fieldIds.length > 0);
}

function findRideTargetPage(pages: FormDefinition["pages"]): number {
	const stayIndex = pages.findIndex((p) => p.fieldIds.includes("stay_type"));
	if (stayIndex !== -1) {
		return stayIndex;
	}
	const legacyIndex = pages.findIndex((p) =>
		p.fieldIds.some((id) => REPLACED_RIDE_IDS.has(id)),
	);
	return legacyIndex === -1 ? 0 : legacyIndex;
}

function applyDepartmentRemoval(
	definition: FormDefinition,
	summary: string[],
): FormDefinition {
	if (!definition.fields.some((field) => field.id === "department")) {
		return definition;
	}
	summary.push("'소속' 항목 삭제 (또래만 유지)");
	return {
		...definition,
		fields: definition.fields
			.filter((field) => field.id !== "department")
			.map(upgradeInviterField),
		pages: definition.pages
			.map((page) => ({
				...page,
				fieldIds: page.fieldIds.filter((id) => id !== "department"),
			}))
			.filter((page) => page.fieldIds.length > 0),
	};
}

function applyAgeGroupOrderUpgrade(
	definition: FormDefinition,
	summary: string[],
): FormDefinition {
	let changed = false;
	const fields = definition.fields.map((field) => {
		if (field.id !== "age_group" || field.type !== "single_choice") {
			return field;
		}
		const sorted = sortAgeGroupNewestFirst(field.options);
		if (!sorted.changed) {
			return field;
		}
		changed = true;
		return { ...field, options: sorted.options };
	});
	if (!changed) {
		return definition;
	}
	summary.push("'또래' 선택지를 최신 또래순으로 정렬");
	return { ...definition, fields };
}

function needsRideUpgrade(fields: readonly FieldDef[]): boolean {
	const hasLegacy = fields.some(
		(f) =>
			f.id === "arrival_at" || f.id === "arrival_note" || f.id === "can_ride",
	);
	if (hasLegacy) {
		return true;
	}
	const hasRideMode = fields.some((f) => f.id === "ride_mode");
	const hasStructured =
		fields.some((f) => f.id === "pickup_date") &&
		fields.some((f) => f.id === "ride_date");
	return hasRideMode && !hasStructured;
}

function applyRideUpgrade(
	definition: FormDefinition,
	summary: string[],
): FormDefinition {
	if (!needsRideUpgrade(definition.fields)) {
		return definition;
	}
	summary.push(
		"차량 지원·픽업 분기를 날짜·시간·장소·인원·복귀 여부 선택 구조로 개편",
	);
	const targetPage = findRideTargetPage(definition.pages);
	const keptFields = definition.fields.filter(
		(field) => !REPLACED_RIDE_IDS.has(field.id),
	);
	return {
		...definition,
		fields: [...keptFields, ...canonicalRideFields()],
		pages: insertRideIds(definition.pages, targetPage),
	};
}

function applyTfTeamUpgrade(
	definition: FormDefinition,
	summary: string[],
): FormDefinition {
	let kind: "none" | "converted" | "renamed" = "none";
	const fields = definition.fields.map((field) => {
		const { kind: nextKind, field: nextField } = upgradeTfTeamField(field);
		if (nextKind !== "none") {
			kind = nextKind;
		}
		return nextField;
	});
	if (kind === "none") {
		return definition;
	}
	summary.push(
		kind === "converted"
			? "'섬김 지원'을 체크박스형 '섬김 영역'(중복 선택, '없음' 제거, 시트 열 '섬김 지원')으로 전환"
			: "'TF팀' 시트 열 이름을 '섬김 지원'으로 변경",
	);
	return { ...definition, fields };
}

function applyMissingDescriptions(
	definition: FormDefinition,
	summary: string[],
): FormDefinition {
	if (!hasRetreatSignature(definition.fields)) {
		return definition;
	}
	let changed = false;
	const fields = definition.fields.map((field) => {
		const fallback = DEFAULT_DESCRIPTIONS[field.id];
		if (!fallback || field.description?.trim()) {
			return field;
		}
		changed = true;
		return { ...field, description: fallback };
	});
	if (!changed) {
		return definition;
	}
	summary.push("기본 질문 안내 메시지 보강");
	return { ...definition, fields };
}

export function planRetreatDraftUpgrade(
	current: FormDefinition,
): RetreatDraftUpgradePlan {
	const summary: string[] = [];
	const step1 = applyDepartmentRemoval(current, summary);
	const step2 = applyAgeGroupOrderUpgrade(step1, summary);
	const step3 = applyRideUpgrade(step2, summary);
	const step4 = applyTfTeamUpgrade(step3, summary);
	const next = applyMissingDescriptions(step4, summary);
	if (summary.length === 0) {
		return { applicable: false, definition: current, issues: [], summary };
	}
	const parsed = parseFormDefinition(next);
	return parsed.ok
		? { applicable: true, definition: parsed.definition, issues: [], summary }
		: {
				applicable: true,
				definition: current,
				issues: parsed.issues,
				summary,
			};
}
