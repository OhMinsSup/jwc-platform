// @vitest-environment jsdom
import { act, createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import {
	clearDraft,
	readDraft,
	readDraftEdit,
	seedDraft,
	setDraftAnswer,
	setDraftSkipped,
	useDraft,
} from "../src/features/form-engine/store";

const DRAFT_KEY = "jwc-form-drafts:retreat";

function Probe() {
	const draft = useDraft("retreat");
	return createElement("span", null, String(draft.name ?? ""));
}

describe("신청서 초안 저장소 (동기 localStorage)", () => {
	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		localStorage.clear();
	});

	afterEach(() => {
		localStorage.clear();
		vi.unstubAllGlobals();
	});

	it("서버 렌더는 빈 초안이고, 하이드레이션 뒤 저장된 답으로 바뀐다", async () => {
		localStorage.setItem(DRAFT_KEY, JSON.stringify({ name: "홍길동" }));
		const container = document.createElement("div");
		container.innerHTML = renderToString(createElement(Probe));
		expect(container.textContent).toBe("");
		const errors = vi.spyOn(console, "error").mockImplementation(() => {
			// 하이드레이션 불일치가 있으면 여기에 기록된다
		});
		await act(async () => {
			hydrateRoot(container, createElement(Probe));
			await Promise.resolve();
		});
		expect(container.textContent).toBe("홍길동");
		expect(errors).not.toHaveBeenCalled();
		errors.mockRestore();
	});

	it("답 쓰기·지우기가 jwc-form-drafts:<slug> 키에 바로 반영된다", () => {
		setDraftAnswer("retreat", "name", "김철수");
		expect(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}")).toStrictEqual({
			name: "김철수",
		});
		setDraftAnswer("retreat", "name", undefined);
		expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
		expect(readDraft("retreat")).toStrictEqual({});
	});

	it("seedDraft는 초안을 저장된 답으로 바꾸고 건너뛴 기록을 지우며 수정 연결을 남긴다", () => {
		setDraftAnswer("retreat", "name", "작성 중");
		setDraftSkipped("retreat", ["memo"]);
		const edit = {
			submissionId: "sub_1234567890",
			masked: { phone: "010-****-5678" },
		};
		seedDraft("retreat", { name: "홍길동" }, edit);

		expect(readDraft("retreat")).toStrictEqual({ name: "홍길동" });
		expect(readDraftEdit("retreat")).toStrictEqual(edit);
		expect(localStorage.getItem(`${DRAFT_KEY}:skipped`)).toBeNull();
		expect(
			JSON.parse(localStorage.getItem(`${DRAFT_KEY}:edit`) ?? "{}"),
		).toStrictEqual(edit);
	});

	it("clearDraft는 답·건너뛴 기록·수정 연결을 모두 지운다 (다음 제출은 새 신청)", () => {
		seedDraft(
			"retreat",
			{ name: "홍길동" },
			{ submissionId: "sub_1234567890", masked: {} },
		);
		setDraftSkipped("retreat", ["memo"]);
		clearDraft("retreat");
		expect(readDraft("retreat")).toStrictEqual({});
		expect(readDraftEdit("retreat")).toBeNull();
		expect(
			Object.keys(localStorage).filter((key) => key.startsWith(DRAFT_KEY)),
		).toStrictEqual([]);
	});

	it("깨진 수정 연결 값은 무시한다", () => {
		localStorage.setItem(`${DRAFT_KEY}:edit`, JSON.stringify({ masked: 1 }));
		expect(readDraftEdit("retreat")).toBeNull();
	});
});
