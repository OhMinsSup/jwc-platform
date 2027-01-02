import type { PrintDocument } from "@jwc/print-editor/document";
import {
	duplicateSheet,
	moveSheet,
	removeSheet,
} from "@jwc/print-editor/edits";
import { Button } from "@jwc/ui/components/button";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { usePrintSession } from "./print-context";

interface SheetAction {
	edit: (document: PrintDocument, sheetId: number) => PrintDocument;
	icon: LucideIcon;
	label: string;
	/** 이 장에서는 할 일이 없음 */
	unavailable?: (index: number, total: number) => boolean;
}

const ACTIONS: readonly SheetAction[] = [
	{
		edit: (document, sheetId) => moveSheet(document, sheetId, -1),
		icon: ArrowUp,
		label: "위로",
		unavailable: (index) => index === 0,
	},
	{
		edit: (document, sheetId) => moveSheet(document, sheetId, 1),
		icon: ArrowDown,
		label: "아래로",
		unavailable: (index, total) => index === total - 1,
	},
	{ edit: duplicateSheet, icon: Copy, label: "복제" },
	{ edit: removeSheet, icon: Trash2, label: "삭제" },
];

/** 장 머리: 차례와 장 단위 편집 */
export function SheetActions({
	index,
	sheetId,
	total,
}: {
	index: number;
	sheetId: number;
	total: number;
}) {
	const session = usePrintSession();
	const name = `${index + 1}장`;
	return (
		<div className="mb-2 flex items-center justify-between">
			<h2 className="type-label1 font-semibold tabular-nums">
				{name}
				<span className="text-muted-foreground font-normal"> / {total}</span>
			</h2>
			<div className="flex gap-0.5">
				{ACTIONS.map(({ edit, icon: Icon, label, unavailable }) => (
					<Button
						aria-label={`${name} ${label}`}
						disabled={unavailable?.(index, total)}
						key={label}
						onClick={() => session.edit((doc) => edit(doc, sheetId))}
						size="icon-sm"
						variant="ghost"
					>
						<Icon aria-hidden />
					</Button>
				))}
			</div>
		</div>
	);
}
