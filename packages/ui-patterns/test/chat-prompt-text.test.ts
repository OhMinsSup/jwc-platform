import type { FieldDef } from "@jwc/form-core/definition/fields";
import { describe, expect, it } from "vite-plus/test";

import {
	agentIntroFor,
	formatAgentIntroLines,
} from "../src/chat/chat-prompt-text";

describe("에이전트 안내 문구 줄바꿈", () => {
	it("한 줄로 이어진 여러 문장을 문장 단위로 줄바꿈한다", () => {
		expect(
			formatAgentIntroLines(
				"신청 완료 안내와 수정 링크를 문자로 보내드려요. 본인 휴대전화 번호를 입력해 주세요.",
			),
		).toBe(
			"신청 완료 안내와 수정 링크를 문자로 보내드려요.\n본인 휴대전화 번호를 입력해 주세요.",
		);
		expect(
			formatAgentIntroLines(
				"이동 수단을 함께 조율해요. 차량 지원이 가능하거나 픽업이 필요하면 선택해 주세요. 해당 없으면 건너뛰셔도 돼요.",
			),
		).toBe(
			"이동 수단을 함께 조율해요.\n차량 지원이 가능하거나 픽업이 필요하면 선택해 주세요.\n해당 없으면 건너뛰셔도 돼요.",
		);
	});

	it("숫자 뒤 마침표나 괄호 보충 설명은 억지로 줄바꿈하지 않는다", () => {
		expect(
			formatAgentIntroLines("출발 예정 시각을 선택해 주세요. (30분 단위)"),
		).toBe("출발 예정 시각을 선택해 주세요. (30분 단위)");
		expect(formatAgentIntroLines("2027. 01. 14. 1. 이름을 적어 주세요.")).toBe(
			"2027. 01. 14. 1. 이름을 적어 주세요.",
		);
	});

	it("이미 줄바꿈된 설명은 유지하고, 기본 전화·선택 질문 안내도 줄바꿈한다", () => {
		const phone: FieldDef = {
			id: "phone",
			type: "phone",
			label: "전화번호",
			required: true,
		};
		const optionalText: FieldDef = {
			id: "note",
			type: "short_text",
			label: "메모",
			required: false,
			maxLength: 50,
		};
		expect(agentIntroFor(phone)).toBe(
			"신청 완료 안내와 수정 링크를 문자로 보내드려요.\n본인 휴대전화 번호를 입력해 주세요.",
		);
		expect(agentIntroFor(optionalText)).toBe(
			"정확한 확인을 위해 메모를 입력해 주세요.\n해당 없으면 건너뛰셔도 돼요.",
		);
		expect(
			agentIntroFor({
				...phone,
				description: "첫째 줄이에요.\n둘째 줄이에요.",
			}),
		).toBe("첫째 줄이에요.\n둘째 줄이에요.");
	});
});
