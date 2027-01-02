import type { PrintDocument } from "@jwc/print-editor/document";
import {
	duplicateSheet,
	moveSheet,
	removeSheet,
} from "@jwc/print-editor/sheet-edits";
import { Button } from "@jwc/ui/components/button";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { usePrintDocument, usePrintSession } from "./print-context";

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

/** 장 머리: 이름과 장 단위 편집. 소책자의 장은 쪽 차례로 정해져 편집하지 않는다 */
export function SheetActions({
	index,
	name,
	sheetId,
	total,
}: {
	index: number;
	name: string;
	sheetId: number;
	total: number;
}) {
	const session = usePrintSession();
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	return (
		<div className="mb-2 flex items-center justify-between">
			<h2 className="type-label1 font-semibold tabular-nums">{name}</h2>
			<div className="flex gap-0.5">
				{(booklet ? [] : ACTIONS).map(
					({ edit, icon: Icon, label, unavailable }) => (
						<Button
							aria-label={`${name} ${label}`}
							className="pointer-coarse:size-11"
							disabled={unavailable?.(index, total)}
							key={label}
							onClick={() => session.edit((doc) => edit(doc, sheetId))}
							size="icon-sm"
							variant="ghost"
						>
							<Icon aria-hidden />
						</Button>
					),
				)}
			</div>
		</div>
	);
}
