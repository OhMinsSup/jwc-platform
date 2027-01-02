import type { Size } from "@jwc/print-editor/paper";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { useEffect, useRef, useState } from "react";

import { Canvas } from "./canvas";
import { DuplexGuide } from "./duplex-guide";
import { PanelTabs } from "./editor-panel";
import { LayoutPanel } from "./layout-panel";
import { Library } from "./library";
import { PaperPanel } from "./paper-panel";
import {
	PrintSessionContext,
	usePrintDocument,
	usePrintState,
} from "./print-context";
import { PrintOutput } from "./print-output";
import { createPrintSession } from "./print-session";
import { indexedDbStorage } from "./print-storage";
import { SlotPanel } from "./slot-panel";
import { Toolbar } from "./toolbar";
import { useEditorEvents } from "./use-editor-events";

async function decodeImage(url: string): Promise<Size | null> {
	const image = new Image();
	image.src = url;
	try {
		await image.decode();
	} catch {
		return null;
	}
	const { naturalHeight: height, naturalWidth: width } = image;
	return height > 0 && width > 0 ? { height, width } : null;
}

/** 이미지 인쇄 편집기. 넓은 화면은 이미지 · 용지 · 설정 세 줄, 작은 화면은 용지와 아래 탭 */
export function PrintEditor() {
	// oxlint-disable-next-line react/hook-use-state -- 세션은 마운트 동안 교체하지 않는다. useState로 인스턴스 수명을 보장한다.
	const [session] = useState(() =>
		createPrintSession({ decode: decodeImage, storage: indexedDbStorage() }),
	);
	// 저장한 작업(IndexedDB)과 blob 주소는 React 밖 자원이라 화면과 수명을 맞춘다
	useEffect(() => session.start(), [session]);
	useEditorEvents(session);
	return (
		<PrintSessionContext value={session}>
			<div className="space-y-4">
				<Toolbar />
				<RejectedFiles />
				<DuplexGuide />
				<div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)_18rem]">
					<Library />
					<Canvas />
					<Settings />
				</div>
				<PrintReminder />
				<PanelSpace />
			</div>
			<PanelTabs />
			<PrintOutput />
		</PrintSessionContext>
	);
}

/** 넓은 화면의 설정 줄. 칸을 고르면 맨 위의 고른 이미지 설정이 보이게 되감는다 */
function Settings() {
	const ref = useRef<HTMLDivElement>(null);
	const selection = usePrintState((state) => state.selection);
	// 스크롤 자리는 React가 모르는 DOM 상태라 고른 칸에 맞춰 직접 옮긴다
	useEffect(() => {
		if (selection) {
			ref.current?.scrollTo({ top: 0 });
		}
	}, [selection]);
	return (
		<div
			className="min-w-0 lg:sticky lg:top-36 lg:max-h-[calc(100dvh-10rem)] lg:space-y-4 lg:overflow-y-auto"
			ref={ref}
		>
			<SlotPanel />
			<LayoutPanel />
			<PaperPanel />
		</div>
	);
}

function PrintReminder() {
	const size = usePrintDocument((doc) => doc.paper.size);
	return (
		<p className="text-muted-foreground type-label1 text-pretty">
			인쇄 창에서 용지 {size === "Letter" ? "레터" : size}, 여백 기본값, 배율
			100%인지 확인해주세요.
		</p>
	);
}

/** 작은 화면에서 아래에 붙은 탭과 패널 뒤로 용지가 숨지 않게 비워 두는 자리 */
function PanelSpace() {
	const open = usePrintState((state) => state.panel !== null);
	return (
		<div aria-hidden className={`lg:hidden ${open ? "h-[40dvh]" : "h-4"}`} />
	);
}

function RejectedFiles() {
	const rejected = usePrintState((state) => state.rejected);
	return rejected.length > 0 ? (
		<Callout role="alert" title="열 수 없는 파일입니다" tone="danger">
			{rejected.join(", ")} — JPG나 PNG로 바꿔서 다시 올려주세요.
		</Callout>
	) : null;
}
