import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { track } from "../../../platform/analytics/client";
import type { useHumanCheck } from "../../../platform/ui/human-check";
import type { LookupSubmissionItem } from "../domain/lookup";
import {
	requestSubmissionLookupCodeFn,
	verifySubmissionLookupCodeFn,
} from "../functions";
import { recordDeviceSubmissions } from "./device-submissions";
import type { LookupDraft } from "./lookup-dialog-steps";

const NETWORK_FAILURE =
	"요청을 보내지 못했습니다. 네트워크 연결을 확인하고 다시 시도해주세요.";

export function useRequestCodeMutation(args: {
	draft: LookupDraft;
	human: ReturnType<typeof useHumanCheck>;
	onCodeRequested: (challengeId: string) => void;
	onError: (message: string | null) => void;
}) {
	return useMutation({
		mutationFn: async () => {
			try {
				return await requestSubmissionLookupCodeFn({
					data: {
						name: args.draft.name,
						phone: args.draft.phone,
						turnstileToken: args.human.token,
					},
				});
			} catch {
				return { ok: false as const, message: NETWORK_FAILURE };
			}
		},
		onMutate: () => args.onError(null),
		onSuccess: (result) => {
			args.human.reset();
			if (!result.ok) {
				track("lookup_code_requested", {
					code: "code" in result ? result.code : "network",
					ok: false,
				});
				args.onError(result.message);
				return;
			}
			track("lookup_code_requested", { ok: true });
			args.onCodeRequested(result.data.challengeId);
		},
	});
}

type VerifyLookupResult =
	| Awaited<ReturnType<typeof verifySubmissionLookupCodeFn>>
	| { message: string; ok: false };

function handleVerifyResult(
	result: VerifyLookupResult,
	autoFilled: boolean,
	onError: (message: string | null) => void,
	onSynced: (items: readonly LookupSubmissionItem[]) => void,
): void {
	if (!result.ok) {
		track("lookup_verified", {
			autoFilled,
			code: "code" in result ? result.code : "network",
			ok: false,
		});
		onError(result.message);
		return;
	}
	const { items } = result.data;
	track("lookup_verified", {
		autoFilled,
		matchedCount: items.length,
		ok: true,
	});
	recordDeviceSubmissions(
		items.map((item) => ({
			formSlug: item.formSlug,
			formTitle: item.formTitle,
			submissionId: item.submissionId,
			submittedAt: item.submittedAt,
		})),
	);
	onSynced(items);
}

export function useVerifyCodeMutation(args: {
	draft: LookupDraft;
	onError: (message: string | null) => void;
	onSynced: (items: readonly LookupSubmissionItem[]) => void;
}) {
	return useMutation({
		mutationFn: async (input: {
			autoFilled?: boolean;
			challengeId: string;
			code: string;
		}): Promise<VerifyLookupResult> => {
			try {
				return await verifySubmissionLookupCodeFn({
					data: {
						challengeId: input.challengeId,
						code: input.code,
						name: args.draft.name,
						phone: args.draft.phone,
					},
				});
			} catch {
				return { ok: false as const, message: NETWORK_FAILURE };
			}
		},
		onMutate: () => args.onError(null),
		onSuccess: (result, variables) =>
			handleVerifyResult(
				result,
				Boolean(variables.autoFilled),
				args.onError,
				args.onSynced,
			),
	});
}

export function useEditSubmissionMutation(
	onEdit: ((item: LookupSubmissionItem) => Promise<string | null>) | undefined,
	onError: (message: string | null) => void,
	onDone: () => void,
) {
	const [editingId, setEditingId] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: async (item: LookupSubmissionItem) => {
			if (!onEdit) {
				return null;
			}
			try {
				return await onEdit(item);
			} catch {
				return NETWORK_FAILURE;
			}
		},
		onMutate: (item) => {
			setEditingId(item.submissionId);
			onError(null);
		},
		onSuccess: (message) => {
			setEditingId(null);
			if (message) {
				onError(message);
				return;
			}
			onDone();
		},
	});
	return {
		editingId,
		handleEdit: onEdit
			? (item: LookupSubmissionItem) => mutation.mutate(item)
			: undefined,
	};
}
