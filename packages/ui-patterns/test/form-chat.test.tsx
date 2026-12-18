// @vitest-environment jsdom
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ChatView } from "../src/chat/chat-view";
import { FormStepView } from "../src/form/form-view";

const DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "패키지 단위 신청서",
	description: "테스트용 설명",
	timezone: "Asia/Seoul",
	identity: { fieldId: "name" },
	presentation: {
		mode: "chat",
		assistantName: "안내 에이전트",
		welcomeMessage: "반갑습니다!",
	},
	fields: [
		{
			id: "attend",
			type: "boolean",
			label: "참석하시나요?",
			required: true,
			trueLabel: "참석합니다",
			falseLabel: "불참합니다",
		},
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			maxLength: 20,
		},
	],
	pages: [
		{
			id: "main",
			title: "기본 정보",
			fieldIds: ["attend", "name"],
		},
	],
};

const PHONE_DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "연락처 검증 테스트",
	description: "",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	presentation: { mode: "chat" },
	fields: [
		{
			id: "phone",
			type: "phone",
			label: "연락처",
			required: true,
		},
	],
	pages: [
		{
			id: "main",
			title: "연락처",
			fieldIds: ["phone"],
		},
	],
};

function ChatHarness({
	definition = DEFINITION,
	onSubmit,
}: {
	definition?: FormDefinition;
	onSubmit: (answers: Answers) => void;
}) {
	const [answers, setAnswers] = useState<Answers>({});
	return (
		<ChatView
			answers={answers}
			asHeading
			assistantName="안내 에이전트"
			definition={definition}
			onSetAnswer={(fieldId: string, value: AnswerValue | undefined) =>
				setAnswers((prev) =>
					value === undefined
						? Object.fromEntries(
								Object.entries(prev).filter(([key]) => key !== fieldId),
							)
						: { ...prev, [fieldId]: value },
				)
			}
			onSubmit={(resolved) => onSubmit(resolved)}
			submitState={{ error: null, pending: false, ready: true }}
		/>
	);
}

function PhoneFormHarness() {
	const [answers, setAnswers] = useState<Answers>({});
	const [errors, setErrors] = useState<Record<string, string>>({});
	return (
		<FormStepView
			answers={answers}
			definition={PHONE_DEFINITION}
			errors={errors}
			onClearError={(fieldId) =>
				setErrors((prev) =>
					Object.fromEntries(
						Object.entries(prev).filter(([key]) => key !== fieldId),
					),
				)
			}
			onErrors={(next) => setErrors(next)}
			onSetAnswer={(fieldId, value) =>
				setAnswers((prev) =>
					value === undefined ? prev : { ...prev, [fieldId]: value },
				)
			}
			onStepChange={() => {}}
			onSubmit={() => {}}
			step={{ kind: "page", pageId: "main" }}
			submitState={{ error: null, pending: false, ready: true }}
		/>
	);
}

describe("@jwc/ui-patterns form & chat 모듈", () => {
	afterEach(cleanup);

	it("ChatView는 앱·저장소 없이 제어형으로 대화를 진행하고 제출 콜백을 호출한다", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn<(answers: Answers) => void>();
		const { container } = render(<ChatHarness onSubmit={onSubmit} />);

		expect(
			screen.getByRole("heading", { name: "패키지 단위 신청서" }),
		).toBeDefined();
		expect(screen.getByRole("progressbar", { name: "진행률" })).toBeDefined();
		await user.click(screen.getByRole("radio", { name: /참석합니다/u }));
		expect(
			container.querySelector(
				'.ob-bubble-agent[data-responding="true"] .ob-typing-dots',
			),
		).not.toBeNull();
		await user.type(screen.getByLabelText("이름"), "이영희");
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		await user.click(screen.getByRole("button", { name: "제출하기" }));

		expect(onSubmit).toHaveBeenCalledWith({ attend: true, name: "이영희" });
	});

	it("FormStepView는 제어형으로 필수 오류를 표시하고 유효하면 다음 단계로 넘긴다", async () => {
		const user = userEvent.setup();
		const onStepChange = vi.fn<(step: PageStep) => void>();
		const onErrors = vi.fn<(errors: Record<string, string>) => void>();
		const onClearError = vi.fn<(fieldId: string) => void>();
		const onSetAnswer =
			vi.fn<(fieldId: string, value: AnswerValue | undefined) => void>();
		const onSubmit = vi.fn<() => void>();
		render(
			<FormStepView
				answers={{ attend: true }}
				definition={DEFINITION}
				errors={{}}
				onClearError={onClearError}
				onErrors={onErrors}
				onSetAnswer={onSetAnswer}
				onStepChange={onStepChange}
				onSubmit={onSubmit}
				step={{ kind: "page", pageId: "main" }}
				submitState={{ error: null, pending: false, ready: true }}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "다음" }));
		expect(onStepChange).not.toHaveBeenCalled();
		const reported = onErrors.mock.calls[0]?.[0];
		expect(reported?.name).toBeTypeOf("string");
	});

	it("FormStepView는 잘못된 전화번호 접두사를 즉시 경고하고 포커스 이탈 시 미완성 번호를 검증한다", async () => {
		const user = userEvent.setup();
		render(<PhoneFormHarness />);
		const input = screen.getByLabelText<HTMLInputElement>(/연락처/u);

		await user.type(input, "0100000");
		expect(screen.getByRole("alert").textContent).toContain(
			"올바른 휴대전화 번호",
		);

		await user.clear(input);
		await user.type(input, "0101234567");
		expect(input.value).toBe("010-1234-567");

		await user.tab();
		expect(screen.getByRole("alert").textContent).toContain(
			"올바른 휴대전화 번호",
		);

		await user.type(input, "8");
		expect(input.value).toBe("010-1234-5678");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("ChatView는 잘못된 전화번호 접두사를 즉시 경고하고 유효하지 않은 번호 제출을 막는다", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn<(answers: Answers) => void>();
		render(<ChatHarness definition={PHONE_DEFINITION} onSubmit={onSubmit} />);
		const input = screen.getByLabelText(/연락처/u);

		await user.type(input, "0212");
		expect(screen.getByRole("alert").textContent).toContain(
			"올바른 휴대전화 번호",
		);

		await user.clear(input);
		await user.type(input, "0101234567");
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		expect(screen.getByRole("alert").textContent).toContain(
			"올바른 휴대전화 번호",
		);
		expect(onSubmit).not.toHaveBeenCalled();

		await user.type(input, "8");
		expect(screen.queryByRole("alert")).toBeNull();
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		await user.click(screen.getByRole("button", { name: "제출하기" }));
		expect(onSubmit).toHaveBeenCalledWith({ phone: "01012345678" });
	});

	it("플로팅 대화 헤더에서 좌측 내비게이션 드로어를 열고, 별도 허브 팝업은 두지 않는다", async () => {
		const user = userEvent.setup();
		render(<ChatHarness onSubmit={vi.fn<(answers: Answers) => void>()} />);

		expect(
			screen.queryByRole("button", { name: /안내 에이전트 정보/u }),
		).toBeNull();

		await user.click(screen.getByRole("button", { name: "대화 메뉴 열기" }));
		expect(
			screen.getByRole("region", { name: "광림수도원 길찾기" }),
		).toBeDefined();
		expect(screen.queryByRole("region", { name: "입력한 답변" })).toBeNull();
		expect(screen.queryByRole("navigation", { name: "신청 단계" })).toBeNull();
	});

	it("에이전트는 설명 메시지를 먼저 한 글자씩 타이핑한 뒤 다음 메시지로 입력 타이틀을 이어서 보낸다", () => {
		vi.useFakeTimers();
		try {
			const def: FormDefinition = {
				...PHONE_DEFINITION,
				fields: [
					{
						id: "phone",
						type: "phone",
						label: "전화번호",
						description: "안내 문자를 받을 번호예요.",
						required: true,
					},
				],
			};
			const { container } = render(
				<ChatHarness
					definition={def}
					onSubmit={vi.fn<(answers: Answers) => void>()}
				/>,
			);
			const introBubble =
				container.querySelector<HTMLElement>(".ob-bubble-intro");
			const titleBubble =
				container.querySelector<HTMLElement>(".ob-bubble-title");
			expect(introBubble?.textContent).toContain("안내 문자를 받을 번호예요.");
			expect(titleBubble?.dataset.pending).toBe("true");
			act(() => {
				vi.advanceTimersByTime(100);
			});
			expect(
				introBubble?.querySelector('[aria-hidden="true"]')?.textContent?.length,
			).toBeGreaterThan(0);
			act(() => {
				vi.advanceTimersByTime(2500);
			});
			expect(titleBubble?.dataset.pending).toBeUndefined();
			expect(titleBubble?.textContent).toContain("전화번호");
		} finally {
			vi.useRealTimers();
		}
	});
});
