import { partClass } from "@jwc/ui/lib/utils";
import { Button as UiButton } from "@ui-sdk/react/button";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const buttonVariants = cva(
	"group/button focus-visible:ring-ring focus-visible:ring-offset-background aria-invalid:border-destructive aria-invalid:ring-destructive-halo inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 active:not-aria-[haspopup]:scale-[0.99] disabled:pointer-events-none disabled:opacity-45 aria-invalid:ring-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default:
					"bg-primary text-primary-foreground hover:bg-primary-strong active:bg-primary-heavy",
				outline:
					"border-input bg-card text-foreground hover:bg-muted active:bg-pressed aria-expanded:bg-muted aria-expanded:text-foreground",
				secondary:
					"bg-secondary text-secondary-foreground hover:bg-pressed aria-expanded:bg-pressed",
				ghost:
					"text-foreground hover:bg-muted active:bg-pressed aria-expanded:bg-muted",
				destructive:
					"bg-destructive-soft text-destructive-ink hover:bg-destructive/15 focus-visible:border-destructive/40 focus-visible:ring-destructive-halo",
				link: "text-primary underline-offset-4 hover:underline",
			},
			size: {
				default:
					"type-label1 h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
				xs: "type-caption1 h-7 gap-1 rounded-md px-2 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "type-label2 h-8 gap-1 rounded-md px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
				lg: "type-body2 h-11 gap-2 rounded-xl px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
				icon: "size-9",
				"icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3",
				"icon-sm": "size-8 rounded-md",
				"icon-lg": "size-11 rounded-xl",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

type ButtonProps = ComponentProps<typeof UiButton> &
	VariantProps<typeof buttonVariants>;

function Button({
	className,
	variant = "default",
	size = "default",
	...props
}: ButtonProps) {
	return (
		<UiButton
			className={partClass(buttonVariants({ variant, size }), className)}
			data-slot="button"
			{...props}
		/>
	);
}

export { Button, buttonVariants };
