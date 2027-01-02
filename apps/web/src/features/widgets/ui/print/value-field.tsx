import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { stepScale } from "./step-scale";

interface ValueFieldProps {
	/** 소수를 받지 않는 값 (칸 수) */
	integer?: boolean;
	label: string;
	max: number;
	min: number;
	/** stepping: 화살표나 − + 버튼으로 이어서 바꾸는 중 (한 번에 되돌릴 수 있게 묶는다) */
	onChange: (value: number, stepping: boolean) => void;
	/** 화살표나 버튼 한 번에 바뀌는 값 */
	step: number;
	unit: string;
	/** 여러 값이 섞여 있으면 null */
	value: number | null;
}

const MAX_DECIMALS = 2;
const DIRECTIONS: Partial<Record<string, number>> = {
	ArrowDown: -1,
	ArrowUp: 1,
};

function rounded(value: number): number {
	return Number(value.toFixed(MAX_DECIMALS));
}

/**
 * 입력하는 동안은 글자(draft)만 바뀌고 Enter나 포커스 이동에서 한 번 적용한다.
 * 범위를 벗어나면 가까운 끝 값으로, 숫자가 아니면 원래 값으로 돌아간다.
 */
function useValueDraft(props: ValueFieldProps) {
	const { integer = false, max, min, onChange, step, value } = props;
	const [draft, setDraft] = useState<string | null>(null);
	const shown = value === null ? "" : String(rounded(value));

	const apply = (next: number, stepping: boolean) => {
		const exact = integer ? Math.round(next) : next;
		const limited = rounded(Math.min(max, Math.max(min, exact)));
		if (String(limited) !== shown) {
			onChange(limited, stepping);
		}
	};
	/** 입력하던 숫자. 숫자가 아니면 지금 값 */
	const typed = () => {
		const number = Number(draft);
		return draft !== null && draft.trim() !== "" && Number.isFinite(number)
			? number
			: value;
	};
	const commit = () => {
		const next = typed();
		if (draft !== null && next !== null) {
			apply(next, false);
		}
		setDraft(null);
	};
	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		const direction = DIRECTIONS[event.key];
		if (draft !== null && (event.metaKey || event.ctrlKey)) {
			// 입력하던 글자의 되돌리기는 브라우저가 맡는다. 편집기의 되돌리기로 넘어가지 않게 한다
			event.stopPropagation();
		} else if (direction !== undefined) {
			event.preventDefault();
			const current = Number(event.currentTarget.value);
			setDraft(null);
			if (Number.isFinite(current)) {
				apply(current + direction * step * stepScale(event), true);
			}
		} else if (event.key === "Enter") {
			commit();
		} else if (event.key === "Escape") {
			setDraft(null);
		}
	};
	const stepBy = (direction: number) => {
		setDraft(null);
		apply((typed() ?? min) + direction * step, true);
	};
	return { commit, handleKeyDown, setDraft, stepBy, text: draft ?? shown };
}

const STEPPERS = {
	down: { direction: -1, icon: Minus, verb: "줄이기" },
	up: { direction: 1, icon: Plus, verb: "늘리기" },
} as const;

/** 방향키가 없는 손가락용 버튼 */
function Stepper({
	label,
	onStep,
	to,
}: {
	label: string;
	onStep: (direction: number) => void;
	to: keyof typeof STEPPERS;
}) {
	const { direction, icon: Icon, verb } = STEPPERS[to];
	return (
		<Button
			aria-label={`${label} ${verb}`}
			className="hidden size-11 shrink-0 pointer-coarse:inline-flex"
			onClick={() => onStep(direction)}
			// 입력칸의 포커스를 가져오면 화면 키보드가 닫히며 버튼이 손가락 밑에서 달아난다
			onMouseDown={(event) => event.preventDefault()}
			size="icon"
			variant="ghost"
		>
			<Icon aria-hidden />
		</Button>
	);
}

/** 단위가 붙은 숫자 입력 */
export function ValueField(props: ValueFieldProps) {
	const { label, unit, value } = props;
	const id = useId();
	const { commit, handleKeyDown, setDraft, stepBy, text } =
		useValueDraft(props);
	return (
		<div className="min-w-0 space-y-1">
			<Label className="type-label2" htmlFor={id}>
				{label}
			</Label>
			<div className="flex items-center">
				<Stepper label={label} onStep={stepBy} to="down" />
				<div className="relative min-w-0 flex-1">
					<Input
						autoComplete="off"
						className="h-9 pr-9 tabular-nums pointer-coarse:h-11 pointer-coarse:pr-7 pointer-coarse:pl-2"
						id={id}
						inputMode="decimal"
						onBlur={commit}
						onChange={(event) => setDraft(event.target.value)}
						onFocus={(event) => event.target.select()}
						onKeyDown={handleKeyDown}
						placeholder={value === null ? "섞임" : undefined}
						value={text}
					/>
					<span
						aria-hidden
						className="text-muted-foreground type-label2 pointer-events-none absolute inset-y-0 right-3 flex items-center pointer-coarse:right-2"
					>
						{unit}
					</span>
				</div>
				<Stepper label={label} onStep={stepBy} to="up" />
			</div>
		</div>
	);
}

/** 숫자 칸을 둘씩 놓는다. 버튼이 붙는 손가락 화면이 좁으면 숫자가 잘리지 않게 한 줄에 하나씩 놓는다 */
export function ValueGrid({ children }: { children: ReactNode }) {
	return (
		<div className="grid grid-cols-2 gap-3 pointer-coarse:max-[23rem]:grid-cols-1">
			{children}
		</div>
	);
}
