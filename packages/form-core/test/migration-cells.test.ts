import { describe, expect, it } from "vite-plus/test";

import type { SheetCell } from "../src/sheet/cells";
import { createRowMigrator } from "../src/sheet/migration-cells";
import type { MigratedCell } from "../src/sheet/migration-cells";
import type { SheetColumnMapping } from "../src/sheet/migration-rules";

const SOURCE = ["이름", "차량", "메모"];

function migrate(mapping: SheetColumnMapping, cells: readonly SheetCell[]) {
	const out: MigratedCell[] = [];
	const converted = createRowMigrator(
		SOURCE,
		["새 열"],
		new Map([["새 열", mapping]]),
	)(cells, out);
	return { converted, value: out[0] };
}

const onlyWithCar = {
	kind: "conditional_copy",
	sourceHeader: "메모",
	when: { header: "차량", match: "only", values: ["예"] },
	description: "",
} as const satisfies SheetColumnMapping;
const exceptWithCar = {
	...onlyWithCar,
	when: { ...onlyWithCar.when, match: "skip" },
} as const satisfies SheetColumnMapping;
const ride = {
	kind: "derive_choice",
	offerHeader: "차량",
	offerValues: ["예"],
	offerLabel: "제공",
	fallbackHeaders: ["메모", "없는 열"],
	fallbackLabel: "필요",
	description: "",
} as const satisfies SheetColumnMapping;
const renamed = {
	kind: "rename",
	sourceHeader: "차량",
	valueMap: { 예: "참석" },
} as const satisfies SheetColumnMapping;

describe(createRowMigrator, () => {
	it.each<[string, SheetColumnMapping, SheetCell[], MigratedCell, number]>([
		["이름 바꾼 열", renamed, ["", "아니요", ""], "아니요", 1],
		["값을 바꾸는 열", renamed, ["", " 예 ", ""], "참석", 1],
		["빈칸은 변환으로 세지 않는다", renamed, ["", " ", ""], "", 0],
		["숫자 0은 빈칸이 아니다", renamed, ["", 0, ""], 0, 1],
		["체크박스는 글자로", renamed, ["", true, ""], "true", 1],
		["조건에 맞을 때만", onlyWithCar, ["", "예", "역"], "역", 1],
		["조건에 안 맞으면 비운다", onlyWithCar, ["", "", "역"], "", 0],
		["조건에 맞으면 뺀다", exceptWithCar, ["", "예", "역"], "", 0],
		["조건에 안 맞을 때만", exceptWithCar, ["", "", "역"], "역", 1],
		["제공하는 사람", ride, ["", "예", "역"], "제공", 1],
		["다른 열에 내용이 있는 사람", ride, ["", "", "역"], "필요", 1],
		["근거가 없는 사람", ride, ["", "", ""], "", 0],
	])("%s", (_name, mapping, cells, value, converted) => {
		expect(migrate(mapping, cells)).toStrictEqual({ converted, value });
	});

	it("매핑이 없는 열은 이름이 같은 열을 옮기고, 원본에 없으면 비운다", () => {
		const out: MigratedCell[] = [];
		const migrateRow = createRowMigrator(
			["이름", "이름"],
			["새 열", "이름"],
			new Map(),
		);
		expect(migrateRow(["첫째", "둘째"], out)).toBe(0);
		expect(out).toStrictEqual(["", "첫째"]);
	});
});
