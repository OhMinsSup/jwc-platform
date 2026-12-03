import { buttonVariants } from "@jwc/ui/components/button";
import { POPOVER_SHEET_CLASS } from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	CalendarDay,
	CalendarGrid,
	CalendarHeading,
	CalendarNext,
	CalendarPrevious,
	CalendarWeekday,
	CalendarWeekdays,
	CalendarWeeks,
	DatePicker as UiDatePicker,
	DatePickerClear as UiDatePickerClear,
	DatePickerContent as UiDatePickerContent,
	DatePickerTrigger as UiDatePickerTrigger,
} from "@ui-sdk/react/date-picker";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const CONTENT_CLASS = cn(
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover text-popover-foreground border-border shadow-elev-lg data-closed:animate-out data-open:animate-in z-50 w-auto origin-(--transform-origin) rounded-2xl border p-3.5 duration-100 outline-none",
	POPOVER_SHEET_CLASS,
	"data-sheet:p-4",
);

const DAY_CLASS =
	"hover:bg-muted hover:text-foreground focus-visible:ring-ring-halo data-selected:bg-primary data-selected:text-primary-foreground data-selected:hover:bg-primary-strong data-today:bg-primary-subtle data-today:text-primary data-today:font-semibold data-outside:text-faint-foreground/60 data-disabled:pointer-events-none data-disabled:opacity-40 type-label1 inline-flex size-(--cell-size,2.25rem) cursor-pointer items-center justify-center rounded-lg text-center font-normal tabular-nums transition-colors outline-none select-none focus-visible:ring-3 data-sheet:size-10";

const NAV_CLASS = cn(
	buttonVariants({ variant: "ghost", size: "icon-sm" }),
	"size-8",
);

function DatePickerRoot({
	presentation = "auto",
	locale = "ko-KR",
	...props
}: ComponentProps<typeof UiDatePicker>) {
	return (
		<UiDatePicker
			data-slot="date-picker"
			locale={locale}
			presentation={presentation}
			{...props}
		/>
	);
}

function DatePickerTrigger({
	className,
	...props
}: ComponentProps<typeof UiDatePickerTrigger>) {
	return (
		<UiDatePickerTrigger
			className={partClass(buttonVariants({ variant: "outline" }), className)}
			data-slot="date-picker-trigger"
			{...props}
		/>
	);
}

function DatePickerClear({
	className,
	...props
}: ComponentProps<typeof UiDatePickerClear>) {
	return (
		<UiDatePickerClear
			className={partClass(
				cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full"),
				className,
			)}
			data-slot="date-picker-clear"
			{...props}
		/>
	);
}

function DatePickerCalendar({ className }: { className?: string }) {
	return (
		<div className={cn("mx-auto w-fit", className)}>
			<div className="mb-2 flex items-center justify-between gap-2">
				<CalendarPrevious aria-label="이전 달" className={NAV_CLASS}>
					<ChevronLeftIcon aria-hidden className="size-4" />
				</CalendarPrevious>
				<CalendarHeading className="type-label1 font-semibold" />
				<CalendarNext aria-label="다음 달" className={NAV_CLASS}>
					<ChevronRightIcon aria-hidden className="size-4" />
				</CalendarNext>
			</div>
			<CalendarGrid className="border-collapse">
				<CalendarWeekdays className="mb-1 flex">
					{(index) => (
						<CalendarWeekday
							className="text-faint-foreground type-caption1 inline-flex size-(--cell-size,2.25rem) items-center justify-center font-medium"
							index={index}
							key={index}
						/>
					)}
				</CalendarWeekdays>
				<CalendarWeeks className="flex flex-col gap-1">
					{(cell) => (
						<CalendarDay
							className={DAY_CLASS}
							key={cell.date}
							value={cell.date}
						/>
					)}
				</CalendarWeeks>
			</CalendarGrid>
		</div>
	);
}

function DatePickerContent({
	className,
	align = "start",
	side = "bottom",
	sideOffset = 4,
	calendarClassName,
	children,
	...props
}: Omit<ComponentProps<typeof UiDatePickerContent>, "children"> & {
	calendarClassName?: string;
	children?: ReactNode;
}) {
	return (
		<UiDatePickerContent
			align={align}
			aria-label="날짜 선택"
			className={partClass(CONTENT_CLASS, className)}
			data-slot="date-picker-content"
			side={side}
			sideOffset={sideOffset}
			{...props}
		>
			<DatePickerCalendar className={calendarClassName} />
			{children}
		</UiDatePickerContent>
	);
}

export {
	DatePickerClear,
	DatePickerContent,
	DatePickerRoot,
	DatePickerTrigger,
};
