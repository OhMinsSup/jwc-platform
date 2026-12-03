import { partClass } from "@jwc/ui/lib/utils";
import {
	Checkbox as UiCheckbox,
	CheckboxIndicator as UiCheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { CheckIcon } from "lucide-react";
import type { ComponentProps } from "react";

const CHECKBOX_CLASS =
	"peer border-input bg-card hover:border-border-strong focus-visible:border-ring focus-visible:ring-ring-halo aria-invalid:border-destructive aria-invalid:ring-destructive-halo aria-invalid:aria-checked:border-primary data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground relative flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:ring-3";

function Checkbox({ className, ...props }: ComponentProps<typeof UiCheckbox>) {
	return (
		<UiCheckbox
			className={partClass(CHECKBOX_CLASS, className)}
			data-slot="checkbox"
			{...props}
		>
			<UiCheckboxIndicator
				className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
				data-slot="checkbox-indicator"
			>
				<CheckIcon aria-hidden />
			</UiCheckboxIndicator>
		</UiCheckbox>
	);
}

export { Checkbox };
