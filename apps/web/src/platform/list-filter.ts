/** 목록 화면 공용: 검색어 정규화 + 평면 상태 집계 (순수 함수) */

export type StatusFilter<S extends string> = S | "all";

export function normalizeQuery(query: string): string {
	return query.trim().toLowerCase();
}

export function matchesNormalizedQuery(needle: string, text: string): boolean {
	return needle === "" || text.toLowerCase().includes(needle);
}

/** 상태별 개수. statuses 순서와 같은 위치의 평면 배열(Uint32Array)에 센다 */
export function countByStatus<S extends string>(
	items: readonly { status: S }[],
	statuses: readonly S[],
): { counts: Uint32Array; total: number } {
	const counts = new Uint32Array(statuses.length);
	for (const item of items) {
		const slot = statuses.indexOf(item.status);
		if (slot !== -1) {
			counts[slot] = (counts[slot] ?? 0) + 1;
		}
	}
	return { counts, total: items.length };
}
