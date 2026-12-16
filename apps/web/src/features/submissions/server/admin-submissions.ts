import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import { paymentDueFor } from "@jwc/form-core/payment";
import type { PaymentDue } from "@jwc/form-core/payment";
import { createZoneClock } from "@jwc/form-core/time";
import { spreadsheetEditUrl } from "@jwc/google/spreadsheet-ref";
import type { StoredSubmission } from "@jwc/submission-store";

import { publishedFormById } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { buildSubmissionTable } from "../domain/submission-table";
import type { SubmissionTableRow } from "../domain/submission-table";
import { listStoredKeys } from "./submission-keys-repository";

const PREVIEW_COLUMN_LIMIT = 6;

interface PreviewColumn {
	id: string;
	label: string;
}

function previewFields(definition: FormDefinition): FieldDef[] {
	return definition.fields
		.filter((field) => !isDisplayOnly(field))
		.slice(0, PREVIEW_COLUMN_LIMIT);
}

/** 레코드 1건 → 표 1행 (순수 변환). 미리보기 값은 열 순서의 배열 */
function toTableRow(
	record: StoredSubmission,
	columns: readonly FieldDef[],
	meta: PaymentDue & { submittedAt: string },
): SubmissionTableRow {
	return {
		id: record.id,
		paid: record.paid,
		issueHeaders: Object.keys(record.issues),
		cells: columns.map((field) => {
			const value = record.answers[field.id];
			return value === undefined ? "" : formatFieldValue(field, value);
		}),
		...meta,
	};
}

/**
 * 관리자 응답 목록: 답변/납입 여부는 저장소(원본) 1회 읽기, 제출 시각은 D1 키에서 읽는다.
 * 표시는 저장소 순서를 따른다.
 */
export async function listSubmissionTable(formId: string) {
	const { definition, sheet } = await publishedFormById(formId);
	const previews = previewFields(definition);
	const [records, keys] = await Promise.all([
		responseStore(sheet, definition).list(),
		listStoredKeys(formId),
	]);
	const createdAt = new Map(keys.map((key) => [key.id, key.createdAt]));
	const fields = new Map(definition.fields.map((field) => [field.id, field]));
	const clock = createZoneClock(definition.timezone);
	const paymentDueOf = paymentDueFor(definition);
	const table = buildSubmissionTable(
		previews.length,
		records.map((record) => {
			const submitted = createdAt.get(record.id);
			return toTableRow(record, previews, {
				submittedAt: submitted === undefined ? "" : clock.dateTime(submitted),
				...paymentDueOf(record.answers),
			});
		}),
	);
	return {
		title: definition.title,
		columns: previews.map((field): PreviewColumn => ({
			id: field.id,
			label: field.label,
		})),
		table,
		/** 회비 설정 (없으면 null): 입금 계좌, 옵션별 금액이면 그 질문 이름 */
		payment: definition.payment
			? {
					account: definition.payment.account,
					groupLabel:
						definition.payment.amount.kind === "byOption"
							? (fields.get(definition.payment.amount.fieldId)?.label ?? null)
							: null,
				}
			: null,
		spreadsheetUrl: spreadsheetEditUrl(sheet.spreadsheetId),
	};
}
