import type { FormStatus } from "@jwc/form-core/definition/acceptance";

type FormStatusTone = "neutral" | "positive" | "cautionary";

interface FormStatusMeta {
	hint: string;
	label: string;
	tone: FormStatusTone;
}

/** 폼 접수 상태 (DB enum: forms.status) → 표시 이름과 의미 어조. 상태가 늘면 이 표에 한 줄 추가 */
export const FORM_STATUS_META = {
	draft: {
		label: "초안",
		hint: "아직 발행하지 않음",
		tone: "neutral",
	},
	open: {
		label: "접수 중",
		hint: "신청을 받고 있음",
		tone: "positive",
	},
	closed: {
		label: "마감",
		hint: "신청을 받지 않음",
		tone: "cautionary",
	},
} as const satisfies Record<FormStatus, FormStatusMeta>;
