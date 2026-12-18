// @vitest-environment jsdom
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ChatReceiptView } from "../src/chat/chat-receipt-view";
import { ChatView } from "../src/chat/chat-view";

const DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "2027 겨울 수련회",
	description: "안내",
	timezone: "Asia/Seoul",
	identity: { fieldId: "name" },
	presentation: { mode: "chat", assistantName: "쭈리" },
	fields: [
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			maxLength: 20,
		},
	],
	pages: [{ id: "main", title: "기본 정보", fieldIds: ["name"] }],
};

function DrawerChatHarness(props: {
	initialAnswers?: Answers;
	isEditingSubmission?: boolean;
	onOpenLookup?: () => void;
	onReset: () => void;
	onSelectSubmission?: (id: string) => void;
}) {
	const [answers, setAnswers] = useState<Answers>(props.initialAnswers ?? {});
	return (
		<ChatView
			answers={answers}
			asHeading
			assistantName="쭈리"
			definition={DEFINITION}
			githubUrl="https://github.com/OhMinsSup/jwc-platform"
			isEditingSubmission={props.isEditingSubmission}
			onOpenLookup={props.onOpenLookup}
			onReset={() => {
				setAnswers({});
				props.onReset();
			}}
			onSelectSubmission={props.onSelectSubmission}
			onSetAnswer={(fieldId: string, value: AnswerValue | undefined) =>
				setAnswers((prev) =>
					value === undefined
						? Object.fromEntries(
								Object.entries(prev).filter(([k]) => k !== fieldId),
							)
						: { ...prev, [fieldId]: value },
				)
			}
			onSubmit={() => {}}
			submissions={[
				{ formTitle: "2027 겨울 수련회", submissionId: "sub-0001" },
			]}
			submitState={{ error: null, pending: false, ready: true }}
		/>
	);
}

describe("채팅 서랍 메뉴·초기화 확인·신청 내역 채팅방", () => {
	afterEach(cleanup);

	it("서랍에서 단계 목록·하단 허브·빈 초기화 버튼을 제거하고 길찾기·GitHub를 표시한다", async () => {
		const user = userEvent.setup();
		render(<DrawerChatHarness onReset={vi.fn<() => void>()} />);

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		expect(screen.queryByRole("navigation", { name: "신청 단계" })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "에이전트 정보 열기" }),
		).toBeNull();
		expect(screen.queryByRole("button", { name: "처음부터 다시" })).toBeNull();
		expect(
			screen
				.getByRole("link", { name: "GitHub 저장소 (새 창에서 열림)" })
				.getAttribute("href"),
		).toBe("https://github.com/OhMinsSup/jwc-platform");
		expect(
			screen.getByRole("link", { name: "네이버 지도에서 광림수도원 길찾기" }),
		).toBeDefined();
	});

	it("서랍의 내 신청 내역 카드에서 신청서 이동과 다른 기기 불러오기를 실행한다", async () => {
		const user = userEvent.setup();
		const onOpenLookup = vi.fn<() => void>();
		const onSelectSubmission = vi.fn<(id: string) => void>();
		render(
			<DrawerChatHarness
				onOpenLookup={onOpenLookup}
				onReset={vi.fn<() => void>()}
				onSelectSubmission={onSelectSubmission}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		await user.click(screen.getByRole("button", { name: /2027 겨울 수련회/u }));
		expect(onSelectSubmission).toHaveBeenCalledWith("sub-0001");

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		await user.click(
			screen.getByRole("button", { name: "다른 기기에서 신청했나요?" }),
		);
		expect(onOpenLookup).toHaveBeenCalledOnce();
	});

	it("답변이 있을 때 처음부터 다시를 누르면 확인 창을 띄우고 확인해야 초기화한다", async () => {
		const user = userEvent.setup();
		const onReset = vi.fn<() => void>();
		render(
			<DrawerChatHarness
				initialAnswers={{ name: "홍길동" }}
				onReset={onReset}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		const resetBtn = screen.getByRole<HTMLButtonElement>("button", {
			name: "처음부터 다시",
		});
		expect(resetBtn.disabled).toBe(false);
		await user.click(resetBtn);

		expect(screen.getByText("처음부터 다시 작성할까요?")).toBeDefined();
		expect(onReset).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "처음부터 시작" }));
		expect(onReset).toHaveBeenCalledOnce();
	});

	it("ChatReceiptView는 신청 내역을 채팅방 말풍선과 왼쪽 신청서 목록 서랍으로 렌더링한다", async () => {
		const user = userEvent.setup();
		const onSelect = vi.fn<(id: string) => void>();
		render(
			<ChatReceiptView
				account="국민 123-456"
				amount={65_000}
				assistantName="쭈리"
				currentSubmissionId="sub-0001"
				exemption={null}
				formTitle="2027 겨울 수련회"
				githubUrl="https://github.com/OhMinsSup/jwc-platform"
				items={[
					{ label: "이름", value: "홍길동" },
					{ label: "참석 유형", value: "전 일정" },
				]}
				onSelectSubmission={onSelect}
				paid={false}
				submissions={[
					{ formTitle: "2027 겨울 수련회", submissionId: "sub-0001" },
					{ formTitle: "청년부 소모임", submissionId: "sub-0002" },
				]}
				submittedAt="2026. 12. 19."
			/>,
		);

		expect(screen.getByRole("heading", { name: "신청 내역" })).toBeDefined();
		expect(screen.getByText("홍길동")).toBeDefined();
		expect(screen.getByText("65,000원")).toBeDefined();
		expect(screen.getByRole("button", { name: "계좌번호 복사" })).toBeDefined();

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		await user.click(screen.getByRole("button", { name: /청년부 소모임/u }));
		expect(onSelect).toHaveBeenCalledWith("sub-0002");
	});

	it("작성 중인 입력값을 자동 임시저장하고 복원하며 헤더에 임시저장 상태를 표시한다", async () => {
		const user = userEvent.setup();
		const onPendingChange =
			vi.fn<(fieldId: string, value: AnswerValue | undefined) => void>();
		render(
			<ChatView
				answers={{}}
				assistantName="쭈리"
				definition={DEFINITION}
				onSetAnswer={() => {}}
				onSubmit={() => {}}
				pending={{
					onChange: onPendingChange,
					value: { name: "임시이름" },
				}}
				submitState={{ error: null, pending: false, ready: true }}
			/>,
		);

		const input = screen.getByRole<HTMLInputElement>("textbox");
		expect(input.value).toBe("임시이름");
		expect(screen.getByText("임시저장")).toBeDefined();

		await user.type(input, "!");
		expect(onPendingChange).toHaveBeenLastCalledWith("name", "임시이름!");
	});
});
