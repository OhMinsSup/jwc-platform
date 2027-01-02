import { documentSchema, EMPTY_DOCUMENT } from "@jwc/print-editor/document";
import type { PrintDocument, SlotRef } from "@jwc/print-editor/document";
import { addImages, removeImage } from "@jwc/print-editor/edits";
import { commit, createHistory, redo, undo } from "@jwc/print-editor/history";
import type { History } from "@jwc/print-editor/history";
import type { Size } from "@jwc/print-editor/paper";
import { createStore } from "@tanstack/react-store";

import { createAutosave } from "./autosave";
import type { SaveStatus } from "./autosave";
import { createImageAssets } from "./image-assets";
import type { ImageAssets } from "./image-assets";
import type { PrintStorage } from "./print-storage";

export type PanelName = "edit" | "images" | "layout" | "paper";

export interface PrintState {
	history: History<PrintDocument>;
	/** 작은 화면에서 아래에 펼친 패널. 넓은 화면은 모두 함께 보인다 */
	panel: PanelName | null;
	/** 브라우저가 그리지 못한 파일 이름 */
	rejected: readonly string[];
	selection: SlotRef | null;
	/** loading 동안은 편집을 받지 않는다 (저장한 작업이 새 편집을 덮지 않게) */
	status: SaveStatus | "loading";
}

interface SessionDeps {
	/** 그릴 수 없는 이미지면 null */
	decode: (url: string) => Promise<Size | null>;
	storage: PrintStorage;
}

function createState() {
	const store = createStore<PrintState>({
		history: createHistory(EMPTY_DOCUMENT),
		panel: null,
		rejected: [],
		selection: null,
		status: "loading",
	});
	return {
		patch: (next: Partial<PrintState>) =>
			store.setState((state) => ({ ...state, ...next })),
		store,
	};
}

type State = ReturnType<typeof createState>;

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
function createEditing({ patch, store }: State, onChange: () => void) {
	const travel = (
		step: (history: History<PrintDocument>) => History<PrintDocument>,
	) => {
		const { history, selection, status } = store.get();
		const next = step(history);
		if (status !== "loading" && next !== history) {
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

function createImport(
	assets: ImageAssets,
	decode: SessionDeps["decode"],
	{ patch }: State,
) {
	const loadFile = async (file: File) => {
		const id = crypto.randomUUID();
		const size = await decode(assets.add(id, file));
		if (size === null) {
			assets.remove(id);
			return null;
		}
		return { ...size, id, name: file.name };
	};
	/** 그릴 수 있는 이미지만 돌려주고 나머지는 이름을 알린다 */
	return async (files: readonly File[]) => {
		const loaded = await Promise.all(files.map(loadFile));
		patch({
			rejected: files
				.filter((_, index) => loaded[index] === null)
				.map(({ name }) => name),
		});
		return loaded.filter((image) => image !== null);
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
	{ patch }: State,
) {
	return async (isActive: () => boolean) => {
		let next: Partial<PrintState> = { panel: "images", status: "failed" };
		try {
			const { document, images } = await loadDocument(storage);
			next = {
				history: createHistory(document),
				panel: document.images.length === 0 ? "images" : null,
				status: "saved",
			};
			if (isActive()) {
				for (const [id, blob] of images) {
					assets.add(id, blob);
				}
			}
		} catch {
			// 저장소를 쓸 수 없는 브라우저에서도 이 탭에서는 편집·인쇄할 수 있다
		}
		if (isActive()) {
			patch(next);
		}
	};
}

/** 인쇄 편집기 하나의 상태·이미지·자동 저장을 잇는다 */
export function createPrintSession({ decode, storage }: SessionDeps) {
	const state = createState();
	const assets = createImageAssets();
	const autosave = createAutosave({
		onStatus: (status) => state.patch({ status }),
		snapshot: () => {
			const document = state.store.get().history.present;
			return { document, images: assets.blobsOf(document) };
		},
		write: ({ document, images }) => storage.save(document, images),
	});
	const editing = createEditing(state, autosave.schedule);
	const importFiles = createImport(assets, decode, state);
	const restore = createRestore(assets, storage, state);
	return {
		...editing,
		addFiles: async (files: readonly File[]) => {
			const images = await importFiles(files);
			editing.edit((document) => addImages(document, images));
		},
		flush: autosave.flush,
		select: (selection: SlotRef | null) => state.patch({ selection }),
		/** 패널을 접으면 고른 칸도 놓는다. 손가락으로 용지를 다시 넘길 수 있게 된다 */
		showPanel: (panel: PanelName | null) =>
			state.patch(panel === null ? { panel, selection: null } : { panel }),
		/** 저장한 작업을 불러온다. 돌려준 함수는 남은 저장을 마치고 이미지를 놓아준다 */
		start: () => {
			let active = true;
			state.patch({ status: "loading" });
			void restore(() => active);
			return () => {
				active = false;
				autosave.flush();
				assets.release();
			};
		},
		store: state.store,
		urlOf: assets.urlOf,
	};
}

export type PrintSession = ReturnType<typeof createPrintSession>;
