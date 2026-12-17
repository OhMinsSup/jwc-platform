import { Button } from "@jwc/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PencilLine } from "lucide-react";
import { useState } from "react";

import { seedDraft } from "../../form-engine/store";
import { getSubmissionEditDraftFn } from "../functions";

const NETWORK_MESSAGE =
	"신청 내용을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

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
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: () => getSubmissionEditDraftFn({ data: { id: submissionId } }),
		onMutate: () => setError(null),
		onSuccess: async (result) => {
			if (!result.ok) {
				setError(result.message);
				return;
			}
			const { answers, masked, slug } = result.data;
			seedDraft(slug, answers, { masked, submissionId });
			await navigate({ to: "/f/$slug", params: { slug } });
		},
		onError: () => setError(NETWORK_MESSAGE),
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
