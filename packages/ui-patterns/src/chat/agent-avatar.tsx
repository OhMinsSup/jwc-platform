import type { ConversationProgress } from "@jwc/form-core/logic/conversation";
import { ProgressRing } from "@jwc/ui/components/progress";
import { cn } from "@jwc/ui/lib/utils";

type AvatarSize = "sm" | "md" | "lg";
type AvatarMood = "idle" | "listening" | "done";

const SIZE_CLASSES: Record<AvatarSize, string> = {
	sm: "size-7",
	md: "size-8",
	lg: "size-12",
};

const RING_SIZE_CLASSES: Record<AvatarSize, { inner: string; outer: string }> =
	{
		sm: { outer: "size-8.5", inner: "size-6" },
		md: { outer: "size-9.5", inner: "size-7" },
		lg: { outer: "size-14", inner: "size-11" },
	};

function AvatarEyes({ mood }: { mood: AvatarMood }) {
	if (mood === "done") {
		return (
			<>
				<path
					d="M10.5 18.5c1.1-1.9 3.9-1.9 5 0"
					stroke="currentColor"
					strokeLinecap="round"
					strokeWidth="2.6"
				/>
				<path
					d="M20.5 18.5c1.1-1.9 3.9-1.9 5 0"
					stroke="currentColor"
					strokeLinecap="round"
					strokeWidth="2.6"
				/>
			</>
		);
	}
	return (
		<>
			<rect
				className="ob-avatar-eye"
				fill="currentColor"
				height="7.5"
				rx="2.3"
				width="4.6"
				x="10.8"
				y="13.5"
			/>
			<rect
				className="ob-avatar-eye"
				fill="currentColor"
				height="7.5"
				rx="2.3"
				width="4.6"
				x="20.6"
				y="13.5"
			/>
		</>
	);
}

function AvatarCore({
	className,
	mood,
}: {
	className?: string;
	mood: AvatarMood;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn("ob-avatar", className)}
			data-mood={mood}
		>
			<svg className="size-full" fill="none" viewBox="0 0 36 36">
				<AvatarEyes mood={mood} />
			</svg>
		</span>
	);
}

/**
 * 에이전트 캐릭터 아바타.
 * progress가 전달되면 아바타 둘레에 원형 진행 링(ProgressRing)과 상태 점을 함께 표시한다.
 */
export function AgentAvatar({
	size = "sm",
	mood = "idle",
	progress,
	progressLabel,
	className,
}: {
	size?: AvatarSize;
	mood?: AvatarMood;
	progress?: ConversationProgress;
	progressLabel?: string;
	className?: string;
}) {
	if (!progress) {
		return (
			<AvatarCore className={cn(SIZE_CLASSES[size], className)} mood={mood} />
		);
	}
	const ringSize = RING_SIZE_CLASSES[size];
	return (
		<ProgressRing
			ariaLabel={progressLabel}
			className={cn("ob-avatar-ring shrink-0", ringSize.outer, className)}
			max={progress.total}
			value={progress.completed}
		>
			<AvatarCore className={ringSize.inner} mood={mood} />
			{mood !== "idle" && (
				<span
					aria-hidden="true"
					className="ob-avatar-status"
					data-mood={mood}
				/>
			)}
		</ProgressRing>
	);
}

/** 에이전트가 응답을 작성·전송 중일 때 말풍선 안에서 튀어 오르는 ... 타이핑 표시기 */
export function TypingDots({ live = false }: { live?: boolean }) {
	return (
		<span
			aria-hidden="true"
			className="ob-typing-dots"
			data-live={live ? "true" : undefined}
		>
			<span className="ob-typing-dot" />
			<span className="ob-typing-dot" />
			<span className="ob-typing-dot" />
		</span>
	);
}
