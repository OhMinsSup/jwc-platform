import { cn } from "@jwc/ui/lib/utils";
import { renderElement } from "@ui-sdk/react/primitive";
import type { RenderProp } from "@ui-sdk/react/primitive";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const badgeVariants = cva(
	"group/badge focus-visible:border-ring focus-visible:ring-ring-halo aria-invalid:border-destructive aria-invalid:ring-destructive-halo type-caption1 inline-flex h-5.5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-2 py-0.5 font-semibold whitespace-nowrap transition-colors focus-visible:ring-3 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
	{
		variants: {
			variant: {
				default: "bg-primary-subtle text-info-ink [a]:hover:bg-info-soft",
				secondary: "bg-secondary text-muted-foreground [a]:hover:bg-pressed",
				destructive:
					"bg-destructive-soft text-destructive-ink focus-visible:ring-destructive-halo [a]:hover:bg-destructive/20",
				outline: "border-border bg-card text-foreground [a]:hover:bg-muted",
				ghost: "hover:bg-muted text-muted-foreground",
				link: "text-primary underline-offset-4 hover:underline",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

type BadgeProps = ComponentProps<"span"> &
	VariantProps<typeof badgeVariants> & {
		render?: RenderProp<{ variant: string }>;
	};

function Badge({
	className,
	variant = "default",
	render,
	...props
}: BadgeProps) {
	const resolved = variant ?? "default";
	return renderElement(
		"span",
		{
			...props,
			className: cn(badgeVariants({ variant: resolved }), className),
			"data-slot": "badge",
		},
		render,
		{ variant: resolved },
	);
}

export { Badge, badgeVariants };
