const MAX_UNDO = 100;

/** 되돌리기 기록. 값은 불변이라 스냅샷을 그대로 쌓는다 */
export interface History<T> {
	future: readonly T[];
	/** 마지막 편집의 묶음 이름. 같은 이름이 이어지면(끌기, 확대 막대) 한 번에 되돌린다 */
	mergeKey: string | null;
	past: readonly T[];
	present: T;
}

export function createHistory<T>(present: T): History<T> {
	return { future: [], mergeKey: null, past: [], present };
}

export function commit<T>(
	history: History<T>,
	present: T,
	mergeKey: string | null = null,
): History<T> {
	if (present === history.present) {
		return history;
	}
	const merges = mergeKey !== null && mergeKey === history.mergeKey;
	return {
		future: [],
		mergeKey,
		past: merges
			? history.past
			: [...history.past, history.present].slice(-MAX_UNDO),
		present,
	};
}

export function undo<T>(history: History<T>): History<T> {
	const [previous] = history.past.slice(-1);
	return previous === undefined
		? history
		: {
				future: [history.present, ...history.future],
				mergeKey: null,
				past: history.past.slice(0, -1),
				present: previous,
			};
}

export function redo<T>(history: History<T>): History<T> {
	const [next, ...future] = history.future;
	return next === undefined
		? history
		: {
				future,
				mergeKey: null,
				past: [...history.past, history.present],
				present: next,
			};
}
