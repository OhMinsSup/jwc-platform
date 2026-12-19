import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { migrationPresetForFields } from "@jwc/form-core/samples/retreat-ride";
import type { SheetMigrationPreview } from "@jwc/form-core/sheet/migration";
import {
	bindSheetMigrator,
	isSheetMigratableStore,
} from "@jwc/submission-store/migration";
import type {
	BoundSheetMigrator,
	StoreMigrationResult,
} from "@jwc/submission-store/migration";

import { formsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import { submissionStore } from "../../../platform/server/runtime";
import { parsePublishedRow, publishedFormById } from "./definitions";
import { runAdminStoreOp } from "./response-sheet";

/**
 * 관리자 시트 마이그레이션 서비스.
 * 발행된 최신 정의 기준으로 현재 응답 시트의 변경 미리보기와 백업·교체 마이그레이션을 실행한다.
 */

export interface FormSheetMigrationPreview {
	formStatus: FormStatus;
	hasUnpublishedDraft: boolean;
	preview: SheetMigrationPreview;
	sheetName: string;
}

async function loadPreviousDefinition(
	formId: string,
	currentVersionId: string,
): Promise<FormDefinition | undefined> {
	const previous = await formsRepo.findPreviousVersion(
		formId,
		currentVersionId,
	);
	if (!previous) {
		return undefined;
	}
	const parsed = parseStoredFormDefinition(previous.definition);
	return parsed.ok ? parsed.definition : undefined;
}

function definedKeyCount(target: object): number {
	let count = 0;
	for (const key of Object.keys(target)) {
		if (Reflect.get(target, key) !== undefined) {
			count += 1;
		}
	}
	return count;
}

function equalArrays(
	left: readonly unknown[],
	right: readonly unknown[],
): boolean {
	return (
		left.length === right.length &&
		left.every((item, index) => deepEqual(item, right[index]))
	);
}

function equalObjects(left: object, right: object): boolean {
	if (definedKeyCount(left) !== definedKeyCount(right)) {
		return false;
	}
	for (const key of Object.keys(left)) {
		const leftValue: unknown = Reflect.get(left, key);
		if (leftValue === undefined) {
			continue;
		}
		if (
			!Object.hasOwn(right, key) ||
			!deepEqual(leftValue, Reflect.get(right, key))
		) {
			return false;
		}
	}
	return true;
}

function deepEqual(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) {
		return true;
	}
	if (
		typeof left !== "object" ||
		typeof right !== "object" ||
		left === null ||
		right === null
	) {
		return false;
	}
	if (Array.isArray(left) || Array.isArray(right)) {
		return (
			Array.isArray(left) && Array.isArray(right) && equalArrays(left, right)
		);
	}
	return equalObjects(left, right);
}

function differsFromPublished(
	rawDraft: unknown,
	published: FormDefinition,
): boolean {
	const parsedDraft = parseStoredFormDefinition(rawDraft);
	return !parsedDraft.ok || !deepEqual(parsedDraft.definition, published);
}

function openSheetMigrator(
	spreadsheetId: string,
	sheetName: string,
	definition: FormDefinition,
): BoundSheetMigrator {
	const store = submissionStore(spreadsheetId);
	if (!isSheetMigratableStore(store)) {
		throw domainError(
			"invalid_input",
			"현재 응답 저장소는 시트 마이그레이션을 지원하지 않습니다",
		);
	}
	return bindSheetMigrator(store, { collection: sheetName, definition });
}

export async function previewFormSheetMigration(
	formId: string,
	preserveExtraHeaders?: readonly string[],
): Promise<FormSheetMigrationPreview> {
	const editorRow = await formsRepo.findFormEditorById(formId);
	const { form, versionId, definition, sheet } = parsePublishedRow(
		editorRow?.publishedVersion
			? { form: editorRow.form, version: editorRow.publishedVersion }
			: undefined,
	);
	const migrator = openSheetMigrator(
		sheet.spreadsheetId,
		sheet.sheetName,
		definition,
	);
	const previousDefinition = await loadPreviousDefinition(form.id, versionId);
	const preset =
		migrationPresetForFields(definition.fields) ??
		(previousDefinition
			? migrationPresetForFields(previousDefinition.fields)
			: undefined);
	const preview = await runAdminStoreOp(() =>
		migrator.previewMigration({
			previousDefinition,
			preserveExtraHeaders,
			preset,
		}),
	);
	return {
		formStatus: form.status,
		hasUnpublishedDraft: differsFromPublished(
			editorRow?.form.draftDefinition,
			definition,
		),
		preview,
		sheetName: sheet.sheetName,
	};
}

export async function applyFormSheetMigration(
	formId: string,
	preserveExtraHeaders: readonly string[] | undefined,
	now: number,
): Promise<StoreMigrationResult> {
	const { form, versionId, definition, sheet } =
		await publishedFormById(formId);
	const migrator = openSheetMigrator(
		sheet.spreadsheetId,
		sheet.sheetName,
		definition,
	);
	const previousDefinition = await loadPreviousDefinition(form.id, versionId);
	const preset =
		migrationPresetForFields(definition.fields) ??
		(previousDefinition
			? migrationPresetForFields(previousDefinition.fields)
			: undefined);
	const result = await runAdminStoreOp(() =>
		migrator.migrate({
			now,
			previousDefinition,
			preserveExtraHeaders,
			preset,
		}),
	);
	log.info("form.sheet_migrated", {
		formId: form.id,
		migratedRows: result.migratedRowCount,
		convertedCells: result.convertedCellCount,
		validationIssues: result.validationIssueCount,
	});
	return result;
}
