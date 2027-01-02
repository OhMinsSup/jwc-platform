import type { ImageInfo, PrintDocument } from "@jwc/print-editor/document";
import { addImages } from "@jwc/print-editor/edits";
import type { Size } from "@jwc/print-editor/paper";

import type { ImageAssets } from "./image-assets";
import type { PrintStateHandle } from "./print-state";

export function createImport(
	assets: ImageAssets,
	decode: (url: string) => Promise<Size | null>,
	{ life, patch, store }: PrintStateHandle,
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
	/** 그릴 수 있는 이미지만 돌려주고 나머지는 이름을 알린다. 여는 동안 편집기를 떠나면 null */
	return async (files: readonly File[]) => {
		const signal = life();
		const images: ImageInfo[] = [];
		const { opening, rejected } = store.get();
		patch({
			opening: opening + files.length,
			rejected: opening > 0 ? rejected : [],
		});
		for (const file of files) {
			// oxlint-disable-next-line no-await-in-loop -- 큰 사진을 한꺼번에 풀면 휴대폰의 메모리가 모자라 한 장씩 연다
			const image = await loadFile(file);
			if (signal.aborted) {
				return null;
			}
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

/** 올린 이미지를 놓는 법을 고를 때까지 붙들어 둔다. 이어 붙이는 한 장은 물을 것이 없어 바로 놓는다 */
export function createIncoming(
	importFiles: ReturnType<typeof createImport>,
	edit: (change: (document: PrintDocument) => PrintDocument) => void,
	{ patch, store }: PrintStateHandle,
) {
	return {
		addFiles: async (files: readonly File[]) => {
			const images = await importFiles(files);
			if (images === null) {
				return;
			}
			const { history, incoming } = store.get();
			const waiting = [...incoming, ...images];
			if (waiting.length === 1 && history.present.images.length > 0) {
				edit((document) => addImages(document, waiting));
			} else {
				patch({ incoming: waiting });
			}
		},
		dropIncoming: () => patch({ incoming: [] }),
		/** 기다리던 이미지로 문서를 바꾸고, 작은 화면에서는 결과가 보이게 패널을 접는다 */
		placeIncoming: (place: (document: PrintDocument) => PrintDocument) => {
			patch({ incoming: [], panel: null, selection: null });
			edit(place);
		},
	};
}
