import { EMPTY_DOCUMENT } from "@jwc/print-editor/document";
import type {
	ImageInfo,
	PrintDocument,
	SlotRef,
} from "@jwc/print-editor/document";
import { createHistory } from "@jwc/print-editor/history";
import type { History } from "@jwc/print-editor/history";
import { createStore } from "@tanstack/react-store";

import type { SaveStatus } from "./autosave";
import { NO_RENDITIONS } from "./renditions";
import type { RenditionState } from "./renditions";

export type PanelName = "edit" | "images" | "layout" | "margin" | "paper";

export interface PrintState extends RenditionState {
	history: History<PrintDocument>;
	/** 올렸지만 아직 놓는 법을 고르지 않은 이미지 */
	incoming: readonly ImageInfo[];
	/** 아직 여는 중인 파일 수 */
	opening: number;
	/** 펼친 설정. 작은 화면에서는 null이면 시트를 닫고, 넓은 화면에서는 배치를 보인다 */
	panel: PanelName | null;
	/** 브라우저가 그리지 못한 파일 이름 */
	rejected: readonly string[];
	selection: SlotRef | null;
	/** loading 동안은 편집을 받지 않는다 (저장한 작업이 새 편집을 덮지 않게) */
	status: SaveStatus | "loading";
	/**
	 * 저장소에 있는 작업을 덮지 않으려고 저장하지 않는 까닭.
	 * moved: 다른 탭이 이어받음, unread: 저장한 작업을 읽지 못함
	 */
	unsaved: "moved" | "unread" | null;
}

export function createPrintState() {
	const store = createStore<PrintState>({
		...NO_RENDITIONS,
		history: createHistory(EMPTY_DOCUMENT),
		incoming: [],
		opening: 0,
		panel: null,
		rejected: [],
		selection: null,
		status: "loading",
		unsaved: null,
	});
	let life = AbortSignal.abort();
	return {
		/** 편집기가 떠 있는 동안의 신호. 떠난 뒤에 끝난 일은 이 신호를 보고 버린다 */
		life: () => life,
		patch: (next: Partial<PrintState>) =>
			store.setState((state) => ({ ...state, ...next })),
		startLife: (signal: AbortSignal) => {
			life = signal;
		},
		store,
	};
}

export type PrintStateHandle = ReturnType<typeof createPrintState>;
