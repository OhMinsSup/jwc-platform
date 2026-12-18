import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import { columnHeaderOf, isDisplayOnly } from "../definition/fields";
import { systemColumnOf } from "../definition/system-columns";
import type { SheetColumn } from "./columns";
import { sourceHeadersOf } from "./migration-rules";
import type { SheetColumnMapping } from "./migration-rules";

/**
 * 시트 마이그레이션 열 매핑 제안 (범용 순수 함수).
 * 도메인별 호환 열 변환 규칙은 SheetMigrationPreset 데이터 표로 주입한다.
 */

export interface ExtraColumnInfo {
	consumedBy?: string;
	header: string;
	origin: "removed_field" | "custom";
	preserveByDefault: boolean;
}

export interface DeriveChoiceRulePreset {
	fallbackHeaders: readonly string[];
	fallbackOptionLabels: readonly string[];
	fallbackOptionValues: readonly string[];
	offerHeader: string;
	offerOptionLabels: readonly string[];
	offerOptionValues: readonly string[];
	offerValues: readonly string[];
	targetFieldIds: readonly string[];
	targetHeaders: readonly string[];
}

export interface ConditionalCopyRulePreset {
	description: string;
	sourceHeader: string;
	targetFieldIds: readonly string[];
	targetHeaders: readonly string[];
	when: { header: string; match: "only" | "skip"; values: readonly string[] };
}

export interface SheetMigrationPreset {
	conditionalCopyRules: readonly ConditionalCopyRulePreset[];
	deriveChoiceRules: readonly DeriveChoiceRulePreset[];
	legacyFieldHeaders: Readonly<Record<string, readonly string[]>>;
	retiredHeaders: readonly string[];
}

export const EMPTY_MIGRATION_PRESET: SheetMigrationPreset = {
	conditionalCopyRules: [],
	deriveChoiceRules: [],
	legacyFieldHeaders: {},
	retiredHeaders: [],
};

export function fieldMap(
	definition: FormDefinition | undefined,
): Map<string, FieldDef> {
	const map = new Map<string, FieldDef>();
	for (const field of definition?.fields ?? []) {
		if (!isDisplayOnly(field)) {
			map.set(field.id, field);
		}
	}
	return map;
}

function multiChoiceValueMap(
	field: FieldDef,
): Record<string, string> | undefined {
	if (field.type !== "multi_choice") {
		return undefined;
	}
	const hasNone = field.options.some((option) => option.label === "없음");
	return hasNone ? undefined : { 없음: "" };
}

function presentHeader(
	sourceSet: ReadonlySet<string>,
	header: string,
): string | undefined {
	return sourceSet.has(header) ? header : undefined;
}

function matchesTarget(
	field: FieldDef,
	targetFieldIds: readonly string[],
	targetHeaders: readonly string[],
): boolean {
	return (
		targetFieldIds.includes(field.id) ||
		targetHeaders.includes(columnHeaderOf(field))
	);
}

function matchDeriveRule(
	field: Extract<FieldDef, { type: "single_choice" }>,
	rule: DeriveChoiceRulePreset,
	sourceSet: ReadonlySet<string>,
): SheetColumnMapping | null {
	if (!matchesTarget(field, rule.targetFieldIds, rule.targetHeaders)) {
		return null;
	}
	const offer = field.options.find(
		(opt) =>
			rule.offerOptionValues.includes(opt.value) ||
			rule.offerOptionLabels.includes(opt.label),
	);
	const pickup = field.options.find(
		(opt) =>
			rule.fallbackOptionValues.includes(opt.value) ||
			rule.fallbackOptionLabels.includes(opt.label),
	);
	const offerHeader = presentHeader(sourceSet, rule.offerHeader);
	const fallbackHeaders = rule.fallbackHeaders.filter((h) => sourceSet.has(h));
	if (!(offer && pickup) || (!offerHeader && fallbackHeaders.length === 0)) {
		return null;
	}
	const sources = [...(offerHeader ? [offerHeader] : []), ...fallbackHeaders];
	return {
		kind: "derive_choice",
		offerHeader,
		offerValues: rule.offerValues,
		offerLabel: offer.label,
		fallbackHeaders,
		fallbackLabel: pickup.label,
		description: `${sources.join(" · ")}에서 자동 변환`,
	};
}

function findDeriveMapping(
	field: FieldDef,
	sourceSet: ReadonlySet<string>,
	rules: readonly DeriveChoiceRulePreset[],
): SheetColumnMapping | null {
	if (field.type !== "single_choice") {
		return null;
	}
	for (const rule of rules) {
		const matched = matchDeriveRule(field, rule, sourceSet);
		if (matched) {
			return matched;
		}
	}
	return null;
}

function findConditionalCopyMapping(
	field: FieldDef,
	sourceSet: ReadonlySet<string>,
	rules: readonly ConditionalCopyRulePreset[],
): SheetColumnMapping | null {
	for (const rule of rules) {
		const guardAvailable =
			rule.when.match === "skip" || sourceSet.has(rule.when.header);
		if (
			matchesTarget(field, rule.targetFieldIds, rule.targetHeaders) &&
			sourceSet.has(rule.sourceHeader) &&
			guardAvailable
		) {
			return {
				kind: "conditional_copy",
				sourceHeader: rule.sourceHeader,
				when: rule.when,
				description: rule.description,
			};
		}
	}
	return null;
}

function systemColumnMapping(
	column: Extract<SheetColumn, { kind: "system" }>,
	sourceSet: ReadonlySet<string>,
): SheetColumnMapping {
	const sys = systemColumnOf(column.key);
	const matched = [sys.header, ...sys.legacyHeaders].find((header) =>
		sourceSet.has(header),
	);
	return matched
		? { kind: "same", sourceHeader: matched }
		: { kind: "empty", description: "새 운영 열" };
}

function renamedColumnMapping(
	column: Extract<SheetColumn, { kind: "field" }>,
	sourceSet: ReadonlySet<string>,
	previousFields: ReadonlyMap<string, FieldDef>,
	preset: SheetMigrationPreset,
	valueMap: Record<string, string> | undefined,
): SheetColumnMapping | null {
	if (column.part !== "whole") {
		return null;
	}
	const previous = previousFields.get(column.field.id);
	const candidates = [
		...(previous ? [columnHeaderOf(previous)] : []),
		...(preset.legacyFieldHeaders[column.field.id] ?? []),
	];
	const prevHeader = candidates.find(
		(header) => header !== column.header && sourceSet.has(header),
	);
	if (!prevHeader) {
		return null;
	}
	return {
		kind: "rename",
		sourceHeader: prevHeader,
		valueMap,
		description: `'${prevHeader}' 열에서 옮김`,
	};
}

function mappingForColumn(
	column: SheetColumn,
	sourceSet: ReadonlySet<string>,
	previousFields: ReadonlyMap<string, FieldDef>,
	preset: SheetMigrationPreset,
): SheetColumnMapping {
	if (column.kind === "system") {
		return systemColumnMapping(column, sourceSet);
	}
	const valueMap = multiChoiceValueMap(column.field);
	if (sourceSet.has(column.header)) {
		return {
			kind: "same",
			sourceHeader: column.header,
			valueMap,
			description: valueMap ? "'없음'은 빈칸으로 정리" : undefined,
		};
	}
	return (
		renamedColumnMapping(column, sourceSet, previousFields, preset, valueMap) ??
		findConditionalCopyMapping(
			column.field,
			sourceSet,
			preset.conditionalCopyRules,
		) ??
		findDeriveMapping(column.field, sourceSet, preset.deriveChoiceRules) ?? {
			kind: "empty",
			description: "새 질문 열 (빈칸으로 추가)",
		}
	);
}

export function resolveMappings(
	created: readonly SheetColumn[],
	sourceSet: ReadonlySet<string>,
	previousFields: ReadonlyMap<string, FieldDef>,
	preset: SheetMigrationPreset = EMPTY_MIGRATION_PRESET,
) {
	const mappings = new Map<string, SheetColumnMapping>();
	const consumedBy = new Map<string, string>();
	for (const column of created) {
		const mapping = mappingForColumn(column, sourceSet, previousFields, preset);
		mappings.set(column.header, mapping);
		for (const source of sourceHeadersOf(mapping)) {
			if (source !== column.header) {
				consumedBy.set(source, column.header);
			}
		}
	}
	return { mappings, consumedBy };
}

export function buildExtraColumns(
	sourceHeaders: readonly string[],
	targetHeaderSet: ReadonlySet<string>,
	consumedBy: ReadonlyMap<string, string>,
	previousHeaders: ReadonlySet<string>,
	retiredHeaders: readonly string[] = [],
): ExtraColumnInfo[] {
	const seen = new Set<string>();
	const extras: ExtraColumnInfo[] = [];
	for (const raw of sourceHeaders) {
		const header = raw.trim();
		if (!header || targetHeaderSet.has(header) || seen.has(header)) {
			continue;
		}
		seen.add(header);
		const target = consumedBy.get(header);
		const isRetired =
			target !== undefined ||
			previousHeaders.has(header) ||
			retiredHeaders.includes(header);
		extras.push({
			header,
			origin: isRetired ? "removed_field" : "custom",
			consumedBy: target,
			preserveByDefault: !isRetired,
		});
	}
	return extras;
}
