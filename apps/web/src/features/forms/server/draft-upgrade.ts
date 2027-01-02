import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import { planRetreatDraftUpgrade } from "@jwc/form-core/samples/retreat-upgrade";

import { formsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import { requireForm } from "./definitions";

/**
 * 폼의 draftDefinition을 2027 수련회 질문 구조로 변환하는 서버 모듈.
 * 발행 없이 draftDefinition만 저장하므로 관리자가 편집기·미리보기에서 검토 후 발행한다.
 */

export interface DraftUpgradeStatus {
	applicable: boolean;
	issues: { message: string; path: string }[];
	summary: string[];
}

export async function getDraftUpgradeStatus(
	formId: string,
): Promise<DraftUpgradeStatus> {
	const form = await requireForm(formId);
	const parsed = parseStoredFormDefinition(form.draftDefinition);
	if (!parsed.ok) {
		return { applicable: false, issues: [], summary: [] };
	}
	const plan = planRetreatDraftUpgrade(parsed.definition);
	return {
		applicable: plan.applicable,
		issues: plan.issues,
		summary: plan.summary,
	};
}

export async function applyDraftUpgrade(
	formId: string,
	now: number,
): Promise<{ changes: number; summary: string[] }> {
	const form = await requireForm(formId);
	const parsed = parseStoredFormDefinition(form.draftDefinition);
	if (!parsed.ok) {
		throw domainError(
			"invalid_input",
			"현재 초안에 오류가 있어 자동으로 구조를 바꿀 수 없습니다. 편집기에서 먼저 오류를 고쳐주세요",
		);
	}
	const plan = planRetreatDraftUpgrade(parsed.definition);
	if (!plan.applicable) {
		return { changes: 0, summary: [] };
	}
	if (plan.issues.length > 0) {
		const fieldErrors = Object.fromEntries(
			plan.issues.map((issue) => [issue.path || "(root)", issue.message]),
		);
		throw domainError(
			"invalid_input",
			"초안 구조 변환 중 검증 오류가 발생했습니다. 커스텀 조건이나 알림 변수를 확인해주세요",
			{ fieldErrors },
		);
	}
	const revision = await formsRepo.updateDraft(
		form.id,
		{ definition: plan.definition, revision: form.draftRevision },
		now,
	);
	if (revision === undefined) {
		throw domainError(
			"stale_draft",
			"그 사이 다른 곳에서 초안을 저장했습니다. 다시 시도해주세요",
		);
	}
	log.info("form.draft_upgraded", {
		formId: form.id,
		changes: plan.summary.length,
	});
	return { changes: plan.summary.length, summary: plan.summary };
}
