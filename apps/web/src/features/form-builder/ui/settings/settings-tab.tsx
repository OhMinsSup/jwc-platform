import type { FormDefinition } from "@jwc/form-core/definition/definition";

import { BasicSection, IdentitySection } from "./basic-sections";
import { EntrySection } from "./entry-section";
import { PaymentSection } from "./payment-section";
import { PresentationSection } from "./presentation-section";
import { SmsSection } from "./sms-section";

/** 설정은 위에서 아래로 의존 순서대로 둔다: 기본 → 표시 방식 → 식별 → 진입 질문 → SMS(수신 번호) → 회비(면제 문구는 SMS 필요) */
export function SettingsTab({ definition }: { definition: FormDefinition }) {
	return (
		<div className="mx-auto max-w-3xl space-y-6">
			<BasicSection definition={definition} />
			<PresentationSection definition={definition} />
			<IdentitySection definition={definition} />
			<EntrySection definition={definition} />
			<SmsSection definition={definition} />
			<PaymentSection definition={definition} />
		</div>
	);
}
