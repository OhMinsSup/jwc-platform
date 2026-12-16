import {
	DatePickerClear,
	DatePickerContent,
	DatePickerRoot,
	DatePickerTrigger,
} from "@jwc/ui/components/date-picker";
import { cn } from "@jwc/ui/lib/utils";
import { CalendarDays } from "lucide-react";
import { useId } from "react";
import type { ComponentProps } from "react";

import {
	formatDateLabel,
	formatDateLabelShort,
	parseLocalDate,
} from "../lib/local-date";

/** 크기: 관리자 기본(40px, 짧은 날짜) / 공개 신청 화면(48px, 15px 글자, 긴 날짜, 큰 달력 칸) */
export const PICKER_SIZES = {
	default: "h-10 rounded-xl px-3",
	lg: "h-12 rounded-xl px-3.5 md:type-body2",
} as const;
const CALENDAR_SIZES = {
	default: "",
	lg: "[--cell-size:--spacing(10)]",
} as const;
const LABELS = { default: formatDateLabelShort, lg: formatDateLabel } as const;
export type PickerSize = keyof typeof PICKER_SIZES;

export interface DatePickerProps {
	className?: string;
	/** 값 지우기 버튼 (선택 항목에서만) */
	clearable?: boolean;
	describedBy?: string;
	id?: string;
	invalid?: boolean;
	/** 고를 수 있는 마지막 날 "YYYY-MM-DD" */
	max?: string;
	/** 고를 수 있는 첫날 "YYYY-MM-DD" */
	min?: string;
	onChange: (value: string | undefined) => void;
	placeholder?: string;
	presentation?: "auto" | "popover" | "sheet";
	size?: PickerSize;
	/** "YYYY-MM-DD" (타임존 없는 로컬 날짜 문자열) */
	value: string | undefined;
}

/**
 * 바깥 <label htmlFor>가 있으면(id) 라벨이 버튼 이름을 대신해 고른 날짜가 읽히지 않는다.
 * 그때는 날짜 텍스트를 설명으로 이어 "마감 일시, 버튼, 2026.06.25 (목)"처럼 읽히게 한다.
 */
function describedByIds(
	id: string | undefined,
	valueId: string,
	describedBy: string | undefined,
) {
	const ids = [id === undefined ? undefined : valueId, describedBy];
	return ids.filter(Boolean).join(" ") || undefined;
}

/** 입력 모양 트리거 버튼 클래스 (값이 없으면 placeholder 색) */
function triggerClass(
	hasValue: boolean,
	size: PickerSize,
	className: string | undefined,
) {
	return cn(
		"bg-card w-full justify-start gap-2 font-normal",
		!hasValue && "text-faint-foreground",
		PICKER_SIZES[size],
		className,
	);
}

/** 기본 영어 aria-label("Choose date")을 제거해 바깥 <label> 또는 한국어 텍스트를 이름으로 쓴다 */
function renderKoreanTrigger(slotProps: ComponentProps<"button">) {
	const { "aria-label": _englishLabel, ...rest } = slotProps;
	return <button {...rest} type="button" />;
}

function forwardSingleDate(
	next: unknown,
	onChange: (value: string | undefined) => void,
) {
	if (typeof next === "string") {
		onChange(next);
	} else if (next === null) {
		onChange(undefined);
	}
}

function ClearFooter({ show }: { show: boolean }) {
	if (!show) {
		return null;
	}
	return (
		<div className="mt-2 border-t pt-2">
			<DatePickerClear>날짜 지우기</DatePickerClear>
		</div>
	);
}

/**
 * 날짜 선택기: ui-sdk DatePicker 기반 (데스크톱 팝오버 ↔ 모바일 터치 바텀 시트).
 * 값은 타임존 없는 "YYYY-MM-DD" 문자열이라 브라우저 타임존과 무관하다. 고르면 바로 닫힌다.
 */
export function DatePicker(props: DatePickerProps) {
	const valueId = useId();
	const size = props.size ?? "default";
	const selected = parseLocalDate(props.value);
	const display = selected
		? LABELS[size](selected)
		: (props.placeholder ?? "날짜 선택");
	return (
		<DatePickerRoot
			closeOnSelect
			defaultMonth={(props.value ?? props.min)?.slice(0, 7)}
			max={props.max}
			min={props.min}
			mode="single"
			onValueChange={(next) => forwardSingleDate(next, props.onChange)}
			presentation={props.presentation ?? "auto"}
			value={props.value ?? null}
		>
			<DatePickerTrigger
				aria-describedby={describedByIds(props.id, valueId, props.describedBy)}
				aria-invalid={props.invalid}
				className={triggerClass(Boolean(selected), size, props.className)}
				id={props.id}
				render={renderKoreanTrigger}
			>
				<CalendarDays
					aria-hidden
					className="text-muted-foreground size-4 shrink-0"
				/>
				<span className="min-w-0 truncate tabular-nums" id={valueId}>
					{display}
				</span>
			</DatePickerTrigger>
			<DatePickerContent calendarClassName={CALENDAR_SIZES[size]}>
				<ClearFooter show={Boolean(props.clearable && selected)} />
			</DatePickerContent>
		</DatePickerRoot>
	);
}
