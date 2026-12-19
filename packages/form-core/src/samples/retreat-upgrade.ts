import { parseFormDefinition } from "../definition/definition";
import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import {
	hasRetreatSignature,
	LEGACY_UNSTRUCTURED_RIDE_IDS,
	REPLACED_RETREAT_RIDE_IDS,
	RETREAT_RIDE_FIELD_IDS,
	RETREAT_RIDE_FIELDS,
	RIDE_ORIGIN_DETAIL_VALUES,
	RIDE_ORIGIN_OTHER_FIELD,
} from "./retreat-ride";
import { normalizeRetreatFields } from "./retreat-upgrade-fields";
import type { NormalizedRetreatFields } from "./retreat-upgrade-fields";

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

interface RetreatFieldScan {
	hasDepartment: boolean;
	hasLegacyRide: boolean;
	hasPickupDate: boolean;
	hasRideDate: boolean;
	hasRideDetails: boolean;
	hasRideMode: boolean;
	hasSignature: boolean;
	rideOrigin: FieldDef | undefined;
	rideOriginOther: FieldDef | undefined;
}

interface StructuralPlan {
	any: boolean;
	hasDepartment: boolean;
	needsFullRide: boolean;
	removeRideDetails: boolean;
	upsertOriginOther: boolean;
}

function isLegacyUnstructuredRide(id: string): boolean {
	return (LEGACY_UNSTRUCTURED_RIDE_IDS as readonly string[]).includes(id);
}

function inspectRetreatFields(fields: readonly FieldDef[]): RetreatFieldScan {
	const scan: RetreatFieldScan = {
		hasDepartment: false,
		hasLegacyRide: false,
		hasPickupDate: false,
		hasRideDate: false,
		hasRideDetails: false,
		hasRideMode: false,
		hasSignature: hasRetreatSignature(fields),
		rideOrigin: undefined,
		rideOriginOther: undefined,
	};
	for (const field of fields) {
		const { id } = field;
		if (id === "department") {
			scan.hasDepartment = true;
		} else if (isLegacyUnstructuredRide(id)) {
			scan.hasLegacyRide = true;
		} else if (id === "ride_mode") {
			scan.hasRideMode = true;
		} else if (id === "pickup_date") {
			scan.hasPickupDate = true;
		} else if (id === "ride_date") {
			scan.hasRideDate = true;
		} else if (id === "ride_details") {
			scan.hasRideDetails = true;
		} else if (id === "ride_origin") {
			scan.rideOrigin = field;
		} else if (id === RIDE_ORIGIN_OTHER_FIELD.id) {
			scan.rideOriginOther = field;
		}
	}
	return scan;
}

function hasRideOriginDetailCondition(field: FieldDef): boolean {
	if (field.showIf?.op !== "all") {
		return false;
	}
	const hasOfferGuard = field.showIf.conditions.some(
		(cond) =>
			cond.op === "equals" &&
			cond.fieldId === "ride_mode" &&
			cond.value === "offer",
	);
	const hasOriginMatch = field.showIf.conditions.some(
		(cond) =>
			cond.op === "in" &&
			cond.fieldId === "ride_origin" &&
			RIDE_ORIGIN_DETAIL_VALUES.every((value) => cond.values.includes(value)),
	);
	return hasOfferGuard && hasOriginMatch;
}

function needsRideOriginOther(
	origin: FieldDef | undefined,
	existing: FieldDef | undefined,
): boolean {
	if (
		origin?.type !== "single_choice" ||
		!origin.options.some((opt) =>
			(RIDE_ORIGIN_DETAIL_VALUES as readonly string[]).includes(opt.value),
		)
	) {
		return false;
	}
	return !existing || !hasRideOriginDetailCondition(existing);
}

function planStructuralChanges(scan: RetreatFieldScan): StructuralPlan {
	const needsFullRide =
		scan.hasLegacyRide ||
		(scan.hasRideMode && !(scan.hasPickupDate && scan.hasRideDate));
	const removeRideDetails = !needsFullRide && scan.hasRideDetails;
	const upsertOriginOther =
		!needsFullRide &&
		needsRideOriginOther(scan.rideOrigin, scan.rideOriginOther);
	return {
		any:
			scan.hasDepartment ||
			needsFullRide ||
			removeRideDetails ||
			upsertOriginOther,
		hasDepartment: scan.hasDepartment,
		needsFullRide,
		removeRideDetails,
		upsertOriginOther,
	};
}

function shouldDropField(id: string, plan: StructuralPlan): boolean {
	if (plan.hasDepartment && id === "department") {
		return true;
	}
	if (plan.needsFullRide && REPLACED_RETREAT_RIDE_IDS.includes(id)) {
		return true;
	}
	if (plan.removeRideDetails && id === "ride_details") {
		return true;
	}
	return plan.upsertOriginOther && id === RIDE_ORIGIN_OTHER_FIELD.id;
}

function rebuildFields(
	fields: readonly FieldDef[],
	plan: StructuralPlan,
): FieldDef[] {
	const next: FieldDef[] = [];
	for (const field of fields) {
		if (shouldDropField(field.id, plan)) {
			continue;
		}
		next.push(field);
		if (plan.upsertOriginOther && field.id === "ride_origin") {
			next.push(structuredClone(RIDE_ORIGIN_OTHER_FIELD));
		}
	}
	if (plan.needsFullRide) {
		for (const rideField of RETREAT_RIDE_FIELDS) {
			next.push(structuredClone(rideField));
		}
	}
	return next;
}

function findRideTargetPage(pages: FormDefinition["pages"]): number {
	const stayIndex = pages.findIndex((p) => p.fieldIds.includes("stay_type"));
	if (stayIndex !== -1) {
		return stayIndex;
	}
	const legacyIndex = pages.findIndex((p) =>
		p.fieldIds.some((id) => REPLACED_RETREAT_RIDE_IDS.includes(id)),
	);
	return legacyIndex === -1 ? 0 : legacyIndex;
}

function rebuildPageFieldIds(
	fieldIds: readonly string[],
	plan: StructuralPlan,
	insertFullRide: boolean,
): string[] {
	const cleaned: string[] = [];
	for (const id of fieldIds) {
		if (shouldDropField(id, plan)) {
			continue;
		}
		cleaned.push(id);
		if (plan.upsertOriginOther && id === "ride_origin") {
			cleaned.push(RIDE_ORIGIN_OTHER_FIELD.id);
		}
	}
	if (!insertFullRide) {
		return cleaned;
	}
	const stayAt = cleaned.indexOf("stay_type");
	const insertAt = stayAt === -1 ? cleaned.length : stayAt + 1;
	return [
		...cleaned.slice(0, insertAt),
		...RETREAT_RIDE_FIELD_IDS,
		...cleaned.slice(insertAt),
	];
}

function rebuildPages(
	pages: FormDefinition["pages"],
	plan: StructuralPlan,
): FormDefinition["pages"] {
	const rideTargetPage = plan.needsFullRide ? findRideTargetPage(pages) : -1;
	const nextPages: FormDefinition["pages"] = [];
	for (let i = 0; i < pages.length; i += 1) {
		const page = pages[i];
		if (!page) {
			continue;
		}
		const insertFullRide = i === rideTargetPage;
		const fieldIds = rebuildPageFieldIds(page.fieldIds, plan, insertFullRide);
		if (fieldIds.length === 0) {
			continue;
		}
		const title =
			insertFullRide && page.title === "참석 정보"
				? "참석 및 이동 정보"
				: page.title;
		nextPages.push({ ...page, title, fieldIds });
	}
	return nextPages;
}

function buildUpgradeSummary(
	structural: StructuralPlan,
	normalized: NormalizedRetreatFields,
): string[] {
	const summary: string[] = [];
	if (structural.hasDepartment) {
		summary.push("'소속' 항목 삭제 (또래만 유지)");
	}
	if (normalized.ageGroupSorted) {
		summary.push("'또래' 선택지를 최신 또래순으로 정렬");
	}
	if (structural.needsFullRide) {
		summary.push(
			"차량 지원·픽업 분기를 날짜·시간·장소·인원·복귀 여부 선택 구조로 개편",
		);
	}
	if (structural.removeRideDetails) {
		summary.push("'차량 지원 추가 안내' 항목 제거");
	}
	if (structural.upsertOriginOther) {
		summary.push(
			"차량 지원 출발 장소에서 수인분당선·기타 선택 시 상세 출발 장소 입력 질문 추가",
		);
	}
	if (normalized.tfTeamChange === "converted") {
		summary.push(
			"'섬김 지원'을 체크박스형 '섬김 영역'(중복 선택, '없음' 제거, 시트 열 '섬김 지원')으로 전환",
		);
	} else if (normalized.tfTeamChange === "renamed") {
		summary.push("'TF팀' 시트 열 이름을 '섬김 지원'으로 변경");
	}
	if (normalized.descriptionsUpdated) {
		summary.push("기본 질문 안내 메시지 정리");
	}
	return summary;
}

export function planRetreatDraftUpgrade(
	current: FormDefinition,
): RetreatDraftUpgradePlan {
	const scan = inspectRetreatFields(current.fields);
	const structural = planStructuralChanges(scan);
	const baseFields = structural.any
		? rebuildFields(current.fields, structural)
		: current.fields;
	const normalized = normalizeRetreatFields(baseFields, {
		hasSignature: scan.hasSignature,
		removedDepartment: structural.hasDepartment,
	});
	const summary = buildUpgradeSummary(structural, normalized);
	if (summary.length === 0) {
		return { applicable: false, definition: current, issues: [], summary };
	}
	const pages = structural.any
		? rebuildPages(current.pages, structural)
		: current.pages;
	const parsed = parseFormDefinition({
		...current,
		fields: [...normalized.fields],
		pages,
	});
	return parsed.ok
		? { applicable: true, definition: parsed.definition, issues: [], summary }
		: {
				applicable: true,
				definition: current,
				issues: parsed.issues,
				summary,
			};
}
