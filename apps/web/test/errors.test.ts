import { isUniqueViolation } from "@jwc/db/errors";
import { SubmissionStoreError } from "@jwc/submission-store";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { ERROR_CATALOG } from "../src/platform/server/errors/catalog";
import { classifyError } from "../src/platform/server/errors/classify";
import {
	DomainError,
	domainError,
} from "../src/platform/server/errors/domain-error";
import { SmsSendError } from "../src/platform/server/solapi";

describe(classifyError, () => {
	it("오류 원문·DB 파라미터·던져진 문자열은 로그 및 예외 전송용 문장에 넣지 않는다", () => {
		const sensitive = "test-only-private-answer@example.test";
		const error = new Error(
			`Failed query: insert into users; params: ${sensitive}`,
			{ cause: new Error(`D1_ERROR: no such column: phone; ${sensitive}`) },
		);
		const failure = classifyError(error);
		expect(failure.internalMessage).not.toContain(sensitive);
		expect(failure.internalMessage).not.toContain("params:");
		expect(failure.internalMessage).toContain("database_schema_mismatch");
		expect(classifyError(sensitive).internalMessage).not.toContain(sensitive);
	});

	it("도메인 오류는 자기 코드와 사용자 문장을 그대로 쓴다", () => {
		const failure = classifyError(
			domainError("conflict", "이미 사용 중인 주소입니다"),
		);
		expect(failure.code).toBe("conflict");
		expect(failure.userMessage).toBe("이미 사용 중인 주소입니다");
		expect(failure.spec.status).toBe(409);
	});

	it("입력 오류는 필드 오류를 함께 돌려주고 보고하지 않는다", () => {
		const failure = classifyError(
			domainError("invalid_input", "입력값을 확인해주세요", {
				fieldErrors: { phone: "형식 오류" },
			}),
		);
		expect(failure.code).toBe("invalid_input");
		expect(failure.fieldErrors).toStrictEqual({ phone: "형식 오류" });
		expect(failure.spec.report).toBe(false);
	});

	it.each([
		["unavailable", "store_unavailable", true],
		["forbidden", "store_misconfigured", false],
		["layout", "store_misconfigured", false],
		["not_found", "not_found", false],
	] as const)("저장소 %s → %s (재시도 %s)", (failure, code, retryable) => {
		const classified = classifyError(new SubmissionStoreError(failure, "내부"));
		expect(classified.code).toBe(code);
		expect(classified.spec.retryable).toBe(retryable);
	});

	it("내부 상세는 사용자 문장에 나오지 않는다", () => {
		const failure = classifyError(
			new SubmissionStoreError("forbidden", "service-account@x 권한 없음"),
		);
		expect(failure.userMessage).toBe(
			ERROR_CATALOG.store_misconfigured.defaultMessage,
		);
		expect(failure.internalMessage).toBe("SubmissionStoreError:forbidden");
		expect(failure.internalMessage).not.toContain("service-account@x");
	});

	it("DB 원인 사슬의 안전한 진단 분류를 유지한다", () => {
		const driver = new Error("D1_ERROR: no such column: spreadsheet_id");
		const query = new Error("Failed query: update forms …", { cause: driver });
		const failure = classifyError(query);
		expect(failure.internalMessage).toBe(
			"Error ← cause: Error:database_schema_mismatch",
		);
		expect(failure.userMessage).toBe(ERROR_CATALOG.internal.defaultMessage);
	});

	it("문자 발송 오류는 재시도 가능 여부로 나뉜다", () => {
		expect(classifyError(new SmsSendError("x", true)).code).toBe(
			"upstream_unavailable",
		);
		expect(classifyError(new SmsSendError("x", false)).code).toBe(
			"upstream_rejected",
		);
	});

	it("계약 위반 페이로드(zod)는 재시도하지 않는다 (독성 메시지)", () => {
		const parsed = z.object({ to: z.string() }).safeParse({});
		const failure = classifyError(parsed.error);
		expect(failure.code).toBe("invalid_payload");
		expect(failure.spec.retryable).toBe(false);
	});

	it("분류할 수 없는 오류는 internal: 일반 문장 + 보고", () => {
		const failure = classifyError(new TypeError("undefined is not a function"));
		expect(failure.code).toBe("internal");
		expect(failure.userMessage).not.toContain("undefined");
		expect(failure.spec.report).toBe(true);
	});

	it("상태 코드는 카탈로그에서 온다", () => {
		expect(domainError("not_found").status).toBe(404);
		expect(domainError("form_closed").status).toBe(409);
		expect(new DomainError("x", { code: "rate_limited" }).status).toBe(429);
	});

	it("순환하는 cause에서도 안전하게 끝난다 (오류 자신 + 원인 3개까지)", () => {
		const a = new Error("a");
		const b = new Error("b", { cause: a });
		Object.assign(a, { cause: b });
		expect(classifyError(a).internalMessage.split(" ← cause: ")).toHaveLength(
			4,
		);
	});
});

describe(isUniqueViolation, () => {
	it("drizzle이 감싼 D1 유니크 위반을 알아본다", () => {
		const driver = new Error(
			"D1_ERROR: UNIQUE constraint failed: forms.spreadsheet_id, forms.sheet_name: SQLITE_CONSTRAINT",
		);
		expect(
			isUniqueViolation(new Error("Failed query: update …", { cause: driver })),
		).toBe(true);
	});

	it("다른 DB 오류나 문자열은 유니크 위반이 아니다", () => {
		const driver = new Error("D1_ERROR: no such column: spreadsheet_id");
		expect(
			isUniqueViolation(new Error("Failed query: update …", { cause: driver })),
		).toBe(false);
		expect(isUniqueViolation("UNIQUE constraint failed")).toBe(false);
	});
});
