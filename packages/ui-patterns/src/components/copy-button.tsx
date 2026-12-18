import { Button } from "@jwc/ui/components/button";
import { Check, Copy } from "lucide-react";
import { useCallback, useRef, useState } from "react";

const RESET_MS = 1500;

function noopCleanup() {
	// 해제 시 별도 타이머가 없다
}

function useClipboardCopy(text: string) {
	const [copied, setCopied] = useState(false);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const bindTimerCleanup = useCallback((node: HTMLSpanElement | null) => {
		if (!node) {
			return noopCleanup;
		}
		return () => {
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
				timerRef.current = null;
			}
		};
	}, []);
	const copy = async () => {
		// http(비보안) 환경에는 clipboard API가 없다 (DOM 타입은 항상 있다고 선언하므로 넓혀서 검사)
		const clipboard: Clipboard | undefined = navigator.clipboard;
		if (clipboard === undefined) {
			return;
		}
		try {
			await clipboard.writeText(text);
			setCopied(true);
			if (timerRef.current !== null) {
				clearTimeout(timerRef.current);
			}
			timerRef.current = setTimeout(() => {
				timerRef.current = null;
				setCopied(false);
			}, RESET_MS);
		} catch (error) {
			// 권한 거부(NotAllowedError)만 처리. 나머지는 버그이므로 그대로 던진다
			if (!(error instanceof DOMException)) {
				throw error;
			}
		}
	};
	return { copied, copy, bindTimerCleanup };
}

/**
 * 클립보드 복사. 성공 여부를 아이콘·라벨과 스크린리더 문구로 알린다.
 * React 19 ref cleanup 함수로 별도 useEffect 없이 언마운트 시 타이머를 정리한다.
 */
export function CopyButton({
	text,
	label,
	showLabel = false,
}: {
	label: string;
	showLabel?: boolean;
	text: string;
}) {
	const { copied, copy, bindTimerCleanup } = useClipboardCopy(text);
	const Icon = copied ? Check : Copy;
	return (
		<span className="inline-flex items-center">
			<Button
				aria-label={label}
				className={
					showLabel
						? "type-caption1 relative z-10 h-8 shrink-0 gap-1 rounded-full px-3 font-medium"
						: "relative z-10 h-7 w-7"
				}
				onClick={copy}
				size={showLabel ? "xs" : "icon"}
				title={label}
				type="button"
				variant={showLabel ? "outline" : "ghost"}
			>
				<Icon
					aria-hidden
					className={copied ? "text-success-ink h-3.5 w-3.5" : "h-3.5 w-3.5"}
				/>
				{showLabel && <span>{copied ? "복사됨" : "복사"}</span>}
			</Button>
			<span aria-live="polite" className="sr-only" ref={bindTimerCleanup}>
				{copied ? "복사했습니다" : ""}
			</span>
		</span>
	);
}
