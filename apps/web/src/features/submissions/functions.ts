import { isValidPhone, normalizePhone } from "@jwc/form-core/field-types/text";
import { clientIpOf } from "@jwc/security/rate-limit";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";

import { turnstileConfig } from "../../platform/server/runtime";
import { enforceRateLimit } from "../../platform/server/security/rate-limit";
import { assertHuman } from "../../platform/server/security/turnstile";
import { toResult } from "../../platform/server/server-fn";
import { ID, SLUG } from "../../platform/server/validation";
import { adminOnly } from "../admin-access/server/admin-only";
import { audited } from "../admin-access/server/audit";
import { isValidLookupCode } from "./domain/lookup";
import { listSubmissionTable } from "./server/admin-submissions";
import {
	requestSubmissionLookupCode,
	verifySubmissionLookupCode,
} from "./server/lookup";
import { markPaid } from "./server/mark-paid";
import {
	loadSubmissionEditDraft,
	loadSubmissionView,
} from "./server/submission-view";
import { submitAnswers } from "./server/submit";

/**
 * 응답 기능의 서버 함수 경계: 공개 제출/신청 내역 조회, 관리자 응답 목록/납입 변경.
 */

const MAX_ANSWER_KEYS = 200;
const MAX_ANSWER_KEY_LENGTH = 40;
/** 답변 값 상한: 가장 긴 장문 답변보다 넉넉하게, 대량 페이로드는 경계에서 거절 */
const MAX_TEXT_LENGTH = 5000;
const MAX_CHOICES = 100;
const MAX_CHOICE_LENGTH = 200;
const MAX_TOKEN_LENGTH = 2048;

/** 답변 값 모양만 경계에서 제한한다 (필드별 의미 검증은 form-core validateAnswers) */
const AnswerValue = z.union([
	z.string().max(MAX_TEXT_LENGTH),
	z.number(),
	z.boolean(),
	z.null(),
	z.array(z.string().max(MAX_CHOICE_LENGTH)).max(MAX_CHOICES),
]);

export const submitFormFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			slug: SLUG,
			answers: z
				.record(z.string().max(MAX_ANSWER_KEY_LENGTH), AnswerValue)
				.refine((value) => Object.keys(value).length <= MAX_ANSWER_KEYS),
			turnstileToken: z.string().max(MAX_TOKEN_LENGTH).optional(),
			/** 신청 내역 → 수정하기로 연 신청이면 그 신청 id (잠긴 질문은 저장된 값을 쓴다) */
			editId: ID.optional(),
		}),
	)
	.handler(({ data }) =>
		toResult("public.submit", async () => {
			const now = Date.now();
			const ip = clientIpOf(getRequestHeaders());
			await Promise.all([
				enforceRateLimit("submit", `${data.slug}:${ip}`, now),
				assertHuman(turnstileConfig(), data.turnstileToken, ip),
			]);
			return await submitAnswers(data.slug, data.answers, now, data.editId);
		}),
	);

export const getSubmissionViewFn = createServerFn({ method: "GET" })
	.validator(z.object({ id: ID }))
	.handler(({ data }) =>
		toResult("public.submissionView", async () => {
			await enforceRateLimit(
				"submission_view",
				clientIpOf(getRequestHeaders()),
				Date.now(),
			);
			return await loadSubmissionView(data.id);
		}),
	);

/** 신청 내역 → 수정하기: 저장된 답을 돌려준다. 식별·전화번호는 가린 값만 (접수 중일 때만) */
export const getSubmissionEditDraftFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: ID }))
	.handler(({ data }) =>
		toResult("public.submissionEditDraft", async () => {
			await enforceRateLimit(
				"submission_view",
				clientIpOf(getRequestHeaders()),
				Date.now(),
			);
			return await loadSubmissionEditDraft(data.id);
		}),
	);

const MAX_NAME_LENGTH = 40;
const MAX_PHONE_INPUT = 20;
const MAX_CODE_INPUT = 12;

const LookupIdentityInput = z.object({
	name: z.string().trim().min(1, "이름을 입력해주세요").max(MAX_NAME_LENGTH),
	phone: z
		.string()
		.max(MAX_PHONE_INPUT)
		.refine(
			isValidPhone,
			"올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)",
		),
});

/**
 * 신청 내역 불러오기 1단계: 이름 + 휴대폰 번호로 6자리 인증번호를 문자로 발송한다.
 * 일치 여부는 응답으로 드러내지 않고, 번호당 제한으로 문자 남용을 막는다.
 */
export const requestSubmissionLookupCodeFn = createServerFn({ method: "POST" })
	.validator(
		LookupIdentityInput.extend({
			turnstileToken: z.string().max(MAX_TOKEN_LENGTH).optional(),
		}),
	)
	.handler(({ data }) =>
		toResult("public.submissionLookupRequest", async () => {
			const now = Date.now();
			const ip = clientIpOf(getRequestHeaders());
			await Promise.all([
				enforceRateLimit("submission_lookup", ip, now),
				assertHuman(turnstileConfig(), data.turnstileToken, ip),
			]);
			await enforceRateLimit(
				"submission_lookup_phone",
				normalizePhone(data.phone),
				now,
			);
			return await requestSubmissionLookupCode(
				{ name: data.name, phone: data.phone },
				now,
			);
		}),
	);

/**
 * 신청 내역 불러오기 2단계: 6자리 인증번호를 검증하고 일치하는 신청 내역 목록을 반환한다.
 */
export const verifySubmissionLookupCodeFn = createServerFn({ method: "POST" })
	.validator(
		LookupIdentityInput.extend({
			challengeId: ID,
			code: z
				.string()
				.max(MAX_CODE_INPUT)
				.refine(isValidLookupCode, "6자리 인증번호를 입력해주세요"),
		}),
	)
	.handler(({ data }) =>
		toResult("public.submissionLookupVerify", async () => {
			const now = Date.now();
			const ip = clientIpOf(getRequestHeaders());
			await enforceRateLimit("submission_lookup_verify", ip, now);
			return await verifySubmissionLookupCode(
				{
					challengeId: data.challengeId,
					code: data.code,
					name: data.name,
					phone: data.phone,
				},
				now,
			);
		}),
	);

export const listSubmissionsFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.listSubmissions", () => listSubmissionTable(data.formId)),
	);

export const markPaidFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(z.object({ submissionId: ID, paid: z.boolean() }))
	.handler(({ data, context }) =>
		toResult("admin.markPaid", () =>
			audited(
				context.admin,
				() => ({
					action: "submission.paid_changed",
					targetType: "submission",
					targetId: data.submissionId,
					detail: { paid: data.paid },
				}),
				() => markPaid(data.submissionId, data.paid),
			),
		),
	);
