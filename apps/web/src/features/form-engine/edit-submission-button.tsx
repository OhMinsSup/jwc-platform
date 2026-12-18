import { Button } from "@jwc/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PencilLine } from "lucide-react";
import { useCallback, useState } from "react";

import { getSubmissionEditDraftFn } from "../submissions/functions";
import { seedDraft } from "./store";

const NETWORK_MESSAGE =
	"신청 내용을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

/** 저장된 신청 내역을 초안으로 불러오고 신청서 화면으로 이동하는 비동기 액션 (실패 시 오류 문장 반환) */
export function useLoadSubmissionToDraft() {
	const navigate = useNavigate();
	return useCallback(
		async (submissionId: string): Promise<string | null> => {
			try {
				const result = await getSubmissionEditDraftFn({
					data: { id: submissionId },
				});
				if (!result.ok) {
					return result.message;
				}
				const { answers, masked, slug } = result.data;
				seedDraft(slug, answers, { masked, submissionId });
				await navigate({ params: { slug }, to: "/f/$slug" });
				return null;
			} catch {
				return NETWORK_MESSAGE;
			}
		},
		[navigate],
	);
}

/**
 * 신청 내역 → 수정하기: 저장된 답(식별·전화번호는 가린 값만)을 신청서 초안으로 채운 뒤 신청서로 보낸다.
 * 다시 낼 때 이 신청 id를 함께 보내 서버가 저장된 식별값으로 같은 신청을 덮어쓴다.
 */
export function EditSubmissionButton({
	className,
	submissionId,
}: {
	className?: string;
	submissionId: string;
}) {
	const loadToDraft = useLoadSubmissionToDraft();
	const [error, setError] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: () => loadToDraft(submissionId),
		onMutate: () => setError(null),
		onSuccess: (message) => {
			if (message) {
				setError(message);
			}
		},
	});
	return (
		<div className={className}>
			<Button
				className="w-full"
				disabled={mutation.isPending}
				onClick={() => mutation.mutate()}
				size="lg"
				variant="outline"
			>
				<PencilLine aria-hidden data-icon="inline-start" />
				{mutation.isPending ? "불러오는 중…" : "신청 내용 수정하기"}
			</Button>
			{error && (
				<p className="text-destructive type-label2 mt-2" role="alert">
					{error}
				</p>
			)}
		</div>
	);
}
