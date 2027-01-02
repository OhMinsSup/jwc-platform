/** 예/아니요 답을 라디오 묶음의 값으로 바꾼다. 아직 고르지 않았으면 null */
export function booleanKey(value: unknown): "true" | "false" | null {
	if (typeof value !== "boolean") {
		return null;
	}
	return value ? "true" : "false";
}
