import { partClass } from "@jwc/ui/lib/utils";
import {
	Radio as UiRadio,
	RadioGroup as UiRadioGroup,
	RadioIndicator as UiRadioIndicator,
} from "@ui-sdk/react/radio";
import type { ComponentProps } from "react";

const RADIO_ITEM_CLASS =
	"group/radio-group-item peer border-input bg-card hover:border-border-strong focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-offset-background aria-invalid:border-destructive aria-invalid:ring-destructive-halo aria-invalid:aria-checked:border-primary data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground relative flex aspect-square size-[18px] shrink-0 rounded-full border transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:ring-3";

function RadioGroup<T extends string = string>({
	className,
	...props
}: ComponentProps<typeof UiRadioGroup<T>>) {
	return (
		<UiRadioGroup
			className={partClass("grid w-full gap-2", className)}
			data-slot="radio-group"
			{...props}
		/>
	);
}

function RadioGroupItem({
	className,
	...props
}: ComponentProps<typeof UiRadio>) {
	return (
		<UiRadio
			className={partClass(RADIO_ITEM_CLASS, className)}
			data-slot="radio-group-item"
			{...props}
		>
			<UiRadioIndicator
				className="flex size-4 items-center justify-center"
				data-slot="radio-group-indicator"
			>
				<span className="bg-primary-foreground absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" />
			</UiRadioIndicator>
		</UiRadio>
	);
}

/** 카드/칩 형태의 커스텀 라디오 옵션 (role="radio" + 화살표 이동 제공) */
function RadioOption({ className, ...props }: ComponentProps<typeof UiRadio>) {
	return (
		<UiRadio
			className={partClass("", className)}
			data-slot="radio-option"
			{...props}
		/>
	);
}

export { RadioGroup, RadioGroupItem, RadioOption };
