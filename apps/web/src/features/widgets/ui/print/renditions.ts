import type { Size } from "@jwc/print-editor/paper";
import type { Rendition } from "@jwc/print-editor/quality";

import type { ImageOptimizer } from "./image-optimizer";

/** 원본 대신 화면과 인쇄물에 쓰는, 크기를 줄인 이미지 */
interface MadeImage {
	bytes: number;
	/** 지금 고른 화질로 인쇄하기에 모자라지 않음. 아니면 새로 만들 때까지 화면에만 쓴다 */
	enough: boolean;
	url: string;
	width: number;
}

/** 이미지 id마다 줄인 것과, 아직 줄이지 못한 장수 */
export interface RenditionState {
	optimizing: number;
	renditions: ReadonlyMap<string, MadeImage>;
}

export const NO_RENDITIONS: RenditionState = {
	optimizing: 0,
	renditions: new Map(),
};

interface RenditionDeps {
	blobOf: (id: string) => Blob | undefined;
	decode: (url: string) => Promise<Size | null>;
	onChange: (state: RenditionState) => void;
	optimizer: ImageOptimizer;
	/** 지금 문서에 필요한 것 */
	plan: () => ReadonlyMap<string, Rendition>;
}

interface Entry {
	/** 줄이지 못했으면 null. 같은 크기로 다시 해 보지 않게 남겨 둔다 */
	image: Omit<MadeImage, "enough"> | null;
	spec: Rendition;
}

/** 확대 막대를 움직이는 동안 크기마다 다시 만들지 않는다 */
const DELAY_MS = 400;

function sameSpec(a: Rendition, b: Rendition | undefined): boolean {
	return a.width === b?.width && a.compression === b.compression;
}

function isEnough(made: Rendition, wanted: Rendition | undefined): boolean {
	return (
		wanted !== undefined &&
		made.width >= wanted.width &&
		made.compression >= wanted.compression
	);
}

function madeImages(
	entries: ReadonlyMap<string, Entry>,
	wanted: ReadonlyMap<string, Rendition>,
): RenditionState["renditions"] {
	const made = new Map<string, MadeImage>();
	for (const [id, { image, spec }] of entries) {
		if (image) {
			made.set(id, { ...image, enough: isEnough(spec, wanted.get(id)) });
		}
	}
	return made;
}

/** 줄여 둔 이미지와 blob 주소 */
function createEntries({ onChange, plan }: RenditionDeps) {
	const entries = new Map<string, Entry>();
	let published = NO_RENDITIONS;
	const publish = (optimizing: number) => {
		published = { optimizing, renditions: madeImages(entries, plan()) };
		onChange(published);
	};
	const drop = (id: string) => {
		URL.revokeObjectURL(entries.get(id)?.image?.url ?? "");
		entries.delete(id);
	};
	return {
		clear: () => {
			for (const id of entries.keys()) {
				drop(id);
			}
		},
		/** 필요 없어진 것을 버리고, 새로 만들 것을 돌려준다 */
		pending: () => {
			const wanted = plan();
			for (const id of entries.keys()) {
				if (!wanted.has(id)) {
					drop(id);
				}
			}
			return [...wanted].filter(
				([id, spec]) => !sameSpec(spec, entries.get(id)?.spec),
			);
		},
		publish,
		put: (id: string, entry: Entry) => {
			drop(id);
			entries.set(id, entry);
		},
		/** 편집 때문에 인쇄에 쓸 수 있는지가 바뀐 것이 있을 때만 알린다 */
		review: () => {
			const now = madeImages(entries, plan());
			const changed = [...now].some(
				([id, { enough }]) => published.renditions.get(id)?.enough !== enough,
			);
			if (changed) {
				publish(published.optimizing);
			}
		},
	};
}

/** 원본을 줄인다. 줄이지 못했거나 브라우저가 그리지 못하면 null */
async function makeImage(
	{ blobOf, decode, optimizer }: RenditionDeps,
	id: string,
	spec: Rendition,
): Promise<Entry["image"]> {
	const blob = blobOf(id);
	const made = blob && (await optimizer.optimize({ blob, ...spec }));
	if (!made) {
		return null;
	}
	const url = URL.createObjectURL(made);
	// 미리 풀어 두어 원본에서 바뀌는 순간 깜빡이지 않게 한다
	if ((await decode(url)) === null) {
		URL.revokeObjectURL(url);
		return null;
	}
	return { bytes: made.size, url, width: spec.width };
}

/**
 * 문서에 필요한 크기로 줄인 이미지를 뒤에서 한 장씩 맞춰 둔다.
 * 준비되기 전이나 줄일 수 없을 때는 원본을 쓰므로 편집과 인쇄는 기다리지 않는다.
 */
export function createRenditions(deps: RenditionDeps) {
	const entries = createEntries(deps);
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** 도는 중인 작업. 멈추면 바뀌어, 늦게 끝난 결과를 버린다 */
	let run: symbol | null = null;

	const work = async () => {
		const mine = Symbol("run");
		run = mine;
		for (
			let left = entries.pending(), [next] = left;
			next;
			left = entries.pending(), [next] = left
		) {
			const [id, spec] = next;
			entries.publish(left.length);
			// oxlint-disable-next-line no-await-in-loop -- 큰 사진을 한꺼번에 풀면 휴대폰의 메모리가 모자라 한 장씩 줄인다
			const image = await makeImage(deps, id, spec);
			if (run !== mine) {
				URL.revokeObjectURL(image?.url ?? "");
				return;
			}
			entries.put(id, { image, spec });
		}
		run = null;
		entries.publish(0);
	};
	return {
		/** 편집이 잠깐 멈추면 맞춘다. 도는 중이면 그 작업이 이어서 새 문서를 본다 */
		schedule: () => {
			entries.review();
			clearTimeout(timer);
			timer = setTimeout(() => {
				if (run === null) {
					void work();
				}
			}, DELAY_MS);
		},
		stop: () => {
			clearTimeout(timer);
			run = null;
			deps.optimizer.stop();
			entries.clear();
		},
	};
}
