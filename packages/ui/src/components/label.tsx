import { partClass } from "@jwc/ui/lib/utils";
import { Label as UiLabel } from "@ui-sdk/react/label";
import type { ComponentProps } from "react";

const LABEL_CLASS =
	"type-label1 flex items-center gap-2 font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-45 peer-disabled:cursor-not-allowed peer-disabled:opacity-45";

function Label({ className, ...props }: ComponentProps<typeof UiLabel>) {
	return (
		<UiLabel
			className={partClass(LABEL_CLASS, className)}
			data-slot="label"
			{...props}
		/>
	);
}

export { Label };
