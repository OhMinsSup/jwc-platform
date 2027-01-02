import type { PrintDocument } from "@jwc/print-editor/document";

interface Asset {
	blob: Blob;
	/** 이 탭에서만 유효한 blob 주소 */
	url: string;
}

/** 이미지 파일과 blob 주소. 되돌리기로 살아날 수 있어 편집기를 떠날 때까지 놓지 않는다 */
export function createImageAssets() {
	const assets = new Map<string, Asset>();
	return {
		add: (id: string, blob: Blob): string => {
			const url = URL.createObjectURL(blob);
			assets.set(id, { blob, url });
			return url;
		},
		blobOf: (id: string): Blob | undefined => assets.get(id)?.blob,
		/** 문서가 쓰는 이미지 파일만 */
		blobsOf: ({ images }: PrintDocument): Map<string, Blob> =>
			new Map(
				images.flatMap(({ id }) => {
					const asset = assets.get(id);
					return asset ? [[id, asset.blob] as const] : [];
				}),
			),
		release: () => {
			for (const { url } of assets.values()) {
				URL.revokeObjectURL(url);
			}
			assets.clear();
		},
		remove: (id: string) => {
			URL.revokeObjectURL(assets.get(id)?.url ?? "");
			assets.delete(id);
		},
		urlOf: (id: string): string | undefined => assets.get(id)?.url,
	};
}

export type ImageAssets = ReturnType<typeof createImageAssets>;
