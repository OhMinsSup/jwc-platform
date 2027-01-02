import { hmacHex } from "@jwc/common/crypto";
import type { DataKeys } from "@jwc/common/crypto";
import { randomId } from "@jwc/common/encoding";
import type { Answers } from "@jwc/form-core/answers/value";
import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { STORE_DEADLINE_MS } from "@jwc/submission-store";
import type { BoundSubmissionStore } from "@jwc/submission-store/bound";

import { classifyError } from "../../../platform/server/errors/classify";
import { domainError } from "../../../platform/server/errors/domain-error";
import { captureException, log } from "../../../platform/server/log";
import { withLockedAnswers } from "../domain/edit-lock";
import {
	admitSubmission,
	planSubmissionWrite,
} from "../domain/submission-plan";
import type {
	Admission,
	KeyState,
	NotificationIntent,
} from "../domain/submission-plan";

export interface SubmitResult {
	isNew: boolean;
	submissionId: string;
}

export interface WriteLockGrant {
	leaseUntil: number;
	/** 락 획득 시점의 최신 저장 시각 (동시 요청 간 stale storedAt 방지) */
	storedAt: number | null;
}

/** 내부 테스트 seam: 프로덕션은 submit.ts가 D1·런타임을 연결하고, 테스트는 메모리 어댑터를 주입한다 */
export interface SubmitDeps {
	acquireWriteLock: (
		id: string,
		now: number,
		ttlMs: number,
	) => Promise<WriteLockGrant | null>;
	claimKey: (input: {
		editId?: string;
		formId: string;
		id: string;
		identityHash: string;
		now: number;
	}) => Promise<KeyState | null>;
	clock: () => number;
	dataKeys: () => Promise<DataKeys>;
	enqueueNotification: (
		definition: FormDefinition,
		answers: Answers,
		intent: NotificationIntent,
	) => Promise<void>;
	loadForm: (slug: string) => Promise<{
		definition: FormDefinition;
		form: { id: string; status: FormStatus };
		store: BoundSubmissionStore;
	}>;
	markStored: (id: string, now: number, leaseUntil: number) => Promise<void>;
	releaseWriteLock: (id: string, leaseUntil: number) => Promise<void>;
	sleep: (ms: number) => Promise<void>;
}

/** 같은 응답 동시 쓰기를 막는 임대 락. 저장소 쓰기가 끝나거나 끊긴 뒤에 풀린다 */
const WRITE_LOCK_TTL_MS = STORE_DEADLINE_MS + 10_000;
/** 같은 응답을 다른 요청이 쓰는 중일 때 기다리는 횟수/간격 (더블 클릭, 재전송 대비) */
const LOCK_ATTEMPTS = 4;
const LOCK_WAIT_MS = 500;
const DUPLICATE_SUBMISSION_MESSAGE =
	"이미 신청된 정보입니다. '다른 기기에서 신청했나요?'에서 문자 인증 후 수정해주세요.";
const EDIT_NOT_FOUND_MESSAGE = "수정할 신청 내역을 찾을 수 없습니다";

function rejectionOf(admission: Exclude<Admission, { ok: true }>): Error {
	switch (admission.reason) {
		case "closed": {
			return domainError("form_closed");
		}
		case "invalid": {
			return domainError("invalid_input", "입력값을 확인해주세요", {
				fieldErrors: admission.fieldErrors,
			});
		}
		case "missing_identity": {
			return domainError("invalid_input", "식별 항목이 비어 있습니다");
		}
		default: {
			return domainError("invalid_input", "제출할 수 없습니다");
		}
	}
}

async function lockForWrite(
	deps: Pick<SubmitDeps, "acquireWriteLock" | "clock" | "sleep">,
	id: string,
): Promise<WriteLockGrant> {
	for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt += 1) {
		// oxlint-disable-next-line no-await-in-loop -- 락은 차례로 다시 시도해야 의미가 있다 (병렬 시도는 같은 결과)
		const grant = await deps.acquireWriteLock(
			id,
			deps.clock(),
			WRITE_LOCK_TTL_MS,
		);
		if (grant !== null) {
			return grant;
		}
		if (attempt < LOCK_ATTEMPTS) {
			// oxlint-disable-next-line no-await-in-loop -- 위와 같은 이유로 순차 대기
			await deps.sleep(LOCK_WAIT_MS);
		}
	}
	throw domainError(
		"conflict",
		"같은 신청을 처리하고 있습니다. 잠시 후 다시 시도해주세요",
	);
}

/** 저장은 이미 끝났으므로 알림 큐 실패가 제출을 실패시키지 않는다 (로그로 남긴다) */
async function notifyAfterStore(
	enqueue: SubmitDeps["enqueueNotification"],
	definition: FormDefinition,
	answers: Answers,
	intent: NotificationIntent,
): Promise<void> {
	try {
		await enqueue(definition, answers, intent);
	} catch (error) {
		const failure = classifyError(error);
		log.error("notification.enqueue_failed", {
			kind: intent.kind,
			code: failure.code,
			error: failure.internalMessage,
		});
		captureException(failure, "submit.enqueue_notification");
	}
}

async function storeUnderLock(
	deps: Pick<SubmitDeps, "markStored" | "releaseWriteLock">,
	store: BoundSubmissionStore,
	record: ReturnType<typeof planSubmissionWrite>["record"],
	meta: { id: string; leaseUntil: number; now: number },
): Promise<void> {
	try {
		await store.put(record);
		await deps.markStored(meta.id, meta.now, meta.leaseUntil);
	} catch (error) {
		// 락 해제 실패가 원래 저장 오류를 가리지 않도록 감싼다 (락은 TTL 만료로 자동 해제된다)
		await deps.releaseWriteLock(meta.id, meta.leaseUntil).catch(() => false);
		throw error;
	}
}

/** 수정하기: 이 신청서 저장소에 있는 신청이어야 하고, 잠긴 질문(식별·전화번호)은 저장된 값을 쓴다 */
async function resolveRawAnswers(
	definition: FormDefinition,
	store: BoundSubmissionStore,
	raw: Record<string, unknown>,
	editId: string | undefined,
): Promise<Record<string, unknown>> {
	if (editId === undefined) {
		return raw;
	}
	const stored = await store.get(editId);
	if (!stored) {
		throw domainError("not_found", EDIT_NOT_FOUND_MESSAGE);
	}
	return withLockedAnswers(definition, raw, stored.answers);
}

/** 접수 판단: 수정이면 잠긴 질문을 저장된 값으로 채운 뒤 검증한다. 거절이면 던진다 */
async function admitOrReject(input: {
	definition: FormDefinition;
	editId: string | undefined;
	form: { status: FormStatus };
	now: number;
	raw: Record<string, unknown>;
	store: BoundSubmissionStore;
}): Promise<Extract<Admission, { ok: true }>> {
	const { definition, editId, form, now, raw, store } = input;
	const resolved = await resolveRawAnswers(definition, store, raw, editId);
	const admission = admitSubmission(definition, form.status, resolved, now);
	if (!admission.ok) {
		throw rejectionOf(admission);
	}
	return admission;
}

async function claimAndLock(
	deps: Pick<
		SubmitDeps,
		"acquireWriteLock" | "claimKey" | "clock" | "releaseWriteLock" | "sleep"
	>,
	input: {
		editId: string | undefined;
		formId: string;
		identityHash: string;
		now: number;
	},
): Promise<{ claimed: KeyState; lock: WriteLockGrant }> {
	const claimed = await deps.claimKey({
		editId: input.editId,
		id: randomId(),
		formId: input.formId,
		identityHash: input.identityHash,
		now: input.now,
	});
	if (claimed === null) {
		throw input.editId === undefined
			? domainError("conflict", DUPLICATE_SUBMISSION_MESSAGE)
			: domainError("not_found", EDIT_NOT_FOUND_MESSAGE);
	}
	const lock = await lockForWrite(deps, claimed.id);
	if (input.editId === undefined && lock.storedAt !== null) {
		await deps.releaseWriteLock(claimed.id, lock.leaseUntil).catch(() => false);
		throw domainError("conflict", DUPLICATE_SUBMISSION_MESSAGE);
	}
	return { claimed, lock };
}

/**
 * 제출 처리 (해석기): 판단은 domain/submission-plan의 순수 함수가 하고, 여기서는 그 결과를 실행한다.
 * 검증 → D1 키 claim(유니크·수정 권한 확인) → 쓰기 락(최신 storedAt 포함) → 저장소 저장(주 DB) → 저장 완료 기록 → 알림 큐.
 * 저장소에 저장된 뒤에만 "접수됨"을 돌려준다.
 */
export function createSubmitter(deps: SubmitDeps) {
	return async function runSubmit(
		slug: string,
		raw: Record<string, unknown>,
		now: number,
		editId?: string,
	): Promise<SubmitResult> {
		const [loaded, keys] = await Promise.all([
			deps.loadForm(slug),
			deps.dataKeys(),
		]);
		const { form, definition, store } = loaded;
		const admission = await admitOrReject({ ...loaded, editId, now, raw });
		const identityHash = await hmacHex(
			keys.identity,
			`${form.id}:${admission.identity}`,
		);
		const { claimed, lock } = await claimAndLock(deps, {
			editId,
			formId: form.id,
			identityHash,
			now,
		});
		// 락 획득 시점의 최신 storedAt을 써서 동시 제출 경쟁이 paid를 덮어쓰지 않게 한다
		const plan = planSubmissionWrite(
			{ ...claimed, storedAt: lock.storedAt },
			admission.answers,
		);
		await storeUnderLock(deps, store, plan.record, {
			id: claimed.id,
			leaseUntil: lock.leaseUntil,
			now,
		});
		await notifyAfterStore(
			deps.enqueueNotification,
			definition,
			admission.answers,
			plan.notification,
		);
		log.info("submission.stored", {
			formId: form.id,
			revision: claimed.revision,
			isNew: plan.isNew,
		});
		return { submissionId: claimed.id, isNew: plan.isNew };
	};
}
