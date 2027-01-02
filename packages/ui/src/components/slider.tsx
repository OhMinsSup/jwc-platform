import { partClass } from "@jwc/ui/lib/utils";
import {
	Slider as UiSlider,
	SliderControl as UiSliderControl,
	SliderIndicator as UiSliderIndicator,
	SliderThumb as UiSliderThumb,
	SliderTrack as UiSliderTrack,
} from "@ui-sdk/react/slider";
import type { ComponentProps } from "react";

const THUMB_CLASS =
	"border-primary bg-card shadow-elev-sm has-[:focus-visible]:ring-ring-halo size-5 rounded-full border-2 transition-shadow has-[:focus-visible]:ring-3 pointer-coarse:size-6";

/** 값 하나를 고르는 막대. 이름은 손잡이가 읽는다 */
function Slider({
	className,
	label,
	...props
}: Omit<ComponentProps<typeof UiSlider<number>>, "children"> & {
	label: string;
}) {
	return (
		<UiSlider
			className={partClass("min-w-0", className)}
			data-slot="slider"
			{...props}
		>
			<UiSliderControl
				className="flex h-9 w-full cursor-pointer touch-none items-center px-2.5 pointer-coarse:h-11 pointer-coarse:px-3"
				data-slot="slider-control"
			>
				<UiSliderTrack
					className="bg-pressed relative h-1.5 w-full rounded-full"
					data-slot="slider-track"
				>
					<UiSliderIndicator
						className="bg-primary h-full rounded-full"
						data-slot="slider-indicator"
					/>
					<UiSliderThumb
						aria-label={label}
						className={THUMB_CLASS}
						data-slot="slider-thumb"
					/>
				</UiSliderTrack>
			</UiSliderControl>
		</UiSlider>
	);
}

export { Slider };
