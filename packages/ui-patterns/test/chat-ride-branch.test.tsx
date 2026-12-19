// @vitest-environment jsdom
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { RETREAT_RIDE_FIELDS } from "@jwc/form-core/samples/retreat-ride";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ChatView } from "../src/chat/chat-view";

const RIDE_ORIGIN_FIELDS = RETREAT_RIDE_FIELDS.filter(
	(field) =>
		field.id === "ride_mode" ||
		field.id === "ride_origin" ||
		field.id === "ride_origin_other" ||
		field.id === "pickup_place" ||
		field.id === "pickup_station",
);

const RIDE_ORIGIN_DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "차량 지원 상세 분기",
	description: "",
	timezone: "Asia/Seoul",
	identity: { fieldId: "ride_origin" },
	presentation: { mode: "chat" },
	fields: [...RIDE_ORIGIN_FIELDS],
	pages: [
		{
			id: "ride",
			title: "이동",
			fieldIds: RIDE_ORIGIN_FIELDS.map((field) => field.id),
		},
	],
};

function RideBranchHarness({
	onSubmit,
}: {
	onSubmit: (answers: Answers) => void;
}) {
	const [answers, setAnswers] = useState<Answers>({});
	return (
		<ChatView
			answers={answers}
			assistantName="안내 에이전트"
			definition={RIDE_ORIGIN_DEFINITION}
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

describe("차량 지원 출발 장소 상세 분기", () => {
	afterEach(cleanup);

	it("출발 장소에서 기타를 선택하면 상세 출발 장소 질문이 바로 이어진다", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn<(answers: Answers) => void>();
		render(<RideBranchHarness onSubmit={onSubmit} />);

		await user.click(screen.getByRole("radio", { name: /차량 지원 가능/u }));
		await user.click(
			screen.getByRole("radio", { name: /기타 \(직접 입력\)/u }),
		);

		await user.type(screen.getByLabelText("상세 출발 장소"), "판교역 1번 출구");
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		await user.click(screen.getByRole("button", { name: "제출하기" }));

		expect(onSubmit).toHaveBeenCalledWith({
			ride_mode: "offer",
			ride_origin: "other",
			ride_origin_other: "판교역 1번 출구",
		});
	});

	it("출발 장소에서 수인분당선 지하철역을 선택해도 상세 출발 장소 질문이 바로 이어진다", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn<(answers: Answers) => void>();
		render(<RideBranchHarness onSubmit={onSubmit} />);

		await user.click(screen.getByRole("radio", { name: /차량 지원 가능/u }));
		await user.click(
			screen.getByRole("radio", { name: /수인분당선 지하철역/u }),
		);

		await user.type(screen.getByLabelText("상세 출발 장소"), "죽전역 1번 출구");
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		await user.click(screen.getByRole("button", { name: "제출하기" }));

		expect(onSubmit).toHaveBeenCalledWith({
			ride_mode: "offer",
			ride_origin: "suin_bundang",
			ride_origin_other: "죽전역 1번 출구",
		});
	});

	it("픽업 요청에서 수인분당선 지하철역을 선택하면 픽업 지하철역 질문이 바로 이어진다", async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn<(answers: Answers) => void>();
		render(<RideBranchHarness onSubmit={onSubmit} />);

		await user.click(screen.getByRole("radio", { name: /픽업 요청/u }));
		await user.click(
			screen.getByRole("radio", { name: /수인분당선 지하철역/u }),
		);

		await user.type(screen.getByLabelText("픽업 지하철역"), "야탑역 2번 출구");
		await user.click(screen.getByRole("button", { name: "답변 보내기" }));
		await user.click(screen.getByRole("button", { name: "제출하기" }));

		expect(onSubmit).toHaveBeenCalledWith({
			ride_mode: "pickup",
			pickup_place: "suin_bundang",
			pickup_station: "야탑역 2번 출구",
		});
	});
});
