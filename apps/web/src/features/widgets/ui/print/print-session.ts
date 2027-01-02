import { documentSchema, EMPTY_DOCUMENT } from "@jwc/print-editor/document";
import type {
	ImageInfo,
	PrintDocument,
	SlotRef,
} from "@jwc/print-editor/document";
import { addImages, removeImage } from "@jwc/print-editor/edits";
import { commit, createHistory, redo, undo } from "@jwc/print-editor/history";
import type { History } from "@jwc/print-editor/history";
import type { Size } from "@jwc/print-editor/paper";
import { renditionPlan } from "@jwc/print-editor/quality";
import { createStore } from "@tanstack/react-store";

import { createAutosave } from "./autosave";
import type { SaveStatus } from "./autosave";
import { createImageAssets } from "./image-assets";
import type { ImageAssets } from "./image-assets";
import type { ImageOptimizer } from "./image-optimizer";
import type { PrintStorage } from "./print-storage";
import { createRenditions, NO_RENDITIONS } from "./renditions";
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
}

interface SessionDeps {
	/** 그릴 수 없는 이미지면 null */
	decode: (url: string) => Promise<Size | null>;
	optimizer: ImageOptimizer;
	storage: PrintStorage;
}

function createState() {
	const store = createStore<PrintState>({
		...NO_RENDITIONS,
		history: createHistory(EMPTY_DOCUMENT),
		incoming: [],
		opening: 0,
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
	{ patch, store }: State,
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
		const images: ImageInfo[] = [];
		const { opening, rejected } = store.get();
		patch({
			opening: opening + files.length,
			rejected: opening > 0 ? rejected : [],
		});
		for (const file of files) {
			// oxlint-disable-next-line no-await-in-loop -- 큰 사진을 한꺼번에 풀면 휴대폰의 메모리가 모자라 한 장씩 연다
			const image = await loadFile(file);
			if (image) {
				images.push(image);
			} else {
				patch({ rejected: [...store.get().rejected, file.name] });
			}
			patch({ opening: store.get().opening - 1 });
		}
		return images;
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

/** 올린 이미지를 놓는 법을 고를 때까지 붙들어 둔다. 이어 붙이는 한 장은 물을 것이 없어 바로 놓는다 */
function createIncoming(
	importFiles: ReturnType<typeof createImport>,
	editing: ReturnType<typeof createEditing>,
	{ patch, store }: State,
) {
	return {
		addFiles: async (files: readonly File[]) => {
			const images = await importFiles(files);
			const { history, incoming } = store.get();
			const waiting = [...incoming, ...images];
			if (waiting.length === 1 && history.present.images.length > 0) {
				editing.edit((document) => addImages(document, waiting));
			} else {
				patch({ incoming: waiting });
			}
		},
		dropIncoming: () => patch({ incoming: [] }),
		/** 기다리던 이미지로 문서를 바꾸고, 작은 화면에서는 결과가 보이게 패널을 접는다 */
		placeIncoming: (place: (document: PrintDocument) => PrintDocument) => {
			patch({ incoming: [], panel: null, selection: null });
			editing.edit(place);
		},
	};
}

/** 편집이 멈추면 뒤에서 하는 일: 저장하고, 이미지를 고른 화질로 줄인다 */
function createBackground(
	assets: ImageAssets,
	{ decode, optimizer, storage }: SessionDeps,
	{ patch, store }: State,
) {
	const autosave = createAutosave({
		onStatus: (status) => patch({ status }),
		snapshot: () => {
			const document = store.get().history.present;
			return { document, images: assets.blobsOf(document) };
		},
		write: ({ document, images }) => storage.save(document, images),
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
	const state = createState();
	const assets = createImageAssets();
	const background = createBackground(assets, deps, state);
	const editing = createEditing(state, background.schedule);
	const importFiles = createImport(assets, deps.decode, state);
	const restore = createRestore(assets, deps.storage, state);
	return {
		...editing,
		...createIncoming(importFiles, editing, state),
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
			let active = true;
			state.patch({ ...NO_RENDITIONS, status: "loading" });
			const open = async () => {
				await restore(() => active);
				if (active) {
					background.optimize();
				}
			};
			void open();
			return () => {
				active = false;
				background.stop();
				assets.release();
			};
		},
		store: state.store,
		urlOf: assets.urlOf,
	};
}

export type PrintSession = ReturnType<typeof createPrintSession>;
