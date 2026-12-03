import { partClass } from "@jwc/ui/lib/utils";
import { Input as UiInput } from "@ui-sdk/react/input";
import type { ComponentProps } from "react";

const INPUT_CLASS =
	"border-input bg-card text-foreground hover:border-border-strong file:text-foreground placeholder:text-faint-foreground focus-visible:border-ring focus-visible:ring-ring-halo disabled:bg-raised aria-invalid:border-destructive aria-invalid:ring-destructive-halo h-10 w-full min-w-0 rounded-xl border px-3 py-1.5 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 md:type-label1";

function Input({ className, type, ...props }: ComponentProps<typeof UiInput>) {
	return (
		<UiInput
			className={partClass(INPUT_CLASS, className)}
			data-slot="input"
			type={type}
			{...props}
		/>
	);
}

export { Input };
