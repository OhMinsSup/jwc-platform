import { keysOf } from "@jwc/common/object";
import {
	parseFormDefinition,
	parseStoredFormDefinition,
} from "@jwc/form-core/definition/definition";
import { spreadsheetEditUrl } from "@jwc/google/spreadsheet-ref";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { formsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import {
	defaultSpreadsheetId,
	serviceAccountEmail,
} from "../../../platform/server/runtime";
import { toResult } from "../../../platform/server/server-fn";
import { ID, SLUG } from "../../../platform/server/validation";
import { adminOnly } from "../../admin-access/server/admin-only";
import { audited } from "../../admin-access/server/audit";
import {
	createForm,
	deleteForm,
	FORM_TEMPLATES,
	publishDraft,
	saveDraft,
	setFormListed,
	setFormStatus,
} from "../server/admin-forms";
import { requireForm, requireFormSummary } from "../server/definitions";
import { changeSheetLocation, responseSheetOf } from "../server/response-sheet";

/**
 * 폼 관리(관리자) 서버 함수 경계. 바꾸는 작업은 audited로 감사 기록을 함께 남긴다.
 */

const TEMPLATE = z.enum(keysOf(FORM_TEMPLATES));
const MAX_DRAFT_JSON = 500_000;
/** 편집기가 불러온 초안의 번호 (forms.draft_revision) */
const DRAFT_REVISION = z.int().nonnegative();

/** 초안은 검증 실패 상태일 수 있으므로 제목만 방어적으로 꺼낸다 */
function draftTitleText(title: unknown): string | undefined {
	return typeof title === "string" && title.trim() !== "" ? title : undefined;
}

/**
 * 발행된 버전의 질문 id. 편집기는 이 id들의 변경을 막는다
 * (기존 응답, 알림 문구 변수, 진행 중인 큐 메시지가 id를 키로 쓰기 때문).
 */
function publishedFieldIdsFrom(definition: unknown): string[] {
	if (definition === undefined) {
		return [];
	}
	const parsed = parseStoredFormDefinition(definition);
	return parsed.ok ? parsed.definition.fields.map((field) => field.id) : [];
}

export const listFormsFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.handler(async () => {
		const rows = await formsRepo.listForms();
		return rows.map((row) => ({
			id: row.id,
			slug: row.slug,
			status: row.status,
			listed: row.listed,
			published: row.publishedVersionId !== null,
			submissionCount: row.submissionCount,
			updatedAt: row.updatedAt,
			title: draftTitleText(row.draftTitle) ?? row.slug,
		}));
	});

export const createFormFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			slug: SLUG,
			title: z.string().trim().min(1).max(100),
			template: TEMPLATE,
		}),
	)
	.handler(({ data, context }) =>
		toResult("admin.createForm", () =>
			audited(
				context.admin,
				(formId) => ({
					action: "form.created",
					targetType: "form",
					targetId: formId,
					detail: { template: data.template },
				}),
				() => createForm(data, Date.now()),
			),
		),
	);

/** 폼 공통 레이아웃(제목/상태/탭)용 가벼운 요약 (전체 초안 JSON을 읽지 않는다) */
export const getFormSummaryFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.getFormSummary", async () => {
			const form = await formsRepo.findFormSummaryById(data.formId);
			if (!form) {
				throw domainError("not_found", "폼을 찾을 수 없습니다");
			}
			return {
				id: form.id,
				slug: form.slug,
				status: form.status,
				listed: form.listed,
				published: form.publishedVersionId !== null,
				draftRevision: form.draftRevision,
				title: draftTitleText(form.draftTitle) ?? form.slug,
				spreadsheetUrl: spreadsheetEditUrl(responseSheetOf(form).spreadsheetId),
			};
		}),
	);

export const getFormEditorFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.getFormEditor", async () => {
			const row = await formsRepo.findFormEditorById(data.formId);
			if (!row) {
				throw domainError("not_found", "폼을 찾을 수 없습니다");
			}
			const { form, publishedVersion } = row;
			return {
				id: form.id,
				slug: form.slug,
				status: form.status,
				sheetName: form.sheetName,
				published: form.publishedVersionId !== null,
				/** 전송용 직렬화. 편집은 클라이언트에서 객체로 한다 */
				draftJson: JSON.stringify(form.draftDefinition),
				draftRevision: form.draftRevision,
				publishedFieldIds: publishedFieldIdsFrom(publishedVersion?.definition),
				spreadsheetUrl: spreadsheetEditUrl(responseSheetOf(form).spreadsheetId),
			};
		}),
	);

/** 초안 JSON 문자열을 받아 파싱만 경계에서 하고, 정의 검증은 서비스가 수행 */
export const saveDraftFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			formId: ID,
			draftJson: z.string().max(MAX_DRAFT_JSON),
			revision: DRAFT_REVISION,
		}),
	)
	.handler(({ data }) =>
		toResult("admin.saveDraft", async () => {
			let definition: unknown;
			try {
				definition = JSON.parse(data.draftJson);
			} catch {
				throw domainError("invalid_input", "JSON 문법 오류입니다");
			}
			return await saveDraft(
				data.formId,
				{ definition, revision: data.revision },
				Date.now(),
			);
		}),
	);

export const publishFormFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID, revision: DRAFT_REVISION }))
	.handler(({ data, context }) =>
		toResult("admin.publish", () =>
			audited(
				context.admin,
				(version) => ({
					action: "form.published",
					targetType: "form",
					targetId: data.formId,
					detail: { version },
				}),
				() => publishDraft(data, context.admin.email, Date.now()),
			),
		),
	);

export const setFormStatusFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID, status: z.enum(["open", "closed"]) }))
	.handler(({ data, context }) =>
		toResult("admin.setStatus", () =>
			audited(
				context.admin,
				() => ({
					action: "form.status_changed",
					targetType: "form",
					targetId: data.formId,
					detail: { status: data.status },
				}),
				() => setFormStatus(data.formId, data.status, Date.now()),
			),
		),
	);

export const setFormListedFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID, listed: z.boolean() }))
	.handler(({ data, context }) =>
		toResult("admin.setListed", () =>
			audited(
				context.admin,
				() => ({
					action: "form.listing_changed",
					targetType: "form",
					targetId: data.formId,
					detail: { listed: data.listed },
				}),
				() => setFormListed(data.formId, data.listed, Date.now()),
			),
		),
	);

/** 초안 미리보기: 저장된 초안을 검증해 렌더링 가능한 정의로 돌려준다 */
export const getDraftPreviewFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.preview", async () => {
			const form = await requireForm(data.formId);
			return parseFormDefinition(form.draftDefinition);
		}),
	);

/** 응답 시트 설정 화면: 현재 위치와 운영자가 공유해야 할 서비스 계정 */
export const getSheetSettingsFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.getSheetSettings", async () => {
			const form = await requireFormSummary(data.formId);
			return {
				id: form.id,
				/** 빈 문자열이면 기본 스프레드시트 */
				spreadsheetId: form.spreadsheetId ?? "",
				sheetName: form.sheetName,
				published: form.publishedVersionId !== null,
				spreadsheetUrl: spreadsheetEditUrl(responseSheetOf(form).spreadsheetId),
				defaultSpreadsheetUrl: spreadsheetEditUrl(defaultSpreadsheetId()),
				serviceAccountEmail: serviceAccountEmail(),
			};
		}),
	);

/** 스프레드시트는 URL을 붙여 넣을 수 있으므로 길이만 경계에서 막고 해석은 서비스(domain)가 한다 */
const MAX_SPREADSHEET_INPUT = 500;
const MAX_SHEET_NAME_INPUT = 200;

export const updateSheetLocationFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			formId: ID,
			spreadsheet: z.string().max(MAX_SPREADSHEET_INPUT),
			sheetName: z.string().max(MAX_SHEET_NAME_INPUT),
		}),
	)
	.handler(({ data, context }) =>
		toResult("admin.updateSheetLocation", () =>
			audited(
				context.admin,
				(location) => ({
					action: "form.sheet_changed",
					targetType: "form",
					targetId: data.formId,
					detail: {
						sheetName: location.sheetName,
						customSpreadsheet: location.spreadsheetId !== null,
					},
				}),
				() => changeSheetLocation(data.formId, data, Date.now()),
			),
		),
	);

export const deleteFormFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data, context }) =>
		toResult("admin.deleteForm", () =>
			audited(
				context.admin,
				(deleted) => ({
					action: "form.deleted",
					targetType: "form",
					targetId: deleted.id,
					detail: {
						slug: deleted.slug,
						status: deleted.status,
						published: deleted.published,
					},
				}),
				() => deleteForm(data.formId),
			),
		),
	);
