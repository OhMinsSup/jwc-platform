import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@jwc/ui/components/tabs";

import { Library } from "./library";
import { PANELS } from "./panels";
import { usePrintSession, usePrintState } from "./print-context";
import type { PanelName } from "./print-session";

/** 페이지를 스크롤하지 않아도 카드 전체가 보이는 높이까지만 커진다. 긴 내용은 카드 안에서 스크롤된다 */
const CARD_CLASS =
	"bg-card border-border sticky top-36 flex max-h-[max(20rem,calc(100dvh-19rem))] min-w-0 flex-col overflow-hidden rounded-2xl border max-lg:hidden";

const SETTINGS = PANELS.filter(({ name }) => name !== "images");

export function LibraryCard() {
	return (
		<section aria-label="이미지" className={CARD_CLASS}>
			<Library />
		</section>
	);
}

/** 설정을 탭으로 하나씩 보인다. 용지에서 이미지를 고르면 편집 탭이 열린다 */
export function SettingsCard() {
	const session = usePrintSession();
	const panel = usePrintState((state) => state.panel);
	const current = SETTINGS.some(({ name }) => name === panel)
		? panel
		: "layout";
	return (
		<Tabs<PanelName>
			className={`${CARD_CLASS} gap-0`}
			onValueChange={(next) => session.showPanel(next)}
			value={current}
		>
			<div className="shrink-0 px-3 pt-3">
				<TabsList aria-label="설정" className="w-full">
					{SETTINGS.map(({ label, name }) => (
						<TabsTrigger key={name} value={name}>
							{label}
						</TabsTrigger>
					))}
				</TabsList>
			</div>
			{SETTINGS.map(({ name, Panel }) => (
				<TabsContent className="flex min-h-0 flex-col" key={name} value={name}>
					<Panel />
				</TabsContent>
			))}
		</Tabs>
	);
}
