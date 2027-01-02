import { documentSchema, EMPTY_DOCUMENT } from "@jwc/print-editor/document";
import type { PrintDocument, SlotRef } from "@jwc/print-editor/document";
import { removeImage } from "@jwc/print-editor/edits";
import { commit, createHistory, redo, undo } from "@jwc/print-editor/history";
import type { History } from "@jwc/print-editor/history";
import type { Size } from "@jwc/print-editor/paper";
import { renditionPlan } from "@jwc/print-editor/quality";

import { createAutosave } from "./autosave";
import { createImageAssets } from "./image-assets";
import type { ImageAssets } from "./image-assets";
import { createImport, createIncoming } from "./image-import";
import type { ImageOptimizer } from "./image-optimizer";
import { createPrintState } from "./print-state";
import type { PanelName, PrintState, PrintStateHandle } from "./print-state";
import type { PrintStorage } from "./print-storage";
import { createRenditions, NO_RENDITIONS } from "./renditions";

interface SessionDeps {
	/** 그릴 수 없는 이미지면 null */
	decode: (url: string) => Promise<Size | null>;
	optimizer: ImageOptimizer;
	storage: PrintStorage;
}

function keptSelection(
	{ sheets }: PrintDocument,
	selection: SlotRef | null,
): SlotRef | null {
	const sheet = sheets.find(({ id }) => id === selection?.sheetId);
	return sheet && selection && selection.slot < sheet.slots.length
		? selection
		: null;
}

/** 문서를 바꾸는 유일한 길. 바뀌면 onChange를 부른다 */
function createEditing(
	{ life, patch, store }: PrintStateHandle,
	onChange: () => void,
) {
	const travel = (
		step: (history: History<PrintDocument>) => History<PrintDocument>,
	) => {
		const { history, selection, status } = store.get();
		const next = step(history);
		const editable = status !== "loading" && !life().aborted;
		if (editable && next !== history) {
			patch({
				history: next,
				selection: keptSelection(next.present, selection),
			});
			onChange();
		}
	};
	return {
		/** 순수 편집 함수를 적용한다. mergeKey가 이어지는 편집은 한 번에 되돌린다 */
		edit: (
			change: (document: PrintDocument) => PrintDocument,
			mergeKey: string | null = null,
		) =>
			travel((history) => commit(history, change(history.present), mergeKey)),
		redo: () => travel(redo),
		undo: () => travel(undo),
	};
}

/** 저장한 값이 지금 모양과 다르면 버리고, 이미지 파일이 없는 것은 문서에서 뺀다 */
async function loadDocument(
	storage: PrintStorage,
): Promise<{ document: PrintDocument; images: ReadonlyMap<string, Blob> }> {
	const saved = await storage.load();
	const images = saved?.images ?? new Map<string, Blob>();
	const parsed = documentSchema.safeParse(saved?.document);
	let document = parsed.success ? parsed.data : EMPTY_DOCUMENT;
	// 앞에서 빼면 뒤 이미지의 번호가 당겨지므로 뒤에서부터 본다
	for (const [index, { id }] of [...document.images.entries()].toReversed()) {
		if (!images.has(id)) {
			document = removeImage(document, index);
		}
	}
	return { document, images };
}

function createRestore(
	assets: ImageAssets,
	storage: PrintStorage,
	{ life, patch }: PrintStateHandle,
) {
	return async () => {
		const signal = life();
		let next: Partial<PrintState> = {
			panel: "images",
			status: "failed",
			unsaved: "unread",
		};
		try {
			const { document, images } = await loadDocument(storage);
			next = {
				history: createHistory(document),
				panel: document.images.length === 0 ? "images" : null,
				status: "saved",
			};
			if (!signal.aborted) {
				for (const [id, blob] of images) {
					assets.add(id, blob);
				}
			}
		} catch {
			// 저장소를 읽지 못해도 이 탭에서는 편집하고 인쇄할 수 있다
		}
		if (!signal.aborted) {
			patch(next);
		}
	};
}

/** 편집이 멈추면 뒤에서 하는 일: 저장하고, 이미지를 고른 화질로 줄인다 */
function createBackground(
	assets: ImageAssets,
	{ decode, optimizer, storage }: SessionDeps,
	{ patch, store }: PrintStateHandle,
) {
	const autosave = createAutosave({
		onStatus: (status) => {
			if (status !== store.get().status) {
				patch({ status });
			}
		},
		snapshot: () => {
			const document = store.get().history.present;
			return { document, images: assets.blobsOf(document) };
		},
		write: async ({ document, images }) => {
			if (store.get().unsaved !== null) {
				throw new Error("저장소에 있는 작업을 덮지 않습니다");
			}
			await storage.save(document, images);
		},
	});
	const renditions = createRenditions({
		blobOf: assets.blobOf,
		decode,
		onChange: patch,
		optimizer,
		plan: () => renditionPlan(store.get().history.present),
	});
	return {
		flush: autosave.flush,
		optimize: renditions.schedule,
		schedule: () => {
			autosave.schedule();
			renditions.schedule();
		},
		stop: () => {
			autosave.flush();
			renditions.stop();
		},
	};
}

/** 인쇄 편집기 하나의 상태·이미지·자동 저장을 잇는다 */
export function createPrintSession(deps: SessionDeps) {
	const state = createPrintState();
	const assets = createImageAssets();
	const background = createBackground(assets, deps, state);
	const editing = createEditing(state, background.schedule);
	const importFiles = createImport(assets, deps.decode, state);
	const restore = createRestore(assets, deps.storage, state);
	return {
		...editing,
		...createIncoming(importFiles, editing.edit, state),
		/** 올린 원본 파일의 크기 (바이트) */
		bytesOf: (id: string) => assets.blobOf(id)?.size ?? 0,
		flush: background.flush,
		select: (selection: SlotRef | null) => state.patch({ selection }),
		/** 칸을 다루지 않는 패널로 가면 고른 칸을 놓는다. 손가락으로 용지를 다시 넘길 수 있게 된다 */
		showPanel: (panel: PanelName | null) =>
			state.patch(
				panel === "edit" || panel === "images"
					? { panel }
					: { panel, selection: null },
			),
		/** 저장한 작업을 불러온다. 돌려준 함수는 남은 저장을 마치고 이미지를 놓아준다 */
		start: () => {
			const life = new AbortController();
			state.startLife(life.signal);
			state.patch({ ...NO_RENDITIONS, status: "loading", unsaved: null });
			const release = deps.storage.claim(() =>
				state.patch({ unsaved: "moved" }),
			);
			const open = async () => {
				await restore();
				if (!life.signal.aborted) {
					background.optimize();
				}
			};
			void open();
			return () => {
				background.stop();
				life.abort();
				release();
				assets.release();
			};
		},
		store: state.store,
		urlOf: assets.urlOf,
	};
}

export type PrintSession = ReturnType<typeof createPrintSession>;
