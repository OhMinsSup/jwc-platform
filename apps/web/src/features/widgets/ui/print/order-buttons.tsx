import { Button } from "@jwc/ui/components/button";
import { ChevronDown, ChevronUp } from "lucide-react";

const STEPS = [
	{ by: -1, icon: ChevronUp, label: "앞으로" },
	{ by: 1, icon: ChevronDown, label: "뒤로" },
] as const;

/** 목록에서 한 칸씩 앞뒤로 옮기는 버튼 한 쌍 */
export function OrderButtons({
	index,
	name,
	onMove,
	total,
}: {
	index: number;
	name: string;
	onMove: (to: number) => void;
	total: number;
}) {
	return STEPS.map(({ by, icon: Icon, label }) => (
		<Button
			aria-label={`${name} ${label}`}
			className="pointer-coarse:size-11"
			disabled={index + by < 0 || index + by >= total}
			key={label}
			onClick={() => onMove(index + by)}
			size="icon-xs"
			variant="ghost"
		>
			<Icon aria-hidden />
		</Button>
	));
}
