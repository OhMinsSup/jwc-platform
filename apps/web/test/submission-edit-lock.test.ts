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
		expect(lockedFieldIds(retreatDefinition())).toStrictEqual(["phone"]);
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
