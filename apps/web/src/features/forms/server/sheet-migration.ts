import { sameData } from "@jwc/common/object";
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
import type { PublishedForm } from "./definitions";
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

function differsFromPublished(
	rawDraft: unknown,
	published: FormDefinition,
): boolean {
	const parsedDraft = parseStoredFormDefinition(rawDraft);
	return !(parsedDraft.ok && sameData(parsedDraft.definition, published));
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

/** 미리보기와 실행이 같은 답을 내도록, 둘 다 이 묶음으로 계획을 세운다 */
async function migrationFor(
	{ form, versionId, definition, sheet }: PublishedForm,
	preserveExtraHeaders: readonly string[] | undefined,
) {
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
	return {
		migrator,
		options: { previousDefinition, preserveExtraHeaders, preset },
	};
}

export async function previewFormSheetMigration(
	formId: string,
	preserveExtraHeaders?: readonly string[],
): Promise<FormSheetMigrationPreview> {
	const editorRow = await formsRepo.findFormEditorById(formId);
	const published = parsePublishedRow(
		editorRow?.publishedVersion
			? { form: editorRow.form, version: editorRow.publishedVersion }
			: undefined,
	);
	const { migrator, options } = await migrationFor(
		published,
		preserveExtraHeaders,
	);
	const preview = await runAdminStoreOp(() =>
		migrator.previewMigration(options),
	);
	return {
		formStatus: published.form.status,
		hasUnpublishedDraft: differsFromPublished(
			editorRow?.form.draftDefinition,
			published.definition,
		),
		preview,
		sheetName: published.sheet.sheetName,
	};
}

export async function applyFormSheetMigration(
	formId: string,
	preserveExtraHeaders: readonly string[] | undefined,
	now: number,
): Promise<StoreMigrationResult> {
	const published = await publishedFormById(formId);
	const { migrator, options } = await migrationFor(
		published,
		preserveExtraHeaders,
	);
	const result = await runAdminStoreOp(() =>
		migrator.migrate({ ...options, now }),
	);
	log.info("form.sheet_migrated", {
		formId: published.form.id,
		migratedRows: result.migratedRowCount,
		convertedCells: result.convertedCellCount,
		validationIssues: result.validationIssueCount,
	});
	return result;
}
