import { Label } from "@jwc/ui/components/label";
import {
	NumberInput,
	NumberInputControl,
	NumberInputDecrement,
	NumberInputGroup,
	NumberInputIncrement,
} from "@jwc/ui/components/number-input";
import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { flushSync } from "react-dom";

import { ResetButton } from "./reset-button";

interface ValueFieldProps {
	/** 처음 값. 주면 그 값과 다를 때 초기화 버튼이 나온다 */
	initial?: number;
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

type ValueChange = NonNullable<
	ComponentProps<typeof NumberInput>["onValueChange"]
>;

/** 직접 넣는 숫자는 이 단위까지 그대로 받는다 */
const TYPED_STEP = 0.01;
const FORMAT = { maximumFractionDigits: 2, useGrouping: false } as const;
const STEP_KEYS = new Set(["ArrowDown", "ArrowUp", "PageDown", "PageUp"]);

/**
 * NumberInput은 넣은 숫자를 step에 맞춰 반올림한다. 입력하는 동안만 step을 잘게 해 소수를 지키고,
 * 버튼이나 화살표를 쓰는 순간 원래 step으로 돌아간다. 입력한 값은 Enter나 포커스 이동에서 한 번 적용한다.
 */
function useTypedValue({ integer = false, onChange, step }: ValueFieldProps) {
	const [typing, setTyping] = useState(false);
	const handleValueChange: ValueChange = (next, details) => {
		if (details.reason === "input-change") {
			setTyping(true);
		} else if (next === null) {
			details.cancel();
		} else {
			onChange(next, details.reason !== "input-commit");
		}
	};
	const endTyping = () => {
		if (typing) {
			flushSync(() => setTyping(false));
		}
	};
	return {
		handleStepStart: endTyping,
		handleBlur: () => setTyping(false),
		handleKeyDown: (event: KeyboardEvent) => {
			if (STEP_KEYS.has(event.key)) {
				endTyping();
			} else if (typing && (event.metaKey || event.ctrlKey)) {
				// 입력하던 글자의 되돌리기는 브라우저가 맡는다. 편집기의 되돌리기로 넘어가지 않게 한다
				event.nativeEvent.stopPropagation();
			}
		},
		handleValueChange,
		step: typing && !integer ? TYPED_STEP : step,
	};
}

/** 이름과, 처음 값에서 바뀌었을 때만 보이는 초기화 버튼 */
function FieldLabel({
	id,
	initial,
	label,
	onChange,
	value,
}: ValueFieldProps & { id: string }) {
	return (
		<div className="flex h-5 items-center justify-between">
			<Label className="type-label2" htmlFor={id}>
				{label}
			</Label>
			{initial !== undefined && (
				<ResetButton
					changed={value !== initial}
					label={label}
					onReset={() => onChange(initial, false)}
				/>
			)}
		</div>
	);
}

/** 단위가 붙은 숫자 입력 */
export function ValueField(props: ValueFieldProps) {
	const { label, max, min, unit, value } = props;
	const id = useId();
	const typed = useTypedValue(props);
	return (
		<div className="min-w-0 space-y-1">
			<FieldLabel {...props} id={id} />
			<NumberInput
				format={FORMAT}
				max={max}
				min={min}
				onKeyDownCapture={typed.handleKeyDown}
				onValueChange={typed.handleValueChange}
				step={typed.step}
				value={value}
			>
				<NumberInputGroup>
					<NumberInputDecrement
						aria-label={`${label} 줄이기`}
						onPointerDownCapture={typed.handleStepStart}
					>
						<Minus aria-hidden />
					</NumberInputDecrement>
					<NumberInputControl
						id={id}
						onBlur={typed.handleBlur}
						onFocus={(event) => event.target.select()}
						placeholder={value === null ? "섞임" : undefined}
						unit={unit}
					/>
					<NumberInputIncrement
						aria-label={`${label} 늘리기`}
						onPointerDownCapture={typed.handleStepStart}
					>
						<Plus aria-hidden />
					</NumberInputIncrement>
				</NumberInputGroup>
			</NumberInput>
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
