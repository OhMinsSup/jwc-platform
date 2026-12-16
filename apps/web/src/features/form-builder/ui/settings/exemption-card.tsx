import type { FieldChoice } from "@jwc/form-builder/derive";
import { DEFAULT_TEMPLATES } from "@jwc/form-builder/reducer-settings";
import type {
	ExemptionDef,
	FormDefinition,
	NotificationKind,
} from "@jwc/form-core/definition/definition";
import { FormRow } from "@jwc/ui-patterns/components/form-controls";
import { Input } from "@jwc/ui/components/input";
import { useMemo } from "react";

import { useEditorActions, useEditorIndex } from "../editor-context";
import { AnchorSelect, TemplateEditor, ToggleCard } from "./shared";

/** 회비 면제를 켤 때의 이름. 운영 데이터가 아니라 편집 편의용 초기값이다 */
const DEFAULT_EXEMPTION_LABEL = "면제";

/** 면제 응답 전용 알림 (없으면 기본 알림 문구를 보낸다) */
const EXEMPT_TEMPLATES: readonly { kind: NotificationKind; label: string }[] = [
	{ kind: "onCreate", label: "면제 신청 완료 알림" },
	{ kind: "onUpdate", label: "면제 수정 완료 알림" },
];

function useSetExemption() {
	const { dispatch } = useEditorActions();
	return (exemption: ExemptionDef | undefined) =>
		dispatch({ type: "exemption/set", exemption });
}

/** 기본 문구 대신 보낼 면제 전용 문구 하나 */
function ExemptTemplate({
	definition,
	exemption,
	spec,
}: {
	definition: FormDefinition;
	exemption: ExemptionDef;
	spec: (typeof EXEMPT_TEMPLATES)[number];
}) {
	const { dispatch } = useEditorActions();
	const template = exemption.notifications?.[spec.kind];
	const set = (next: string | null) =>
		dispatch({
			type: "exemption/notification",
			kind: spec.kind,
			template: next,
		});
	return (
		<ToggleCard
			checked={template !== undefined}
			hint="끄면 면제 응답에도 기본 알림 문구를 보냅니다"
			onChange={(on) => set(on ? DEFAULT_TEMPLATES[spec.kind] : null)}
			title={spec.label}
		>
			<TemplateEditor
				definition={definition}
				label="문구"
				onChange={set}
				value={template ?? ""}
			/>
		</ToggleCard>
	);
}

function ExemptionBody({
	choices,
	definition,
	exemption,
}: {
	choices: readonly FieldChoice[];
	definition: FormDefinition;
	exemption: ExemptionDef;
}) {
	const setExemption = useSetExemption();
	return (
		<>
			<AnchorSelect
				choices={choices}
				hint="이 예/아니오 질문에 '예'로 답하면 0원입니다 (예: 친구 초대 VIP)"
				label="면제 기준 질문"
				onChange={(fieldId) => setExemption({ ...exemption, fieldId })}
				value={exemption.fieldId}
			/>
			<FormRow
				hint="관리자 응답 목록과 신청 내역에 표시됩니다 (예: VIP)"
				label="면제 이름"
			>
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						id={ids.inputId}
						maxLength={30}
						onChange={(event) =>
							setExemption({ ...exemption, label: event.target.value })
						}
						value={exemption.label}
					/>
				)}
			</FormRow>
			{definition.contact &&
				EXEMPT_TEMPLATES.map((spec) => (
					<ExemptTemplate
						definition={definition}
						exemption={exemption}
						key={spec.kind}
						spec={spec}
					/>
				))}
		</>
	);
}

/** 회비 면제: 예/아니오 질문에 '예'로 답한 응답은 0원이고 납입을 기다리지 않는다 */
export function ExemptionCard({ definition }: { definition: FormDefinition }) {
	const index = useEditorIndex();
	const setExemption = useSetExemption();
	const choices = useMemo(
		() =>
			index.fields
				.filter((field) => field.type === "boolean")
				.map((field) => ({ field })),
		[index],
	);
	const exemption = definition.payment?.exemption;
	const toggle = (on: boolean) =>
		setExemption(
			on
				? {
						fieldId: choices[0]?.field.id ?? "",
						label: DEFAULT_EXEMPTION_LABEL,
					}
				: undefined,
		);
	return (
		<ToggleCard
			checked={exemption !== undefined}
			hint="예/아니오 질문에 '예'로 답한 신청자는 회비 없이 참석합니다"
			onChange={toggle}
			switchLabel="사용"
			title="회비 면제"
		>
			{exemption && (
				<ExemptionBody
					choices={choices}
					definition={definition}
					exemption={exemption}
				/>
			)}
		</ToggleCard>
	);
}
