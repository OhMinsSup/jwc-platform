import { createZoneClock } from "../time";
import type { FormDefinition } from "./definition";

export type FormStatus = "draft" | "open" | "closed";

/**
 * 폼이 지금 접수를 받고 있는지 판정하는 단일 규칙.
 * 상태가 open이고, 마감 시각(closesAt)이 설정되어 있으면 폼 시간대 기준 마감 시각 이하일 때만 true.
 */
export function isAcceptingResponses(
	definition: Pick<FormDefinition, "closesAt" | "timezone">,
	status: FormStatus,
	now: number,
): boolean {
	if (status !== "open") {
		return false;
	}
	if (
		definition.closesAt !== undefined &&
		createZoneClock(definition.timezone).local(now) > definition.closesAt
	) {
		return false;
	}
	return true;
}
