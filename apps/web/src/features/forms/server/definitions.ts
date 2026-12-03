import { isAcceptingResponses } from "@jwc/form-core/definition/acceptance";
import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";

import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import type { ResponseSheet } from "../domain/sheet-location";
import {
	findPublishedFormById,
	findPublishedFormBySlug,
	listOpenPublishedForms,
} from "./forms-repository";
import type { FormRow, PublishedFormRow } from "./forms-repository";
import { responseSheetOf } from "./response-sheet";

export interface PublishedForm {
	definition: FormDefinition;
	form: FormRow;
	/** 응답을 읽고 쓰는 실제 위치 (기본 스프레드시트를 채운 값) */
	sheet: ResponseSheet;
	versionId: string;
}

/**
 * 발행된 정의 로드. DB에 저장된 값도 경계에서 다시 검증한다
 * (스키마 버전 변경이나 수동 수정으로 깨진 데이터를 런타임에 신뢰하지 않기 위함).
 */
function parsePublished(row: PublishedFormRow | undefined): PublishedForm {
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
		sheet: responseSheetOf(row.form),
	};
}

export async function publishedFormBySlug(
	slug: string,
): Promise<PublishedForm> {
	return parsePublished(await findPublishedFormBySlug(slug));
}

export async function publishedFormById(id: string): Promise<PublishedForm> {
	return parsePublished(await findPublishedFormById(id));
}

/** 공개 목록용 요약. 단일 JOIN으로 읽고 마감 시각이 지났거나 손상된 정의는 목록에서 제외한다. */
export async function openFormSummaries(
	now = Date.now(),
): Promise<{ slug: string; title: string; description: string }[]> {
	const rows = await listOpenPublishedForms();
	const summaries: { slug: string; title: string; description: string }[] = [];
	for (const row of rows) {
		try {
			const { definition } = parsePublished(row);
			if (!isAcceptingResponses(definition, row.form.status, now)) {
				continue;
			}
			summaries.push({
				slug: row.form.slug,
				title: definition.title,
				description: definition.description ?? "",
			});
		} catch {
			// parsePublished가 이미 로그를 남김
		}
	}
	return summaries;
}
