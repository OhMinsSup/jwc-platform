export type SaveStatus = "failed" | "saved" | "saving";

const DELAY_MS = 300;

interface AutosaveDeps<T> {
	onStatus: (status: SaveStatus) => void;
	/** 저장할 값을 그 순간에 떠낸다 */
	snapshot: () => T;
	write: (value: T) => Promise<void>;
}

/** 편집이 잠깐 멈추면 저장한다. 한 번에 하나씩 차례대로 써서 늦은 저장이 새 저장을 덮지 않는다 */
export function createAutosave<T>({
	onStatus,
	snapshot,
	write,
}: AutosaveDeps<T>) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let queue: Promise<void> = Promise.resolve();
	let latest = 0;

	const save = async (previous: Promise<void>, value: T, turn: number) => {
		await previous;
		let status: SaveStatus = "saved";
		try {
			await write(value);
		} catch {
			status = "failed";
		}
		// 그사이 새 편집이 있으면 "저장 중"을 유지한다
		if (turn === latest) {
			onStatus(status);
		}
	};
	/** 기다리는 저장이 있으면 지금 한다 (화면을 떠날 때) */
	const flush = () => {
		if (timer !== undefined) {
			clearTimeout(timer);
			timer = undefined;
			queue = save(queue, snapshot(), latest);
		}
	};
	const schedule = () => {
		latest += 1;
		onStatus("saving");
		clearTimeout(timer);
		timer = setTimeout(flush, DELAY_MS);
	};
	return { flush, schedule };
}
