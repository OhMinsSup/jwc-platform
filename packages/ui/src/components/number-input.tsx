import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	NumberInput as UiNumberInput,
	NumberInputControl as UiNumberInputControl,
	NumberInputDecrement as UiNumberInputDecrement,
	NumberInputGroup as UiNumberInputGroup,
	NumberInputIncrement as UiNumberInputIncrement,
} from "@ui-sdk/react/number-input";
import type { ComponentProps, MouseEvent } from "react";

/** 손가락 화면에서만 보인다. 마우스와 키보드는 입력칸의 화살표 키로 같은 일을 한다 */
const STEPPER_CLASS =
	"hidden size-11 shrink-0 touch-manipulation pointer-coarse:inline-flex";

/** 입력칸의 포커스를 가져오면 화면 키보드가 닫히며 버튼이 손가락 밑에서 달아난다 */
function keepFocus(event: MouseEvent): void {
	event.preventDefault();
}

function NumberInput(props: ComponentProps<typeof UiNumberInput>) {
	return <UiNumberInput data-slot="number-input" {...props} />;
}

function NumberInputGroup({
	className,
	...props
}: ComponentProps<typeof UiNumberInputGroup>) {
	return (
		<UiNumberInputGroup
			className={partClass("flex items-center", className)}
			data-slot="number-input-group"
			{...props}
		/>
	);
}

function NumberInputControl({
	className,
	unit,
	...props
}: Omit<ComponentProps<typeof UiNumberInputControl>, "className"> & {
	className?: string;
	/** 숫자 뒤에 붙는 단위 */
	unit?: string;
}) {
	return (
		<div className="relative min-w-0 flex-1">
			<UiNumberInputControl
				data-slot="number-input-control"
				render={
					<Input
						className={cn(
							"h-9 tabular-nums pointer-coarse:h-11 pointer-coarse:px-2",
							unit && "pr-9 pointer-coarse:pr-7",
							className,
						)}
					/>
				}
				{...props}
			/>
			{unit && (
				<span
					aria-hidden
					className="text-muted-foreground type-label2 pointer-events-none absolute inset-y-0 right-3 flex items-center pointer-coarse:right-2"
				>
					{unit}
				</span>
			)}
		</div>
	);
}

function NumberInputDecrement(
	props: ComponentProps<typeof UiNumberInputDecrement>,
) {
	return (
		<UiNumberInputDecrement
			data-slot="number-input-decrement"
			onMouseDown={keepFocus}
			render={<Button className={STEPPER_CLASS} size="icon" variant="ghost" />}
			{...props}
		/>
	);
}

function NumberInputIncrement(
	props: ComponentProps<typeof UiNumberInputIncrement>,
) {
	return (
		<UiNumberInputIncrement
			data-slot="number-input-increment"
			onMouseDown={keepFocus}
			render={<Button className={STEPPER_CLASS} size="icon" variant="ghost" />}
			{...props}
		/>
	);
}

export {
	NumberInput,
	NumberInputControl,
	NumberInputDecrement,
	NumberInputGroup,
	NumberInputIncrement,
};
