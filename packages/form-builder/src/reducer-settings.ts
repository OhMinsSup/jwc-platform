import type {
	FormDefinition,
	NotificationKind,
} from "@jwc/form-core/definition/definition";

import type { SettingsAction } from "./actions";
import { DEFAULT_TEMPLATES } from "./defaults";

type State = FormDefinition;
type Handler<T extends SettingsAction["type"]> = (
	state: State,
	action: Extract<SettingsAction, { type: T }>,
) => State;
export type SettingsHandlers = { [T in SettingsAction["type"]]: Handler<T> };

type Notifications = NonNullable<State["notifications"]>;

/** 빈 알림 객체는 undefined로 접는다 (저장 데이터에 의미 없는 {}를 남기지 않음) */
function setTemplate(
	notifications: State["notifications"],
	kind: NotificationKind,
	template: string | null,
): State["notifications"] {
	if (template !== null) {
		return { ...notifications, [kind]: template };
	}
	const { [kind]: _removed, ...next }: Notifications = notifications ?? {};
	return Object.keys(next).length > 0 ? next : undefined;
}

/** 회비 면제의 전용 알림 문구를 뺀 회비 설정 (SMS를 끌 때 함께 지운다) */
function withoutExemptionTemplates(
	payment: State["payment"],
): State["payment"] {
	if (!payment?.exemption?.notifications) {
		return payment;
	}
	const { notifications: _removed, ...exemption } = payment.exemption;
	return { ...payment, exemption };
}

/** SMS를 끄면 수신 번호와 알림 문구(면제 전용 문구 포함)를 함께 해제한다. */
const setSms: Handler<"sms/set"> = (state, { phoneFieldId }) => {
	if (phoneFieldId === null) {
		return {
			...state,
			contact: undefined,
			notifications: undefined,
			payment: withoutExemptionTemplates(state.payment),
		};
	}
	return {
		...state,
		contact: { phoneFieldId },
		notifications: state.notifications ?? {
			onCreate: DEFAULT_TEMPLATES.onCreate,
		},
	};
};

export const SETTINGS_HANDLERS: SettingsHandlers = {
	"meta/update": (state, { patch }) => ({ ...state, ...patch }),
	"presentation/mode": (state, { mode }) => ({
		...state,
		presentation:
			mode === "form" ? undefined : { ...state.presentation, mode: "chat" },
	}),
	"presentation/update": (state, { patch }) =>
		state.presentation?.mode === "chat"
			? { ...state, presentation: { ...state.presentation, ...patch } }
			: state,
	"identity/set": (state, { fieldId }) => ({ ...state, identity: { fieldId } }),
	"sms/set": setSms,
	"notification/set": (state, { kind, template }) => ({
		...state,
		notifications: setTemplate(state.notifications, kind, template),
	}),
	"payment/set": (state, { enabled }) =>
		enabled
			? {
					...state,
					payment: state.payment ?? {
						account: "",
						amount: { kind: "fixed", value: 0 },
					},
				}
			: { ...state, payment: undefined },
	"payment/update": (state, { patch }) =>
		state.payment
			? { ...state, payment: { ...state.payment, ...patch } }
			: state,
	"entry/set": (state, { fieldId }) => ({
		...state,
		entry: fieldId === null ? undefined : { fieldId },
	}),
	"exemption/set": (state, { exemption }) =>
		state.payment
			? { ...state, payment: { ...state.payment, exemption } }
			: state,
	"exemption/notification": (state, { kind, template }) => {
		const exemption = state.payment?.exemption;
		if (!(state.payment && exemption)) {
			return state;
		}
		const notifications = setTemplate(exemption.notifications, kind, template);
		return {
			...state,
			payment: { ...state.payment, exemption: { ...exemption, notifications } },
		};
	},
	reset: (_state, { definition }) => definition,
};
