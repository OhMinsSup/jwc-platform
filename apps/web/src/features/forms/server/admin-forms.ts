import { randomId } from "@jwc/common/encoding";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinitionInput } from "@jwc/form-core/definition/definition";
import { blankDefinition } from "@jwc/form-core/samples/blank";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";

import { formsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import { requireForm, requireFormSummary } from "./definitions";
import {
	firstFreeSheetName,
	prepareStore,
	responseSheetOf,
	responseStore,
} from "./response-sheet";

export const FORM_TEMPLATES = {
	blank: (title: string): FormDefinitionInput => blankDefinition(title),
	retreat2026: (title: string): FormDefinitionInput => ({
		...structuredClone(retreat2026Definition),
		title,
	}),
} as const;
export type FormTemplate = keyof typeof FORM_TEMPLATES;

export async function createForm(
	input: { slug: string; title: string; template: FormTemplate },
	now: number,
): Promise<string> {
	const [existing, sheetName] = await Promise.all([
		formsRepo.findFormBySlug(input.slug),
		firstFreeSheetName(input.slug),
	]);
	if (existing) {
		throw domainError("conflict", "이미 사용 중인 주소(slug)입니다");
	}
	const id = randomId();
	const outcome = await formsRepo.insertForm({
		id,
		slug: input.slug,
		status: "draft",
		draftDefinition: FORM_TEMPLATES[input.template](input.title),
		sheetName,
		createdAt: now,
		updatedAt: now,
	});
	// 확인과 저장 사이에 다른 관리자가 같은 주소/탭으로 만들었으면 DB 유니크 인덱스가 막는다
	if (outcome === "taken") {
		throw domainError(
			"conflict",
			"방금 같은 주소나 시트 탭으로 만든 폼이 있습니다. 다시 시도해주세요",
		);
	}
	log.info("form.created", { formId: id, template: input.template });
	return id;
}

/**
 * 초안은 검증 실패해도 저장한다 (편집 도중 상태 보존).
 * 편집기가 연 뒤로 다른 곳에서 저장한 초안이 있으면 덮어쓰지 않고 stale_draft로 알린다.
 */
export async function saveDraft(
	formId: string,
	draft: { definition: unknown; revision: number },
	now: number,
): Promise<{ revision: number; valid: boolean }> {
	const revision = await formsRepo.updateDraft(formId, draft, now);
	if (revision === undefined) {
		await requireFormSummary(formId);
		throw domainError("stale_draft");
	}
	return { revision, valid: parseFormDefinition(draft.definition).ok };
}

/**
 * 초안 → 불변 버전으로 발행. 시트 탭/헤더를 먼저 준비해 첫 제출이 실패하지 않게 한다.
 * revision은 관리자가 화면에서 본 초안이다. 보지 못한 내용은 발행하지 않는다.
 */
export async function publishDraft(
	{ formId, revision }: { formId: string; revision: number },
	publishedBy: string,
	now: number,
): Promise<number> {
	const form = await requireForm(formId);
	if (form.draftRevision !== revision) {
		throw domainError("stale_draft");
	}
	const parsed = parseFormDefinition(form.draftDefinition);
	if (!parsed.ok) {
		const fieldErrors = Object.fromEntries(
			parsed.issues.map((issue) => [issue.path || "(root)", issue.message]),
		);
		throw domainError(
			"invalid_input",
			"정의에 오류가 있어 발행할 수 없습니다",
			{
				fieldErrors,
			},
		);
	}
	await prepareStore(responseStore(responseSheetOf(form), parsed.definition));
	const version = (await formsRepo.latestVersionNumber(formId)) + 1;
	const outcome = await formsRepo.publishVersion(
		{
			id: randomId(),
			formId,
			version,
			definition: parsed.definition,
			publishedAt: now,
			publishedBy,
		},
		now,
	);
	if (outcome === "conflict") {
		throw domainError(
			"conflict",
			"다른 관리자가 방금 새 버전을 발행했습니다. 다시 시도해주세요",
		);
	}
	log.info("form.published", { formId, version });
	return version;
}

export async function setFormStatus(
	formId: string,
	status: "open" | "closed",
	now: number,
): Promise<void> {
	const form = await requireFormSummary(formId);
	if (status === "open" && !form.publishedVersionId) {
		throw domainError("conflict", "발행된 버전이 없어 접수를 열 수 없습니다");
	}
	await formsRepo.updateStatus(formId, status, now);
	log.info("form.status_changed", { formId, status });
}

/** 공개 목록 표시 여부. 끄면 공유한 링크로만 들어온다 (발행·접수 상태와 무관하게 바로 반영) */
export async function setFormListed(
	formId: string,
	listed: boolean,
	now: number,
): Promise<void> {
	await requireFormSummary(formId);
	await formsRepo.updateListed(formId, listed, now);
	log.info("form.listing_changed", { formId, listed });
}

export interface DeletedFormSummary {
	id: string;
	published: boolean;
	slug: string;
	status: "draft" | "open" | "closed";
}

/**
 * 폼과 D1 외래키로 연결된 기록(버전·응답 키·발송 이력·웹 알림 구독)을 한 쿼리로 삭제한다.
 * Google Sheets 응답 탭은 원본 보호를 위해 유지하고, 감사 기록(audit_log)은 외래키 없이 남긴다.
 */
export async function deleteForm(formId: string): Promise<DeletedFormSummary> {
	const deleted = await formsRepo.deleteForm(formId);
	if (!deleted) {
		throw domainError("not_found", "폼을 찾을 수 없습니다");
	}
	const summary: DeletedFormSummary = {
		id: deleted.id,
		slug: deleted.slug,
		status: deleted.status,
		published: deleted.publishedVersionId !== null,
	};
	log.info("form.deleted", {
		formId: summary.id,
		status: summary.status,
		published: summary.published,
	});
	return summary;
}
