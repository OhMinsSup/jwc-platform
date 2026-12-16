import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type {
	FormDefinition,
	FormPresentationMode,
} from "@jwc/form-core/definition/definition";
import { FormRow, Section } from "@jwc/ui-patterns/components/form-controls";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { Input } from "@jwc/ui/components/input";
import { Textarea } from "@jwc/ui/components/textarea";

import { BRAND_NAME } from "../../../../platform/brand";
import { useEditorActions, useEditorIssues } from "../editor-context";
import { settingsDomId } from "./shared";

const MODE_SEGMENTS: { label: string; value: FormPresentationMode }[] = [
	{ value: "form", label: "폼 (기본)" },
	{ value: "chat", label: "에이전트 채팅" },
];

const MODE_DESCRIPTIONS: Record<FormPresentationMode, string> = {
	form: "질문을 페이지 단위로 묶어 한 화면에 보여줍니다.",
	chat: "에이전트가 질문을 하나씩 대화하듯 묻고, 신청자가 말풍선·선택 카드로 답합니다.",
};

function ChatPersonaFields({ definition }: { definition: FormDefinition }) {
	const { dispatch } = useEditorActions();
	const { presentation } = definition;
	const update = (patch: { assistantName?: string; welcomeMessage?: string }) =>
		dispatch({ type: "presentation/update", patch });
	return (
		<div className="border-rule space-y-4 border-t pt-4">
			<FormRow
				hint={`채팅 상단과 말풍선에 표시할 이름입니다. 비우면 '${BRAND_NAME}'을 사용합니다.`}
				label="에이전트 이름"
			>
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						id={ids.inputId}
						maxLength={40}
						onChange={(event) =>
							update({ assistantName: event.target.value || undefined })
						}
						placeholder={BRAND_NAME}
						value={presentation?.assistantName ?? ""}
					/>
				)}
			</FormRow>
			<FormRow
				hint="대화를 시작할 때 에이전트가 건네는 첫 인사말입니다. 비우면 기본 정보의 소개 문구를 사용합니다."
				label="첫 인사말"
			>
				{(ids) => (
					<Textarea
						aria-describedby={ids.describedBy}
						id={ids.inputId}
						maxLength={500}
						onChange={(event) =>
							update({ welcomeMessage: event.target.value || undefined })
						}
						placeholder={
							definition.description ??
							"안녕하세요! 몇 가지만 답해 주시면 신청이 완료됩니다."
						}
						rows={2}
						value={presentation?.welcomeMessage ?? ""}
					/>
				)}
			</FormRow>
		</div>
	);
}

/**
 * 공개 신청 화면 표시 방식: 기본 폼 / 에이전트 채팅.
 * 채팅 모드일 때만 진행자 이름과 첫 인사말을 선택적으로 지정할 수 있다.
 */
export function PresentationSection({
	definition,
}: {
	definition: FormDefinition;
}) {
	const { dispatch } = useEditorActions();
	const issues = useEditorIssues();
	const mode = presentationModeOf(definition);

	return (
		<Section
			description="신청자가 실제로 보게 될 입력 화면의 형태를 고릅니다. 미리보기에서 바로 확인할 수 있습니다."
			id={settingsDomId("presentation")}
			issues={issues.bySection.get("presentation")}
			title="화면 표시 방식"
		>
			<div className="space-y-2">
				<SegmentedControl
					label="화면 표시 방식"
					onChange={(next) =>
						dispatch({ type: "presentation/mode", mode: next })
					}
					segments={MODE_SEGMENTS}
					value={mode}
				/>
				<p className="text-muted-foreground type-label2">
					{MODE_DESCRIPTIONS[mode]}
				</p>
			</div>
			{mode === "chat" && <ChatPersonaFields definition={definition} />}
		</Section>
	);
}
