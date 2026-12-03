import {
	Collapsible as UiCollapsible,
	CollapsiblePanel as UiCollapsiblePanel,
	CollapsibleTrigger as UiCollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import type { ComponentProps } from "react";

function Collapsible(props: ComponentProps<typeof UiCollapsible>) {
	return <UiCollapsible data-slot="collapsible" {...props} />;
}

function CollapsibleTrigger(
	props: ComponentProps<typeof UiCollapsibleTrigger>,
) {
	return <UiCollapsibleTrigger data-slot="collapsible-trigger" {...props} />;
}

function CollapsibleContent(props: ComponentProps<typeof UiCollapsiblePanel>) {
	return <UiCollapsiblePanel data-slot="collapsible-content" {...props} />;
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
