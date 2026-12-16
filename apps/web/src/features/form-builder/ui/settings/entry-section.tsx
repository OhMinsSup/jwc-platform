import { anchorChoices } from "@jwc/form-builder/derive";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { Section } from "@jwc/ui-patterns/components/form-controls";
import { LabeledSwitch } from "@jwc/ui-patterns/components/pickers";
import { useMemo } from "react";

import {
	useEditorActions,
	useEditorIndex,
	useEditorIssues,
} from "../editor-context";
import { AnchorSelect, settingsDomId } from "./shared";

/**
 * 진입 질문(팝업): 신청 화면에 들어오면 첫 페이지보다 먼저 묻는 예/아니오 질문.
 * 예: "친구의 소개로 초대받은 VIP이신가요?" → 답에 따라 표시 조건으로 전용 질문·페이지를 보인다.
 */
export function EntrySection({ definition }: { definition: FormDefinition }) {
	const { dispatch } = useEditorActions();
	const index = useEditorIndex();
	const issues = useEditorIssues();
	const choices = useMemo(
		() => anchorChoices(definition, index, "entry"),
		[definition, index],
	);
	const enabled = definition.entry !== undefined;
	const toggle = (on: boolean) => {
		const first = choices.find((choice) => !choice.disabledReason);
		dispatch({
			type: "entry/set",
			fieldId: on ? (first?.field.id ?? "") : null,
		});
	};
	return (
		<Section
			action={
				<LabeledSwitch checked={enabled} label="사용" onChange={toggle} />
			}
			description="신청 화면에 들어오면 첫 페이지보다 먼저 팝업으로 묻습니다. 질문 제목이 팝업 제목, 설명이 본문, 예/아니오 문구가 버튼이 됩니다. 답에 따라 보일 질문·페이지는 표시 조건으로 정하세요."
			id={settingsDomId("entry")}
			issues={issues.bySection.get("entry")}
			title="진입 질문 (팝업)"
		>
			{enabled && (
				<AnchorSelect
					choices={choices}
					hint="필수이고 조건 없이 항상 보이는 예/아니오 질문. 첫 페이지의 첫 질문이어야 합니다"
					label="팝업으로 물을 질문"
					onChange={(fieldId) => dispatch({ type: "entry/set", fieldId })}
					value={definition.entry?.fieldId ?? ""}
				/>
			)}
		</Section>
	);
}
