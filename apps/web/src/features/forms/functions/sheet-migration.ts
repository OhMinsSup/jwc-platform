import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { toResult } from "../../../platform/server/server-fn";
import { ID } from "../../../platform/server/validation";
import { adminOnly } from "../../admin-access/server/admin-only";
import { audited } from "../../admin-access/server/audit";
import {
	applyFormSheetMigration,
	previewFormSheetMigration,
} from "../server/sheet-migration";

/**
 * 응답 시트 마이그레이션(관리자) 서버 함수 경계.
 * 미리보기는 읽기 전용, 실행은 audited로 감사 기록을 함께 남긴다.
 */

const MAX_EXTRA_HEADERS = 100;
const EXTRA_HEADERS = z
	.array(z.string().trim().min(1).max(100))
	.max(MAX_EXTRA_HEADERS)
	.optional();

export const previewSheetMigrationFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			formId: ID,
			preserveExtraHeaders: EXTRA_HEADERS,
		}),
	)
	.handler(({ data }) =>
		toResult("admin.previewSheetMigration", () =>
			previewFormSheetMigration(data.formId, data.preserveExtraHeaders),
		),
	);

export const applySheetMigrationFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			formId: ID,
			preserveExtraHeaders: EXTRA_HEADERS,
		}),
	)
	.handler(({ data, context }) =>
		toResult("admin.applySheetMigration", () =>
			audited(
				context.admin,
				(result) => ({
					action: "form.sheet_migrated",
					targetType: "form",
					targetId: data.formId,
					detail: {
						migratedRows: result.migratedRowCount,
						convertedCells: result.convertedCellCount,
						validationIssues: result.validationIssueCount,
						hasBackup: result.backupSheetName !== null,
					},
				}),
				() =>
					applyFormSheetMigration(
						data.formId,
						data.preserveExtraHeaders,
						Date.now(),
					),
			),
		),
	);
