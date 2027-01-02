import {
	FileText,
	Images,
	LayoutGrid,
	SlidersHorizontal,
	UnfoldHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";

import { LayoutPanel } from "./layout-panel";
import { Library } from "./library";
import { MarginPanel } from "./margin-panel";
import { PaperPanel } from "./paper-panel";
import type { PanelName } from "./print-session";
import { SlotPanel } from "./slot-panel";

interface PanelEntry {
	icon: LucideIcon;
	label: string;
	name: PanelName;
	Panel: ComponentType;
}

export const PANELS: readonly PanelEntry[] = [
	{ icon: Images, label: "이미지", name: "images", Panel: Library },
	{ icon: LayoutGrid, label: "배치", name: "layout", Panel: LayoutPanel },
	{ icon: UnfoldHorizontal, label: "여백", name: "margin", Panel: MarginPanel },
	{ icon: FileText, label: "용지", name: "paper", Panel: PaperPanel },
	{ icon: SlidersHorizontal, label: "편집", name: "edit", Panel: SlotPanel },
];
