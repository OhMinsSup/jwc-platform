import type { Answers } from "@jwc/form-core/answers/value";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { track } from "../../platform/analytics/client";
import { autoBindDevicePush } from "../push/ui/device-push-preference";
import { submitFormFn } from "../submissions/functions";
import { recordDeviceSubmission } from "../submissions/ui/device-submissions";
import { clearDraft } from "./store";

/** 서버가 돌려준 필드 오류가 있으면 그 필드가 속한 페이지로 되돌린다 */
function pageOfFirstError(
	definition: FormDefinition,
	fieldErrors: Record<string, string>,
): PageStep {
	const failed = Object.keys(fieldErrors);
	const page = definition.pages.find((p) =>
		p.fieldIds.some((id) => failed.includes(id)),
	);
	return page ? { kind: "page", pageId: page.id } : { kind: "review" };
}

interface SubmitVariables {
	answers: Answers;
	onFieldErrors?: (step: PageStep, errors: Record<string, string>) => void;
	turnstileToken?: string;
}

async function finalizeSubmitted(args: {
	answerCount: number;
	durationMs: number;
	formTitle: string;
	isNew: boolean;
	mode: "chat" | "form";
	navigate: ReturnType<typeof useNavigate>;
	slug: string;
	submissionId: string;
	vapidPublicKey: string | null;
}) {
	clearDraft(args.slug);
	recordDeviceSubmission({
		formTitle: args.formTitle,
		submissionId: args.submissionId,
	});
	await autoBindDevicePush(args.submissionId, args.vapidPublicKey);
	track("form_submit_succeeded", {
		answerCount: args.answerCount,
		durationMs: args.durationMs,
		formSlug: args.slug,
		isNew: args.isNew,
		mode: args.mode,
	});
	await args.navigate({
		to: "/f/$slug/done",
		params: { slug: args.slug },
		search: { id: args.submissionId, updated: !args.isNew },
	});
}

interface SubmitOptions {
	/** 신청 내역 → 수정하기로 연 신청 id (없으면 일반 제출) */
	editId?: string;
	vapidPublicKey?: string | null;
}

function elapsedMs(startedAt: number): number {
	return Math.max(0, Math.round(performance.now() - startedAt));
}

async function handleSubmitResult(args: {
	definition: FormDefinition;
	durationMs: number;
	mode: "chat" | "form";
	navigate: ReturnType<typeof useNavigate>;
	result: Awaited<ReturnType<typeof submitFormFn>>;
	setError: (message: string | null) => void;
	slug: string;
	vapidPublicKey: string | null;
	variables: SubmitVariables;
}) {
	if (!args.result.ok) {
		track("form_submit_failed", {
			code: args.result.code,
			durationMs: args.durationMs,
			formSlug: args.slug,
			mode: args.mode,
		});
		args.setError(args.result.message);
		if (
			args.result.fieldErrors &&
			Object.keys(args.result.fieldErrors).length > 0
		) {
			args.variables.onFieldErrors?.(
				pageOfFirstError(args.definition, args.result.fieldErrors),
				args.result.fieldErrors,
			);
		}
		return;
	}
	await finalizeSubmitted({
		answerCount: Object.keys(args.variables.answers).length,
		durationMs: args.durationMs,
		formTitle: args.definition.title,
		isNew: args.result.data.isNew,
		mode: args.mode,
		navigate: args.navigate,
		slug: args.slug,
		submissionId: args.result.data.submissionId,
		vapidPublicKey: args.vapidPublicKey,
	});
}

/** 폼 제출 TanStack Query 뮤테이션: 검증 오류면 해당 페이지/필드로 되돌리고, 성공하면 초안을 비우고 완료 화면으로 이동한다 */
export function useSubmit(
	slug: string,
	definition: FormDefinition,
	{ editId, vapidPublicKey = null }: SubmitOptions = {},
) {
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const startedAtRef = useRef(0);
	const mode = presentationModeOf(definition);

	const mutation = useMutation({
		mutationFn: ({ answers, turnstileToken }: SubmitVariables) =>
			submitFormFn({ data: { slug, answers, turnstileToken, editId } }),
		onMutate: () => {
			startedAtRef.current = performance.now();
			setError(null);
		},
		onSuccess: (result, variables) =>
			handleSubmitResult({
				definition,
				durationMs: elapsedMs(startedAtRef.current),
				mode,
				navigate,
				result,
				setError,
				slug,
				vapidPublicKey,
				variables,
			}),
		onError: () => {
			track("form_submit_failed", {
				code: "network",
				durationMs: elapsedMs(startedAtRef.current),
				formSlug: slug,
				mode,
			});
			setError("네트워크 오류가 발생했습니다. 다시 시도해주세요.");
		},
	});

	async function run(
		answers: Answers,
		turnstileToken?: string,
		onFieldErrors?: (step: PageStep, errors: Record<string, string>) => void,
	) {
		await mutation
			.mutateAsync({ answers, turnstileToken, onFieldErrors })
			.catch(() => {
				// onError에서 이미 사용자 오류 상태와 분석 이벤트를 처리한다
			});
	}

	return { run, pending: mutation.isPending, error };
}
