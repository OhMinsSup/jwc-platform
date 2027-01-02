import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { describe, expect, it } from "vite-plus/test";

import {
	lockedEditDefinition,
	lockedFieldIds,
	splitEditDraft,
	withLockedAnswers,
} from "../src/features/submissions/domain/edit-lock";

function retreatDefinition() {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

const STORED = { name: "홍길동", phone: "010-1234-5678", gender: "male" };

describe(lockedFieldIds, () => {
	it("식별 질문과 전화번호 질문을 잠근다", () => {
		expect(lockedFieldIds(retreatDefinition(), STORED)).toStrictEqual([
			"phone",
		]);
	});
});

/** 식별 질문(phone) 말고도 선택 전화번호를 묻는 폼 */
function definitionWithSecondPhone() {
	const definition = retreatDefinition();
	return {
		...definition,
		fields: [
			...definition.fields,
			{
				id: "companion_phone",
				type: "phone" as const,
				label: "동행 연락처",
				required: true,
			},
		],
	};
}

describe("답이 없던 전화번호 질문", () => {
	const definition = definitionWithSecondPhone();

	it("수정하면서 새로 답할 수 있고, 답이 있으면 잠근다", () => {
		const sent = { companion_phone: "010-1111-2222", phone: "010-9999-9999" };
		expect(withLockedAnswers(definition, sent, STORED)).toStrictEqual({
			companion_phone: "010-1111-2222",
			phone: "010-1234-5678",
		});
		const stored = { ...STORED, companion_phone: "010-3333-4444" };
		expect(withLockedAnswers(definition, sent, stored)).toMatchObject({
			companion_phone: "010-3333-4444",
		});
	});

	it("화면에서도 안내문으로 바꾸지 않는다", () => {
		const { masked } = splitEditDraft(definition, STORED);
		const types = lockedEditDefinition(definition, masked).fields.map(
			({ id, type }) => [id, type] as const,
		);
		expect(types).toContainEqual(["companion_phone", "phone"]);
		expect(types).toContainEqual(["phone", "statement"]);
	});
});

describe(splitEditDraft, () => {
	it("잠긴 질문의 원본은 초안에서 빼고 가린 값만 따로 돌려준다", () => {
		const draft = splitEditDraft(retreatDefinition(), STORED);
		expect(draft.answers).toStrictEqual({ name: "홍길동", gender: "male" });
		expect(draft.masked).toStrictEqual({ phone: "010-****-5678" });
		expect(JSON.stringify(draft)).not.toContain("1234");
	});
});

describe(lockedEditDefinition, () => {
	it("잠긴 질문을 같은 id의 안내문으로 바꿔 입력·검증 대상에서 뺀다", () => {
		const definition = retreatDefinition();
		const locked = lockedEditDefinition(definition, {
			phone: "010-****-5678",
		});
		const phone = locked.fields.find((field) => field.id === "phone");
		expect(phone?.type).toBe("statement");
		expect(phone?.description).toContain("010-****-5678");
		expect(locked.pages).toStrictEqual(definition.pages);
		expect(
			locked.fields.filter((field) => field.type === "statement"),
		).toHaveLength(
			definition.fields.filter((field) => field.type === "statement").length +
				1,
		);
	});
});

describe(withLockedAnswers, () => {
	it("잠긴 질문은 클라이언트가 보낸 값 대신 저장된 값을 쓴다", () => {
		const merged = withLockedAnswers(
			retreatDefinition(),
			{ name: "김철수", phone: "010-9999-9999" },
			STORED,
		);
		expect(merged).toStrictEqual({ name: "김철수", phone: "010-1234-5678" });
	});

	it("보내지 않은 잠긴 질문도 저장된 값으로 채운다", () => {
		expect(
			withLockedAnswers(retreatDefinition(), { name: "김철수" }, STORED),
		).toStrictEqual({ name: "김철수", phone: "010-1234-5678" });
	});
});
