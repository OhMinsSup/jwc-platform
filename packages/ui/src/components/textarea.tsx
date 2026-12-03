import { partClass } from "@jwc/ui/lib/utils";
import { Textarea as UiTextarea } from "@ui-sdk/react/textarea";
import type { ComponentProps } from "react";

const TEXTAREA_CLASS =
	"border-input bg-card text-foreground hover:border-border-strong placeholder:text-faint-foreground focus-visible:border-ring focus-visible:ring-ring-halo disabled:bg-raised aria-invalid:border-destructive aria-invalid:ring-destructive-halo flex field-sizing-content min-h-20 w-full rounded-xl border px-3 py-2.5 text-base transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 md:type-label1";

function Textarea({ className, ...props }: ComponentProps<typeof UiTextarea>) {
	return (
		<UiTextarea
			className={partClass(TEXTAREA_CLASS, className)}
			data-slot="textarea"
			{...props}
		/>
	);
}

export { Textarea };
