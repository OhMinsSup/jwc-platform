import {
	OP_COND_COPY_ONLY,
	OP_COND_COPY_SKIP,
	OP_COPY,
	OP_COPY_MAP,
	OP_DERIVE_CHOICE,
	OP_EMPTY,
	OP_RENAME,
	OP_RENAME_MAP,
	packMigrationOp,
} from "./migration-rules";
import type {
	CompiledMigrationProgram,
	SheetColumnMapping,
} from "./migration-rules";

/**
 * 시트 마이그레이션 매핑을 압축 타입 배열(Uint32Array/Int32Array) 프로그램으로 컴파일한다.
 * 헤더 문자열 조회는 여기서 한 번만 수행한다.
 */

interface CompileBuckets {
	cGuard: number[];
	cGuardValues: (readonly string[])[];
	cSrc: number[];
	ops: Uint32Array;
	rFbCols: number[];
	rFbEnds: number[];
	rFbLabels: string[];
	rFbStarts: number[];
	rOffer: number[];
	rOfferLabels: string[];
	rOfferValues: (readonly string[])[];
	valueMaps: (Readonly<Record<string, string>> | undefined)[];
}

function buildHeaderIndex(headers: readonly string[]): Map<string, number> {
	const index = new Map<string, number>();
	for (let i = 0; i < headers.length; i += 1) {
		const header = headers[i] ?? "";
		if (header && !index.has(header)) {
			index.set(header, i);
		}
	}
	return index;
}

function colIndexOf(
	headerIndex: ReadonlyMap<string, number>,
	header: string | undefined,
): number {
	return header ? (headerIndex.get(header) ?? -1) : -1;
}

function copyOpKind(mappingKind: "same" | "rename", hasMap: boolean): number {
	if (mappingKind === "rename") {
		return hasMap ? OP_RENAME_MAP : OP_RENAME;
	}
	return hasMap ? OP_COPY_MAP : OP_COPY;
}

function emitCopyOp(
	buckets: CompileBuckets,
	headerIndex: ReadonlyMap<string, number>,
	mapping: Extract<SheetColumnMapping, { kind: "same" | "rename" }>,
	targetIndex: number,
): void {
	const srcIndex = colIndexOf(headerIndex, mapping.sourceHeader);
	if (srcIndex < 0) {
		buckets.ops[targetIndex] = OP_EMPTY;
		return;
	}
	const hasMap = mapping.valueMap !== undefined;
	buckets.valueMaps[targetIndex] = mapping.valueMap;
	buckets.ops[targetIndex] = packMigrationOp(
		copyOpKind(mapping.kind, hasMap),
		srcIndex,
	);
}

function emitCondCopyOp(
	buckets: CompileBuckets,
	headerIndex: ReadonlyMap<string, number>,
	mapping: Extract<SheetColumnMapping, { kind: "conditional_copy" }>,
	targetIndex: number,
): void {
	const srcIndex = colIndexOf(headerIndex, mapping.sourceHeader);
	if (srcIndex < 0) {
		buckets.ops[targetIndex] = OP_EMPTY;
		return;
	}
	const slot = buckets.cSrc.length;
	buckets.cSrc.push(srcIndex);
	buckets.cGuard.push(colIndexOf(headerIndex, mapping.when.header));
	buckets.cGuardValues.push(mapping.when.values);
	const kind =
		mapping.when.match === "only" ? OP_COND_COPY_ONLY : OP_COND_COPY_SKIP;
	buckets.ops[targetIndex] = packMigrationOp(kind, slot);
}

function emitDeriveOp(
	buckets: CompileBuckets,
	headerIndex: ReadonlyMap<string, number>,
	mapping: Extract<SheetColumnMapping, { kind: "derive_choice" }>,
	targetIndex: number,
): void {
	const slot = buckets.rOffer.length;
	buckets.rOffer.push(colIndexOf(headerIndex, mapping.offerHeader));
	buckets.rOfferValues.push(mapping.offerValues);
	buckets.rOfferLabels.push(mapping.offerLabel);
	buckets.rFbStarts.push(buckets.rFbCols.length);
	for (const fallback of mapping.fallbackHeaders) {
		const idx = colIndexOf(headerIndex, fallback);
		if (idx >= 0) {
			buckets.rFbCols.push(idx);
		}
	}
	buckets.rFbEnds.push(buckets.rFbCols.length);
	buckets.rFbLabels.push(mapping.fallbackLabel);
	buckets.ops[targetIndex] = packMigrationOp(OP_DERIVE_CHOICE, slot);
}

function createBuckets(count: number): CompileBuckets {
	return {
		ops: new Uint32Array(count),
		valueMaps: Array.from<Readonly<Record<string, string>> | undefined>({
			length: count,
		}),
		cSrc: [],
		cGuard: [],
		cGuardValues: [],
		rOffer: [],
		rOfferValues: [],
		rOfferLabels: [],
		rFbStarts: [],
		rFbEnds: [],
		rFbCols: [],
		rFbLabels: [],
	};
}

function freezeProgram(buckets: CompileBuckets): CompiledMigrationProgram {
	return {
		ops: buckets.ops,
		valueMaps: buckets.valueMaps,
		condCopyRules: {
			srcCol: Int32Array.from(buckets.cSrc),
			guardCol: Int32Array.from(buckets.cGuard),
			guardValues: buckets.cGuardValues,
		},
		deriveRules: {
			offerCol: Int32Array.from(buckets.rOffer),
			offerValues: buckets.rOfferValues,
			offerLabels: buckets.rOfferLabels,
			fallbackStarts: Int32Array.from(buckets.rFbStarts),
			fallbackEnds: Int32Array.from(buckets.rFbEnds),
			fallbackCols: Int32Array.from(buckets.rFbCols),
			fallbackLabels: buckets.rFbLabels,
		},
	};
}

export function compileMigrationProgram(
	sourceHeaders: readonly string[],
	targetHeaders: readonly string[],
	mappings: ReadonlyMap<string, SheetColumnMapping>,
): CompiledMigrationProgram {
	const headerIndex = buildHeaderIndex(sourceHeaders);
	const buckets = createBuckets(targetHeaders.length);
	for (let t = 0; t < targetHeaders.length; t += 1) {
		const header = targetHeaders[t] ?? "";
		const mapping = mappings.get(header) ?? {
			kind: "same" as const,
			sourceHeader: header,
		};
		if (mapping.kind === "empty") {
			buckets.ops[t] = OP_EMPTY;
		} else if (mapping.kind === "same" || mapping.kind === "rename") {
			emitCopyOp(buckets, headerIndex, mapping, t);
		} else if (mapping.kind === "conditional_copy") {
			emitCondCopyOp(buckets, headerIndex, mapping, t);
		} else {
			emitDeriveOp(buckets, headerIndex, mapping, t);
		}
	}
	return freezeProgram(buckets);
}
