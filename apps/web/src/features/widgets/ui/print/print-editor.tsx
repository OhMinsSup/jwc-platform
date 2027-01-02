import type { Size } from "@jwc/print-editor/paper";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { useEffect, useState } from "react";

import { Canvas } from "./canvas";
import { DuplexGuide } from "./duplex-guide";
import { Inspector } from "./inspector";
import { Library } from "./library";
import { PrintSessionContext, usePrintState } from "./print-context";
import { PrintOutput } from "./print-output";
import { createPrintSession } from "./print-session";
import { indexedDbStorage } from "./print-storage";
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

/** A4 이미지 인쇄 편집기: 보관함 · 용지 · 속성 */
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
				<div className="grid items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)_17rem]">
					<Library />
					<Canvas />
					<Inspector />
				</div>
				<p className="text-muted-foreground type-label1">
					인쇄 창에서 용지 A4, 여백 기본값, 배율 100%인지 확인해주세요. 프린터가
					가장자리를 못 찍으면 네 변 여백을 3~5mm로 늘려주세요.
				</p>
			</div>
			<PrintOutput />
		</PrintSessionContext>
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
