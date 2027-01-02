import type {
	FormRow,
	PublishedFormMetaRow,
	PublishedFormRow,
} from "@jwc/db/forms";
import { isAcceptingResponses } from "@jwc/form-core/definition/acceptance";
import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";

import { formsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import { defaultSpreadsheetId } from "../../../platform/server/runtime";
import { resolveSheet } from "../domain/sheet-location";
import type { ResponseSheet } from "../domain/sheet-location";

export interface PublishedForm {
	definition: FormDefinition;
	form: PublishedFormMetaRow;
	/** 응답을 읽고 쓰는 실제 위치 (기본 스프레드시트를 채운 값) */
	sheet: ResponseSheet;
	versionId: string;
}

/**
 * 발행된 정의 로드. DB에 저장된 값도 경계에서 다시 검증한다
 * (스키마 버전 변경이나 수동 수정으로 깨진 데이터를 런타임에 신뢰하지 않기 위함).
 */
export function parsePublishedRow(
	row: PublishedFormRow | undefined,
): PublishedForm {
	if (!row) {
		throw domainError("not_found", "폼을 찾을 수 없습니다");
	}
	const parsed = parseStoredFormDefinition(row.version.definition);
	if (!parsed.ok) {
		log.error("definition.corrupted", {
			formId: row.form.id,
			versionId: row.version.id,
			issues: parsed.issues.length,
		});
		throw domainError(
			"not_found",
			"폼 정의가 손상되었습니다. 관리자에게 문의해주세요",
		);
	}
	return {
		form: row.form,
		versionId: row.version.id,
		definition: parsed.definition,
		sheet: resolveSheet(row.form, defaultSpreadsheetId()),
	};
}

export async function requireForm(id: string): Promise<FormRow> {
	const form = await formsRepo.findFormById(id);
	if (!form) {
		throw domainError("not_found", "폼을 찾을 수 없습니다");
	}
	return form;
}

/** 초안 JSON 전체를 읽지 않는 메타 조회 (상태·공개·시트 설정용) */
export async function requireFormSummary(id: string) {
	const form = await formsRepo.findFormSummaryById(id);
	if (!form) {
		throw domainError("not_found", "폼을 찾을 수 없습니다");
	}
	return form;
}

/** 발행된 버전 ID로 정의를 읽어 검증한다 (손상 시 definition.corrupted 로그 + not_found) */
export async function loadPublishedDefinition(
	formId: string,
	versionId: string,
): Promise<FormDefinition> {
	const version = await formsRepo.findVersion(versionId);
	if (!version) {
		throw domainError("not_found", "발행된 폼 버전을 찾을 수 없습니다");
	}
	const parsed = parseStoredFormDefinition(version.definition);
	if (!parsed.ok) {
		log.error("definition.corrupted", {
			formId,
			versionId,
			issues: parsed.issues.length,
		});
		throw domainError(
			"not_found",
			"폼 정의가 손상되었습니다. 관리자에게 문의해주세요",
		);
	}
	return parsed.definition;
}

export async function publishedFormBySlug(
	slug: string,
): Promise<PublishedForm> {
	return parsePublishedRow(await formsRepo.findPublishedFormBySlug(slug));
}

export async function publishedFormById(id: string): Promise<PublishedForm> {
	return parsePublishedRow(await formsRepo.findPublishedFormById(id));
}

/** 발행된 모든 폼 (접수 상태·목록 표시와 무관). 손상된 정의는 건너뛴다 (parsePublishedRow가 로그를 남긴다) */
export async function allPublishedForms(): Promise<PublishedForm[]> {
	const rows = await formsRepo.listPublishedForms();
	const forms: PublishedForm[] = [];
	for (const row of rows) {
		try {
			forms.push(parsePublishedRow(row));
		} catch {
			// parsePublishedRow가 이미 로그를 남김
		}
	}
	return forms;
}

/** 공개 목록용 요약. 단일 JOIN으로 읽고 마감 시각이 지났거나 손상된 정의는 목록에서 제외한다. */
export async function openFormSummaries(
	now = Date.now(),
): Promise<{ slug: string; title: string; description: string }[]> {
	const rows = await formsRepo.listOpenPublishedForms();
	const summaries: { slug: string; title: string; description: string }[] = [];
	for (const row of rows) {
		try {
			const { definition } = parsePublishedRow(row);
			if (!isAcceptingResponses(definition, row.form.status, now)) {
				continue;
			}
			summaries.push({
				slug: row.form.slug,
				title: definition.title,
				description: definition.description ?? "",
			});
		} catch {
			// parsePublishedRow가 이미 로그를 남김
		}
	}
	return summaries;
}
