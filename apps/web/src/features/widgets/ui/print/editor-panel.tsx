import { Button } from "@jwc/ui/components/button";
import { cn } from "@jwc/ui/lib/utils";
import {
	FileText,
	Images,
	LayoutGrid,
	SlidersHorizontal,
	X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { usePrintSession, usePrintState } from "./print-context";
import type { PanelName } from "./print-session";
import { revealCanvas } from "./reveal-canvas";

const PANELS: readonly {
	icon: LucideIcon;
	label: string;
	name: PanelName;
}[] = [
	{ icon: Images, label: "이미지", name: "images" },
	{ icon: LayoutGrid, label: "배치", name: "layout" },
	{ icon: FileText, label: "용지", name: "paper" },
	{ icon: SlidersHorizontal, label: "편집", name: "edit" },
];

function panelId(name: PanelName): string {
	return `print-panel-${name}`;
}

/** 작은 화면에서는 탭 줄 바로 위에 붙고, 화면 키보드가 열리면 키보드 위에 붙는다 */
const SHEET_CLASS =
	"max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-lg:z-30 max-lg:max-h-[40dvh] max-lg:flex-col max-lg:rounded-b-none max-lg:border-x-0 max-lg:border-b-0 max-lg:pr-[env(safe-area-inset-right)] max-lg:pl-[env(safe-area-inset-left)] max-lg:shadow-elev-xl max-lg:in-data-keyboard:bottom-(--keyboard-inset)";

function PanelHeader({
	description,
	id,
	title,
}: {
	description?: string;
	id: string;
	title: string;
}) {
	const session = usePrintSession();
	return (
		<div className="flex shrink-0 items-start justify-between gap-2 px-4 pt-3 lg:pt-4">
			<div className="min-w-0 space-y-0.5 max-lg:py-2">
				<h2 className="type-headline2 font-semibold" id={`${id}-title`}>
					{title}
				</h2>
				{description && (
					<p className="text-muted-foreground type-label2 line-clamp-1 wrap-anywhere">
						{description}
					</p>
				)}
			</div>
			<Button
				aria-label={`${title} 닫기`}
				className="lg:hidden"
				onClick={() => session.showPanel(null)}
				size="icon-lg"
				variant="ghost"
			>
				<X aria-hidden />
			</Button>
		</div>
	);
}

/** 설정 한 묶음. 넓은 화면에서는 카드로 늘 보이고, 작은 화면에서는 고른 탭의 것만 아래에 펼쳐진다 */
export function EditorPanel({
	children,
	description,
	name,
	title,
}: {
	children?: ReactNode;
	description?: string;
	name: PanelName;
	title: string;
}) {
	const open = usePrintState((state) => state.panel === name);
	const id = panelId(name);
	return (
		<section
			aria-labelledby={`${id}-title`}
			className={cn(
				"bg-card border-border min-w-0 rounded-2xl border",
				SHEET_CLASS,
				open ? "max-lg:flex" : "max-lg:hidden",
			)}
			id={id}
		>
			<PanelHeader description={description} id={id} title={title} />
			<div className="min-h-0 space-y-5 overscroll-contain px-4 pt-2 pb-5 max-lg:overflow-y-auto lg:pt-3">
				{children}
			</div>
		</section>
	);
}

/** 작은 화면의 아래 탭 줄. 용지를 보면서 설정을 펼치고 접는다 */
export function PanelTabs() {
	const session = usePrintSession();
	const current = usePrintState((state) => state.panel);
	return (
		<nav
			aria-label="편집 메뉴"
			className="bg-card border-rule fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] in-data-keyboard:hidden lg:hidden"
		>
			{PANELS.map(({ icon: Icon, label, name }) => (
				<button
					aria-controls={panelId(name)}
					aria-expanded={current === name}
					className="text-muted-foreground aria-expanded:text-primary focus-visible:ring-ring type-caption1 flex h-14 cursor-pointer flex-col items-center justify-center gap-1 font-medium focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
					key={name}
					onClick={() => {
						session.showPanel(current === name ? null : name);
						revealCanvas();
					}}
					type="button"
				>
					<Icon aria-hidden className="size-5" />
					{label}
				</button>
			))}
		</nav>
	);
}
