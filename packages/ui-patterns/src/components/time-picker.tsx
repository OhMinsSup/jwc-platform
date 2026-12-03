import { cn } from "@jwc/ui/lib/utils";

import {
	fitsHourGrid,
	hourOptions,
	minuteOptions,
	parseTime,
	timeSlots,
	toTimeString,
} from "../lib/local-date";
import type { PickerSize } from "./date-picker";
import { ChoiceSelect } from "./pickers";

const DEFAULT_STEP_MINUTES = 30;

/**
 * 접근 가능한 이름: id가 있으면 바깥 <label htmlFor>가 이름이 되므로 덮지 않는다.
 * id가 없으면(날짜·시각 선택기 안처럼) 칸 이름을 직접 붙인다.
 */
const nameWithoutLabel = (id: string | undefined, name: string) =>
	id === undefined ? name : undefined;

const TRIGGER_SIZES: Record<PickerSize, string> = {
	default: "min-w-24",
	lg: "min-w-28",
};

export interface TimePickerProps {
	className?: string;
	describedBy?: string;
	disabled?: boolean;
	id?: string;
	invalid?: boolean;
	onChange: (value: string | undefined) => void;
	size?: PickerSize;
	/** 분 간격 (정의의 stepMinutes). 1시간을 나누면 시/분 두 칸, 아니면 시각 목록 하나 */
	stepMinutes?: number;
	/** "HH:mm" (브라우저 time 입력과 같은 형식) */
	value: string | undefined;
}

/** 간격이 1시간을 나누지 않을 때: 자정부터 간격마다의 시각 목록 */
function SlotSelect(props: TimePickerProps & { step: number }) {
	const size = props.size ?? "default";
	const choices = timeSlots(props.step).map((slot) => ({
		value: slot,
		label: slot,
	}));
	return (
		<ChoiceSelect
			choices={choices}
			className={cn(TRIGGER_SIZES[size], props.className)}
			describedBy={props.describedBy}
			disabled={props.disabled}
			id={props.id}
			invalid={props.invalid}
			label={nameWithoutLabel(props.id, "시각")}
			onChange={props.onChange}
			placeholder="시각 선택"
			size={size}
			value={props.value}
		/>
	);
}

/**
 * 시각 선택기: "오전/오후 n시" + "mm분" 두 선택 (네이티브 time 입력의 브라우저별 모양 차이 대신).
 * 시만 고르면 분은 00분으로 채운다. 값은 "HH:mm".
 */
export function TimePicker(props: TimePickerProps) {
	const step = props.stepMinutes ?? DEFAULT_STEP_MINUTES;
	if (!fitsHourGrid(step)) {
		return <SlotSelect {...props} step={step} />;
	}
	const { value, onChange, id, describedBy, invalid, disabled, className } =
		props;
	const size = props.size ?? "default";
	const trigger = TRIGGER_SIZES[size];
	const time = parseTime(value);
	return (
		<div className={cn("grid grid-cols-2 gap-2", className)}>
			<ChoiceSelect
				choices={hourOptions()}
				className={trigger}
				describedBy={describedBy}
				disabled={disabled}
				id={id}
				invalid={invalid}
				label={nameWithoutLabel(id, "시")}
				onChange={(hour) =>
					onChange(toTimeString(Number(hour), time?.minute ?? 0))
				}
				placeholder="시"
				size={size}
				value={time === undefined ? undefined : String(time.hour)}
			/>
			<ChoiceSelect
				choices={minuteOptions(step)}
				className={trigger}
				disabled={disabled}
				invalid={invalid}
				label="분"
				onChange={(minute) =>
					onChange(toTimeString(time?.hour ?? 0, Number(minute)))
				}
				placeholder="분"
				size={size}
				value={time === undefined ? undefined : String(time.minute)}
			/>
		</div>
	);
}
