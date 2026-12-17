import { useSyncExternalStore } from "react";

/**
 * 브라우저 localStorage 키 하나에 묶인 동기 저장소.
 * 읽기는 원문이 같으면 같은 값을 돌려주므로 useSyncExternalStore 스냅샷으로 바로 쓴다.
 * 서버 렌더에서는 빈 값, 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 이 탭 메모리 값으로 동작한다.
 */
export interface BrowserStore<T> {
	readonly empty: T;
	read: () => T;
	remove: () => void;
	subscribe: (listener: () => void) => () => void;
	write: (value: T) => void;
}

function readRaw(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeRaw(key: string, raw: string | null): boolean {
	try {
		if (raw === null) {
			localStorage.removeItem(key);
		} else {
			localStorage.setItem(key, raw);
		}
		return true;
	} catch {
		return false;
	}
}

function parseRaw<T>(raw: string, parse: (value: unknown) => T, empty: T): T {
	try {
		return parse(JSON.parse(raw));
	} catch {
		return empty;
	}
}

function listenOtherTabs(key: string, listener: () => void): () => void {
	if (typeof window === "undefined") {
		return () => {
			// 서버 렌더에는 다른 탭이 없다
		};
	}
	const onStorage = (event: StorageEvent) => {
		if (event.key === key || event.key === null) {
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => window.removeEventListener("storage", onStorage);
}

export function browserStore<T>(
	key: string,
	parse: (value: unknown) => T,
	empty: T,
): BrowserStore<T> {
	const listeners = new Set<() => void>();
	let snapshot: { raw: string | null; value: T } = { raw: null, value: empty };
	let memoryOnly = false;
	const store = (raw: string | null, value: T) => {
		memoryOnly = !writeRaw(key, raw);
		snapshot = { raw, value };
		for (const listener of listeners) {
			listener();
		}
	};
	return {
		empty,
		read: () => {
			if (typeof window === "undefined") {
				return empty;
			}
			if (memoryOnly) {
				return snapshot.value;
			}
			const raw = readRaw(key);
			if (raw !== snapshot.raw) {
				const value = raw === null ? empty : parseRaw(raw, parse, empty);
				snapshot = { raw, value };
			}
			return snapshot.value;
		},
		remove: () => store(null, empty),
		subscribe: (listener) => {
			listeners.add(listener);
			const stopOtherTabs = listenOtherTabs(key, listener);
			return () => {
				listeners.delete(listener);
				stopOtherTabs();
			};
		},
		write: (value) => store(JSON.stringify(value), value),
	};
}

export function useBrowserStore<T>(store: BrowserStore<T>): T {
	return useSyncExternalStore(store.subscribe, store.read, () => store.empty);
}
