import { Button } from "@jwc/ui/components/button";
import { RotateCcw } from "lucide-react";

/** 값 하나를 처음 값으로 되돌린다. 이미 처음 값이면 자리만 두고 보이지 않는다 */
export function ResetButton({
	changed,
	label,
	onReset,
}: {
	changed: boolean;
	/** 되돌릴 값의 이름 */
	label: string;
	onReset: () => void;
}) {
	return (
		<Button
			aria-label={`${label} 초기화`}
			className="text-muted-foreground relative -my-1 after:absolute after:-inset-2 disabled:opacity-0"
			disabled={!changed}
			onClick={onReset}
			size="icon-xs"
			title={`${label} 초기화`}
			variant="ghost"
		>
			<RotateCcw aria-hidden />
		</Button>
	);
}
