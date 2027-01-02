import {
	Drawer,
	DrawerContent,
	DrawerTrigger,
} from "@jwc/ui/components/drawer";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@jwc/ui/components/tabs";
import { useState } from "react";

import { PANELS } from "./panels";
import { usePrintSession, usePrintState } from "./print-context";
import type { PanelName } from "./print-session";

/** 시트가 덮은 만큼 용지를 더 넘길 수 있게 하는 자리. SHEET_CLASS의 높이와 같다 */
export const SHEET_SPACE_CLASS =
	"max-lg:scroll-pb-[calc(50dvh-3.5rem)] max-lg:pb-[calc(50dvh-3.5rem)]";

/** 화면 키보드가 열리면 보이는 높이의 대부분을 써서 입력 중인 칸이 가려지지 않게 한다 */
const SHEET_CLASS =
	"bg-card data-[side=bottom]:max-h-[50dvh] gap-0 in-data-keyboard:data-[side=bottom]:max-h-[calc(var(--visual-viewport-height)*0.75)] cramped:data-[side=bottom]:max-h-(--visual-viewport-height)";

const BAR_CLASS =
	"bg-card border-rule grid w-full shrink-0 grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] in-data-keyboard:hidden";

const TAB_CLASS =
	"text-muted-foreground aria-selected:text-primary focus-visible:ring-ring type-caption1 flex h-14 cursor-pointer flex-col items-center justify-center gap-1 font-medium focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset";

/** 작은 화면의 설정. 아래 줄을 누르면 시트가 올라오고, 그동안에도 뒤의 용지를 만질 수 있다 */
export function PanelSheet() {
	const session = usePrintSession();
	const panel = usePrintState((state) => state.panel);
	// 닫히는 동안에는 마지막으로 보인 설정을 그대로 둔다
	const [shown, setShown] = useState<PanelName>(panel ?? "images");
	if (panel !== null && panel !== shown) {
		setShown(panel);
	}
	return (
		<Drawer
			// 터치 화면의 기본 방식(scroll-snap)은 화면 전체를 덮어 뒤의 용지를 누를 수 없게 한다
			driver="pointer"
			modal={false}
			onOpenChange={(open) => {
				if (!open) {
					session.showPanel(null);
				}
			}}
			open={panel !== null}
		>
			<nav
				aria-label="편집 메뉴"
				className={`${BAR_CLASS} order-3 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] lg:hidden`}
				inert={panel !== null}
			>
				{PANELS.map(({ icon: Icon, label, name }) => (
					<DrawerTrigger
						className={TAB_CLASS}
						key={name}
						onClick={() => session.showPanel(name)}
					>
						<Icon aria-hidden className="size-5" />
						{label}
					</DrawerTrigger>
				))}
			</nav>
			<DrawerContent
				aria-label="편집 메뉴"
				className={SHEET_CLASS}
				initialFocus={panel === "edit" ? "none" : "content"}
				showBackdrop={false}
			>
				<div
					aria-hidden
					className="bg-pressed cramped:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full"
				/>
				<PanelTabs shown={shown} />
			</DrawerContent>
		</Drawer>
	);
}

/** 탭 줄이 아래 메뉴와 같은 자리에 있어 시트가 열려도 손가락을 옮기지 않는다 */
function PanelTabs({ shown }: { shown: PanelName }) {
	const session = usePrintSession();
	return (
		<Tabs<PanelName>
			className="min-h-0 gap-0"
			onValueChange={(next) => session.showPanel(next)}
			value={shown}
		>
			{PANELS.map(({ name, Panel }) => (
				<TabsContent className="flex min-h-0 flex-col" key={name} value={name}>
					<Panel />
				</TabsContent>
			))}
			<TabsList
				aria-label="편집 메뉴"
				className={`${BAR_CLASS} rounded-none p-0 group-data-horizontal/tabs:h-auto`}
				variant="line"
			>
				{PANELS.map(({ icon: Icon, label, name }) => (
					<TabsTrigger
						className={`${TAB_CLASS} data-selected:text-primary rounded-none border-0 bg-transparent p-0 data-selected:bg-transparent`}
						key={name}
						value={name}
					>
						<Icon aria-hidden className="size-5" />
						{label}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	);
}
