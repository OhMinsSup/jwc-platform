import { describe, expect, it } from "vite-plus/test";

import { validateField } from "../src/answers/validate";
import {
	parseFormDefinition,
	presentationModeOf,
} from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import { formLayout } from "../src/definition/layout";
import { resolveConversation } from "../src/logic/conversation";

function makeDefinition(
	overrides: Partial<FormDefinition> = {},
): FormDefinition {
	return {
		schemaVersion: 1,
		title: "겨울 수련회 신청",
		description: "반가워요! 몇 가지만 답해 주시면 신청이 끝납니다.",
		timezone: "Asia/Seoul",
		identity: { fieldId: "phone" },
		fields: [
			{
				id: "is_vip",
				type: "boolean",
				label: "초청 VIP이신가요?",
				required: true,
				trueLabel: "네, 초청받았어요",
				falseLabel: "일반 신청이에요",
			},
			{
				id: "notice",
				type: "statement",
				label: "안내 사항",
				description: "연락처를 정확히 입력해 주세요.",
				required: false,
			},
			{
				id: "phone",
				type: "phone",
				label: "휴대전화 번호",
				required: true,
			},
			{
				id: "vip_memo",
				type: "short_text",
				label: "초청자 성함",
				required: true,
				maxLength: 100,
				showIf: { op: "equals", fieldId: "is_vip", value: true },
			},
			{
				id: "note",
				type: "long_text",
				label: "남길 말씀",
				required: false,
				maxLength: 500,
			},
		],
		pages: [
			{
				id: "page_intro",
				title: "기본 정보",
				fieldIds: ["is_vip", "notice", "phone"],
			},
			{
				id: "page_extra",
				title: "추가 정보",
				fieldIds: ["vip_memo", "note"],
			},
		],
		entry: { fieldId: "is_vip" },
		...overrides,
	};
}

function mustParse(input: FormDefinition): FormDefinition {
	const parsed = parseFormDefinition(input);
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	return parsed.definition;
}

describe("presentation 스키마와 기본값", () => {
	it("presentation을 생략한 기존 정의는 form 모드로 해석된다", () => {
		const definition = mustParse(makeDefinition());
		expect(presentationModeOf(definition)).toBe("form");
	});

	it("chat 모드와 에이전트 이름·인사말을 검증한다", () => {
		const definition = mustParse(
			makeDefinition({
				presentation: {
					mode: "chat",
					assistantName: "수련회 안내 도우미",
					welcomeMessage: "안녕하세요! 신청을 도와드릴게요.",
				},
			}),
		);
		expect(presentationModeOf(definition)).toBe("chat");
		expect(definition.presentation?.assistantName).toBe("수련회 안내 도우미");
	});

	it("에이전트 이름이 40자를 넘으면 검증에 실패한다", () => {
		const parsed = parseFormDefinition(
			makeDefinition({
				presentation: {
					mode: "chat",
					assistantName: "가".repeat(41),
				},
			}),
		);
		expect(parsed.ok).toBe(false);
	});
});

describe(resolveConversation, () => {
	const definition = makeDefinition();

	it("처음에는 진입 질문(첫 질문)을 활성 질문으로 내놓고 안내문은 이후에 자연스럽게 이어진다", () => {
		const first = resolveConversation(formLayout(definition), {});
		expect({
			stageKind: first.stage.kind,
			fieldId: first.stage.kind === "question" ? first.stage.field.id : null,
			isNewPage: first.stage.kind === "question" ? first.stage.isNewPage : null,
			transcript: first.transcript,
			progress: first.progress,
		}).toStrictEqual({
			stageKind: "question",
			fieldId: "is_vip",
			isNewPage: true,
			transcript: [],
			progress: { completed: 0, percent: 0, total: 3 },
		});

		const second = resolveConversation(formLayout(definition), {
			is_vip: false,
		});
		expect(
			second.transcript.map((turn) => [turn.kind, turn.field.id]),
		).toStrictEqual([
			["answered", "is_vip"],
			["statement", "notice"],
		]);
		expect(second.stage.kind === "question" && second.stage.field.id).toBe(
			"phone",
		);
	});

	it("조건 분기(showIf)가 열리면 새 질문을 자동으로 대화에 포함하고, 선택 질문을 건너뛰면 확인 단계로 간다", () => {
		const vipFlow = resolveConversation(formLayout(definition), {
			is_vip: true,
			phone: "01012345678",
		});
		expect(vipFlow.stage.kind === "question" && vipFlow.stage.field.id).toBe(
			"vip_memo",
		);
		expect(vipFlow.progress).toStrictEqual({
			completed: 2,
			percent: 50,
			total: 4,
		});

		const review = resolveConversation(
			formLayout(definition),
			{ is_vip: true, phone: "01012345678", vip_memo: "홍길동" },
			{ skippedIds: new Set(["note"]) },
		);
		expect(review.stage).toStrictEqual({ kind: "review" });
		expect(review.progress).toStrictEqual({
			completed: 4,
			percent: 100,
			total: 4,
		});
		const lastTurn = review.transcript.at(-1);
		expect(lastTurn?.kind === "answered" && lastTurn.skipped).toBe(true);
	});

	it("이전 답변을 수정 중일 때는 해당 질문까지 기록을 잘라 보여주고 필수 질문은 skipped로 무시할 수 없다", () => {
		const editing = resolveConversation(
			formLayout(definition),
			{ is_vip: false, phone: "01012345678" },
			{ editingFieldId: "is_vip", skippedIds: new Set(["phone"]) },
		);
		expect({
			fieldId:
				editing.stage.kind === "question" ? editing.stage.field.id : null,
			isEditing: editing.stage.kind === "question" && editing.stage.isEditing,
			transcript: editing.transcript,
		}).toStrictEqual({
			fieldId: "is_vip",
			isEditing: true,
			transcript: [],
		});

		// 필수 질문(phone)을 skippedIds에 넣어도 완료 처리되지 않는다
		const requiredSkipped = resolveConversation(
			formLayout(definition),
			{ is_vip: false },
			{ skippedIds: new Set(["phone"]) },
		);
		expect(
			requiredSkipped.stage.kind === "question" &&
				requiredSkipped.stage.field.id,
		).toBe("phone");
	});

	it("조건부 숨김 필드는 페이지 요약·남은 필수 항목에서 제외되고, 수정 중에도 전체 답변 요약이 유지된다", () => {
		const review = resolveConversation(
			formLayout(definition),
			{ is_vip: false, phone: "01012345678", note: "감사합니다" },
			{},
		);
		expect(review.remainingRequired).toStrictEqual([]);
		expect(review.visiblePages).toStrictEqual([
			{
				id: "page_intro",
				title: "기본 정보",
				completed: 2,
				total: 2,
				firstFieldId: "is_vip",
			},
			{
				id: "page_extra",
				title: "추가 정보",
				completed: 1,
				total: 1,
				firstFieldId: "note",
			},
		]);

		const editingFirst = resolveConversation(
			formLayout(definition),
			{ is_vip: false, phone: "01012345678", note: "감사합니다" },
			{ editingFieldId: "is_vip" },
		);
		expect(
			editingFirst.stage.kind === "question" &&
				editingFirst.stage.questionIndex,
		).toBe(0);
		expect(
			editingFirst.answeredTurns.map((turn) => turn.field.id),
		).toStrictEqual(["is_vip", "phone", "note"]);
		expect(editingFirst.remainingRequired).toStrictEqual([]);
	});
});

describe(validateField, () => {
	const definition = makeDefinition();

	it("단일 질문만 검증하고 정규화된 답변을 반환한다", () => {
		const bad = validateField(
			formLayout(definition),
			{ phone: "123" },
			"phone",
		);
		expect(bad.ok).toBe(false);
		const good = validateField(
			formLayout(definition),
			{ phone: "010-1234-5678" },
			"phone",
		);
		expect(good).toStrictEqual({ ok: true, answers: { phone: "01012345678" } });
	});
});
