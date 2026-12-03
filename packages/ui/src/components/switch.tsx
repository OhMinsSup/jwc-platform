import { partClass } from "@jwc/ui/lib/utils";
import {
	Switch as UiSwitch,
	SwitchThumb as UiSwitchThumb,
} from "@ui-sdk/react/switch";
import type { ComponentProps } from "react";

const SWITCH_CLASS =
	"peer group/switch focus-visible:border-ring focus-visible:ring-ring-halo aria-invalid:border-destructive aria-invalid:ring-destructive-halo data-checked:bg-primary data-unchecked:bg-pressed relative inline-flex shrink-0 items-center rounded-full border-2 border-transparent transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 aria-invalid:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-45 data-[size=default]:h-5 data-[size=default]:w-9 data-[size=sm]:h-4 data-[size=sm]:w-7";

const THUMB_CLASS =
	"shadow-elev-xs pointer-events-none block rounded-full bg-white ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-4 group-data-[size=sm]/switch:data-checked:translate-x-3 group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0";

function Switch({
	className,
	size = "default",
	...props
}: ComponentProps<typeof UiSwitch> & {
	size?: "sm" | "default";
}) {
	return (
		<UiSwitch
			className={partClass(SWITCH_CLASS, className)}
			data-size={size}
			data-slot="switch"
			{...props}
		>
			<UiSwitchThumb className={THUMB_CLASS} data-slot="switch-thumb" />
		</UiSwitch>
	);
}

export { Switch };
