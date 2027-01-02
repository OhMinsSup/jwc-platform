/**
 * 시트 마이그레이션 열 매핑 규칙 (데이터). 새 탭의 열마다 옛 탭에서 값을 어떻게 가져올지 적는다.
 * 실행은 migration-cells.ts가 한다.
 */

export type SheetColumnMapping =
	| {
			kind: "same";
			sourceHeader: string;
			valueMap?: Readonly<Record<string, string>>;
			description?: string;
	  }
	| {
			kind: "rename";
			sourceHeader: string;
			valueMap?: Readonly<Record<string, string>>;
			description?: string;
	  }
	| {
			kind: "conditional_copy";
			sourceHeader: string;
			when: {
				header: string;
				match: "only" | "skip";
				values: readonly string[];
			};
			description: string;
	  }
	| {
			kind: "derive_choice";
			offerHeader?: string;
			offerValues: readonly string[];
			offerLabel: string;
			fallbackHeaders: readonly string[];
			fallbackLabel: string;
			description: string;
	  }
	| { kind: "empty"; description: string };

/** 매핑 규칙이 소비하는 원본 열 이름 목록 */
export function sourceHeadersOf(mapping: SheetColumnMapping): string[] {
	if (
		mapping.kind === "same" ||
		mapping.kind === "rename" ||
		mapping.kind === "conditional_copy"
	) {
		return [mapping.sourceHeader];
	}
	if (mapping.kind === "derive_choice") {
		return [
			...(mapping.offerHeader ? [mapping.offerHeader] : []),
			...mapping.fallbackHeaders,
		];
	}
	return [];
}
