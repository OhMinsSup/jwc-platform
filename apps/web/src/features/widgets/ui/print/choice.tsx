import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import type { ReactNode } from "react";

/** 이름·컨트롤·도움말 한 줄. 화면 낭독기는 이름을 컨트롤의 aria-label로 읽는다 */
export function Option({
	children,
	hint,
	label,
}: {
	children: ReactNode;
	hint?: string;
	label: string;
}) {
	return (
		<div className="space-y-1.5">
			<p aria-hidden className="type-label2 font-medium">
				{label}
			</p>
			{children}
			{hint && (
				<p className="text-muted-foreground type-caption1 text-pretty">
					{hint}
				</p>
			)}
		</div>
	);
}

/** 폭을 고르게 나눈 선택 줄. 섞여 있어 고른 것이 없으면 value는 null */
export function Choice<V extends string>({
	choices,
	hint,
	label,
	onChange,
	value,
}: {
	choices: readonly { label: string; value: V }[];
	hint?: string;
	label: string;
	onChange: (value: V) => void;
	value: V | null;
}) {
	return (
		<Option hint={hint} label={label}>
			<SegmentedControl
				className="flex w-full *:flex-1 pointer-coarse:*:h-11"
				label={label}
				onChange={onChange}
				segments={choices}
				value={value}
			/>
		</Option>
	);
}
