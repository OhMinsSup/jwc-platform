import { causeChain, databaseErrorCode } from "@jwc/db/errors";
import { RateLimitExceededError } from "@jwc/security/rate-limit";
import { SmsSendError } from "@jwc/sms/sender";
import { SubmissionStoreError } from "@jwc/submission-store";
import type { StoreFailure } from "@jwc/submission-store";
import { PushSendError } from "@jwc/web-push/sender";
import { z } from "zod";

import { ERROR_CATALOG } from "./catalog";
import type { ErrorCode, ErrorSpec } from "./catalog";
import { DomainError } from "./domain-error";

/**
 * 어떤 오류든 카탈로그 항목 하나로 분류한다. 서버 함수 응답, 로그, 큐 재시도, 오류 추적이 모두 이 결과를 쓴다.
 * 분류 규칙은 위에서부터 첫 번째로 맞는 것 (데이터 표 + 단일 함수).
 */

export interface ClassifiedError {
	code: ErrorCode;
	/** 사용자에게 보여도 되는 필드 오류 (입력 오류일 때만) */
	fieldErrors?: Record<string, string>;
	/** 로그/오류 추적용 내부 문장 (사용자에게 보내지 않는다) */
	internalMessage: string;
	spec: ErrorSpec;
	/** 사용자에게 보여 줄 문장 */
	userMessage: string;
}

const STORE_FAILURE_CODE: Record<StoreFailure, ErrorCode> = {
	unavailable: "store_unavailable",
	forbidden: "store_misconfigured",
	layout: "store_misconfigured",
	not_found: "not_found",
};

function codeOf(error: unknown): ErrorCode {
	if (error instanceof DomainError) {
		return error.code;
	}
	if (error instanceof SubmissionStoreError) {
		return STORE_FAILURE_CODE[error.failure];
	}
	if (error instanceof RateLimitExceededError) {
		return "rate_limited";
	}
	if (error instanceof SmsSendError) {
		return error.retryable ? "upstream_unavailable" : "upstream_rejected";
	}
	if (error instanceof PushSendError) {
		return error.retryable ? "upstream_unavailable" : "upstream_rejected";
	}
	if (error instanceof z.ZodError) {
		return "invalid_payload";
	}
	return "internal";
}

const SAFE_ERROR_NAMES = new Set([
	"Error",
	"TypeError",
	"RangeError",
	"SyntaxError",
	"ZodError",
]);

/** 외부 오류 문장에 SQL 파라미터·개인정보·토큰이 섞일 수 있으므로 원문은 전송하지 않는다. */
function describe(error: unknown): string {
	if (error instanceof DomainError) {
		return `DomainError:${error.code}`;
	}
	if (error instanceof SubmissionStoreError) {
		return `SubmissionStoreError:${error.failure}`;
	}
	if (error instanceof SmsSendError) {
		return `SmsSendError:${error.retryable ? "retryable" : "rejected"}`;
	}
	if (error instanceof PushSendError) {
		return `PushSendError:${error.retryable ? "retryable" : "rejected"}`;
	}
	if (!(error instanceof Error)) {
		return "NonError";
	}
	const name = SAFE_ERROR_NAMES.has(error.name) ? error.name : "Error";
	const reason = databaseErrorCode(error);
	return reason ? `${name}:${reason}` : name;
}

/** 원인 사슬의 안전한 분류만 남긴다. 원문·SQL·파라미터는 일반 로그와 오류 추적에 보내지 않는다. */
function internalMessageOf(error: unknown): string {
	return causeChain(error).map(describe).join(" ← cause: ");
}

export function classifyError(error: unknown): ClassifiedError {
	const code = codeOf(error);
	const spec = ERROR_CATALOG[code];
	// 도메인 오류의 message만 사용자 문장이다. 그 밖의 오류 문장은 내부 상세라 노출하지 않는다
	const userMessage =
		error instanceof DomainError ? error.message : spec.defaultMessage;
	return {
		code,
		spec,
		userMessage,
		internalMessage: internalMessageOf(error),
		...(error instanceof DomainError && error.fieldErrors !== undefined
			? { fieldErrors: error.fieldErrors }
			: {}),
	};
}
