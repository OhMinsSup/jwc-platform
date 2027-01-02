import type { Size } from "@jwc/print-editor/paper";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { FileInput, FileInputDropzone } from "@jwc/ui/components/file-input";
import { cn } from "@jwc/ui/lib/utils";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { Canvas } from "./canvas";
import { DropOverlay } from "./drop-overlay";
import { DuplexGuide } from "./duplex-guide";
import { EdgeWarning } from "./edge-warning";
import { createImageOptimizer } from "./image-optimizer";
import { ImportDialog } from "./import-dialog";
import { PanelSheet, SHEET_SPACE_CLASS } from "./panel-sheet";
import {
	PrintSessionContext,
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import { PrintOutput } from "./print-output";
import { createPrintSession } from "./print-session";
import { indexedDbStorage } from "./print-storage";
import { LibraryCard, SettingsCard } from "./side-cards";
import { EditorToolbar } from "./toolbar";
import { useEditorEvents } from "./use-editor-events";
import { useWideScreen } from "./use-wide-screen";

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

/**
 * 이미지 인쇄 편집기. 넓은 화면은 이미지 · 용지 · 설정 세 줄이다.
 * 작은 화면은 보이는 높이를 꽉 채우고 용지만 스크롤해, 주소창이나 화면 키보드가 움직여도 도구가 제자리에 있다.
 */
export function PrintEditor({ title }: { title: string }) {
	// oxlint-disable-next-line react/hook-use-state -- 세션은 마운트 동안 교체하지 않는다. useState로 인스턴스 수명을 보장한다.
	const [session] = useState(() =>
		createPrintSession({
			decode: decodeImage,
			optimizer: createImageOptimizer(),
			storage: indexedDbStorage(),
		}),
	);
	// 저장한 작업(IndexedDB)과 blob 주소는 React 밖 자원이라 화면과 수명을 맞춘다
	useEffect(() => session.start(), [session]);
	useEditorEvents(session);
	const wide = useWideScreen();
	return (
		<PrintSessionContext value={session}>
			<ImageFiles>
				<EditorToolbar title={title} />
				<div className="max-lg:contents lg:grid lg:grid-cols-[15rem_minmax(0,1fr)_20rem] lg:items-start lg:gap-5">
					{wide !== false && <LibraryCard />}
					<Workspace />
					{wide !== false && <SettingsCard />}
				</div>
				{wide !== true && <PanelSheet />}
			</ImageFiles>
			<ImportDialog />
			<PrintOutput />
		</PrintSessionContext>
	);
}

/** 받은 파일은 편집기가 이미지로 바꿔 보관하므로 파일 입력에는 남기지 않는다 */
const NO_FILES: File[] = [];

/** 편집기의 틀. 버튼으로 고르거나 창 어디에든 끌어다 놓거나 붙여넣은 이미지를 받는다 */
function ImageFiles({ children }: { children: ReactNode }) {
	const session = usePrintSession();
	const loading = usePrintState((state) => state.status === "loading");
	return (
		<FileInput
			accept="image/*"
			disabled={loading}
			multiple
			onReject={(rejected) =>
				session.addFiles(rejected.map(({ file }) => file))
			}
			onValueChange={(files, details) => {
				details.cancel();
				void session.addFiles(files);
			}}
			value={NO_FILES}
		>
			<FileInputDropzone
				className="group/dropzone max-lg:bg-background max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:flex max-lg:h-dvh max-lg:touch-manipulation max-lg:flex-col max-lg:in-data-keyboard:top-(--visual-viewport-top) max-lg:in-data-keyboard:h-(--visual-viewport-height) lg:space-y-4"
				pasteTarget="document"
				target="document"
			>
				{children}
				<DropOverlay />
			</FileInputDropzone>
		</FileInput>
	);
}

/** 용지와 그에 대한 안내. 작은 화면에서는 이 자리만 스크롤된다 */
function Workspace() {
	const covered = usePrintState((state) => state.panel !== null);
	return (
		<div
			className={cn(
				"min-w-0 space-y-4 max-lg:order-1 max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:p-3",
				covered && SHEET_SPACE_CLASS,
			)}
		>
			<RejectedFiles />
			<DuplexGuide />
			<EdgeWarning />
			<Canvas />
			<PrintReminder />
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

function RejectedFiles() {
	const rejected = usePrintState((state) => state.rejected);
	return rejected.length > 0 ? (
		<Callout role="alert" title="열 수 없는 파일입니다" tone="danger">
			{rejected.join(", ")} — JPG나 PNG로 바꿔서 다시 올려주세요.
		</Callout>
	) : null;
}
