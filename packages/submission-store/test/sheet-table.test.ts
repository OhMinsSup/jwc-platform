import { validateAnswers } from "@jwc/form-core/answers/validate";
import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { FakeSheets } from "@jwc/google/testing";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { ensureSheetLayout } from "../src/google-sheets/sheet-layout";
import {
	readAllRecords,
	readRecord,
	SheetLayoutError,
	writePaidCell,
	writeRecord,
} from "../src/google-sheets/sheet-table";

const TAB = "retreat";
const NOW = Date.UTC(2026, 4, 1, 3, 0, 0);

function definition(): FormDefinition {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

function record(id: string, overrides: Record<string, unknown> = {}) {
	const validation = validateAnswers(definition(), {
		is_vip: false,
		name: "홍길동",
		phone: "010-1234-5678",
		gender: "male",
		age_group: "y95",
		stay_type: "full",
		tf_team: ["praise"],
		...overrides,
	});
	if (!validation.ok) {
		throw new Error(JSON.stringify(validation.errors));
	}
	return {
		id,
		submittedAt: NOW,
		paid: false,
		answers: validation.answers,
	};
}

describe("시트 저장소 (Sheets as DB)", () => {
	let sheets: FakeSheets;
	beforeEach(() => {
		sheets = new FakeSheets();
	});

	it("탭이 없으면 만들고 헤더/고정행/드롭다운을 준비한다", async () => {
		const headers = await ensureSheetLayout(sheets, TAB, definition());
		expect(sheets.tabs.get(TAB)?.[0]).toStrictEqual(headers);
		expect(headers.slice(0, 2)).toStrictEqual(["ID", "신청일시"]);
		expect(
			sheets.batchRequests.some((r) =>
				JSON.stringify(r).includes("ONE_OF_LIST"),
			),
		).toBe(true);
	});

	it("같은 레코드를 두 번 써도 행이 하나다 (재시도 멱등)", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		await writeRecord(
			sheets,
			TAB,
			definition(),
			record("s1", { name: "김철수" }),
		);
		const grid = sheets.tabs.get(TAB) ?? [];
		expect(grid).toHaveLength(2);
		const stored = await readRecord(sheets, TAB, definition(), "s1");
		expect(stored?.answers.name).toBe("김철수");
	});

	it("기존 행 갱신은 탭 정보를 읽지 않고, 새 행 추가만 표 ID를 읽는다", async () => {
		await ensureSheetLayout(sheets, TAB, definition());
		let listed = 0;
		const listSheets = sheets.listSheets.bind(sheets);
		sheets.listSheets = () => {
			listed += 1;
			return listSheets();
		};
		await writeRecord(sheets, TAB, definition(), record("s1"));
		expect(listed).toBe(1);
		await writeRecord(
			sheets,
			TAB,
			definition(),
			record("s1", { name: "김철수" }),
		);
		expect(listed).toBe(1);
	});

	it("운영자가 열 순서를 바꾸고 메모 열을 추가해도 메모를 보존하며 갱신한다", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		const grid = sheets.tabs.get(TAB) ?? [];
		for (const row of grid) {
			row.reverse();
			row.push(row === grid[0] ? "메모" : "중요");
		}
		await writeRecord(
			sheets,
			TAB,
			definition(),
			record("s1", {
				stay_type: "day",
				ride_mode: "pickup",
				pickup_date: "2027-01-15",
				pickup_time: "19:00",
				pickup_place: "gyeonggi_gwangju",
			}),
		);
		const parsed = await readRecord(sheets, TAB, definition(), "s1");
		expect(parsed?.answers.stay_type).toBe("day");
		expect(parsed?.answers.pickup_date).toBe("2027-01-15");
		expect(parsed?.answers.pickup_time).toBe("19:00");
		expect(grid[1]?.at(-1)).toBe("중요");
	});

	it("정의에 새 필드가 생기면 기존 열 뒤에 헤더를 추가한다", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		const extended = parseFormDefinition({
			...retreat2026Definition,
			fields: [
				...retreat2026Definition.fields,
				{ id: "memo", type: "short_text", label: "남길 말" },
			],
			pages: retreat2026Definition.pages.map((p) =>
				p.id === "support" ? { ...p, fieldIds: [...p.fieldIds, "memo"] } : p,
			),
		});
		if (!extended.ok) {
			throw new Error("extended invalid");
		}
		await writeRecord(sheets, TAB, extended.definition, {
			...record("s2"),
			answers: { ...record("s2").answers, memo: "잘 부탁드려요" },
		});
		expect(sheets.tabs.get(TAB)?.[0]?.at(-1)).toBe("남길 말");
		const all = await readAllRecords(sheets, TAB, extended.definition);
		expect(all.map((row) => row.id)).toStrictEqual(["s1", "s2"]);
		expect(all[1]?.answers.memo).toBe("잘 부탁드려요");
	});

	it("회귀: 운영자가 탭을 삭제해도 다음 쓰기에서 탭과 헤더를 다시 만든다", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		sheets.tabs.delete(TAB);
		await writeRecord(sheets, TAB, definition(), record("s1"));
		expect(sheets.tabs.get(TAB)).toHaveLength(2);
	});

	it("납입여부 셀만 갱신한다", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		await writePaidCell(sheets, TAB, "s1", true);
		const stored = await readRecord(sheets, TAB, definition(), "s1");
		expect(stored?.paid).toBe(true);
	});

	it("회비 면제(VIP) → 일반 재제출 시 납입여부가 '면제' → '미납'으로 돌아가고 초대자는 비워진다", async () => {
		const def = definition();
		await writeRecord(
			sheets,
			TAB,
			def,
			record("s1", { is_vip: true, inviter: "김친구" }),
		);
		const grid = sheets.tabs.get(TAB) ?? [];
		const headers = (grid[0] ?? []).map(String);
		const paidCol = headers.indexOf("납입여부");
		const inviterCol = headers.indexOf("초대자");
		expect(grid[1]?.[paidCol]).toBe("면제");
		expect(grid[1]?.[inviterCol]).toBe("김친구");

		await writeRecord(sheets, TAB, def, {
			...record("s1", { is_vip: false }),
			paid: undefined,
		});
		expect(grid[1]?.[paidCol]).toBe("미납");
		expect(grid[1]?.[inviterCol]).toBe("");
	});

	it("일반 납입은 일반 재제출에서 보존되고, VIP 재제출에서는 '면제'로 갱신된다", async () => {
		const def = definition();
		await writeRecord(sheets, TAB, def, record("s1", { is_vip: false }));
		await writePaidCell(sheets, TAB, "s1", true);
		const grid = sheets.tabs.get(TAB) ?? [];
		const headers = (grid[0] ?? []).map(String);
		const paidCol = headers.indexOf("납입여부");
		const inviterCol = headers.indexOf("초대자");

		await writeRecord(sheets, TAB, def, {
			...record("s1", { is_vip: false, name: "김철수" }),
			paid: undefined,
		});
		expect(grid[1]?.[paidCol]).toBe("납입");

		await writeRecord(sheets, TAB, def, {
			...record("s1", { is_vip: true, inviter: "박친구" }),
			paid: undefined,
		});
		expect(grid[1]?.[paidCol]).toBe("면제");
		expect(grid[1]?.[inviterCol]).toBe("박친구");
	});

	it("없는 응답의 납입 갱신은 false (행을 만들지 않는다)", async () => {
		await ensureSheetLayout(sheets, TAB, definition());
		await expect(writePaidCell(sheets, TAB, "nope", true)).resolves.toBe(false);
		expect(sheets.tabs.get(TAB)).toHaveLength(1);
	});

	it("납입여부 컬럼이 지워졌으면 레이아웃 오류", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		const grid = sheets.tabs.get(TAB) ?? [];
		const paidIndex = grid[0]?.indexOf("납입여부") ?? -1;
		for (const row of grid) {
			row.splice(paidIndex, 1);
		}
		await expect(writePaidCell(sheets, TAB, "s1", true)).rejects.toBeInstanceOf(
			SheetLayoutError,
		);
	});

	it("같은 응답 ID 행이 둘이면 목록에는 첫 행만 나온다", async () => {
		await writeRecord(sheets, TAB, definition(), record("s1"));
		const grid = sheets.tabs.get(TAB) ?? [];
		grid.push([...(grid[1] ?? [])]);
		const all = await readAllRecords(sheets, TAB, definition());
		expect(all).toHaveLength(1);
	});

	it("탭이 없으면 목록은 비어 있고 단건 조회는 null", async () => {
		await expect(
			readAllRecords(sheets, TAB, definition()),
		).resolves.toStrictEqual([]);
		await expect(
			readRecord(sheets, TAB, definition(), "s1"),
		).resolves.toBeNull();
	});
});
