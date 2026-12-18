import type { FieldDef } from "@jwc/form-core/definition/fields";

const HANGUL_START = 0xac_00;
const HANGUL_END = 0xd7_a3;
const JONGSEONG_COUNT = 28;

function objectParticle(word: string): "을" | "를" {
	const trimmed = word.trim();
	const last = trimmed.codePointAt(trimmed.length - 1);
	if (last === undefined || last < HANGUL_START || last > HANGUL_END) {
		return "을";
	}
	return (last - HANGUL_START) % JONGSEONG_COUNT === 0 ? "를" : "을";
}

function isSentenceLabel(label: string): boolean {
	const trimmed = label.trim();
	return (
		trimmed.endsWith("?") || trimmed.endsWith(".") || trimmed.endsWith("요")
	);
}

const FIXED_INTROS: Partial<Record<FieldDef["type"], string>> = {
	phone:
		"신청 완료 안내와 수정 링크를 문자로 보내드려요.\n본인 휴대전화 번호를 입력해 주세요.",
	email: "안내를 받으실 이메일 주소를 입력해 주세요.",
	date: "달력에서 해당하는 날짜를 선택해 주세요.",
	time: "원하시는 시간을 선택해 주세요.",
	datetime: "날짜와 시간을 차례대로 선택해 주세요.",
	boolean: "아래 두 가지 중에서 해당하는 답변을 선택해 주세요.",
	rating: "느끼신 정도에 맞는 점수를 선택해 주세요.",
	multi_choice:
		"해당하는 항목을 모두 골라 주세요.\n여러 개를 선택할 수 있어요.",
};

const SENTENCE_BREAK_RE = /(?<=[^\d])(?<punct>[.?!]) +(?=[가-힣A-Za-z])/gu;

/** 여러 문장이 한 줄로 이어진 안내 문구를 문장 단위로 줄바꿈한다 (숫자 뒤 마침표·괄호 보충 설명 제외). */
export function formatAgentIntroLines(text: string): string {
	return text.trim().replaceAll(SENTENCE_BREAK_RE, "$<punct>\n");
}

function optionalSuffix(required: boolean): string {
	return required ? "" : "\n해당 없으면 건너뛰셔도 돼요.";
}

function labelBasedIntro(field: FieldDef): string {
	const label = field.label.trim();
	const sentence = isSentenceLabel(label);
	const particle = objectParticle(label);
	const suffix = optionalSuffix(field.required);
	if (field.type === "single_choice") {
		const base = sentence
			? "아래 선택지 중에서 하나를 골라 주세요."
			: `해당하는 ${label}${particle} 선택해 주세요.`;
		return `${base}${suffix}`;
	}
	if (field.type === "number") {
		const base = sentence
			? "숫자로 입력해 주세요."
			: `${label}${particle} 숫자로 입력해 주세요.`;
		return `${base}${suffix}`;
	}
	if (field.type === "long_text") {
		const base = sentence
			? "자세히 적어 주시면 준비에 큰 도움이 돼요."
			: `${label}${particle} 편하게 적어 주세요.`;
		return `${base}${suffix}`;
	}
	const base = sentence
		? "아래 입력창에 답변을 적어 주세요."
		: `정확한 확인을 위해 ${label}${particle} 입력해 주세요.`;
	return `${base}${suffix}`;
}

/**
 * 에이전트가 입력 타이틀보다 먼저 보내는 설명 문구.
 * 질문에 설명(description)이 있으면 그대로 쓰고, 없으면 질문 유형·제목에 맞는 친절한 안내를 만든다.
 */
export function agentIntroFor(field: FieldDef): string {
	const explicit = field.description?.trim();
	if (explicit) {
		return formatAgentIntroLines(explicit);
	}
	if (field.type === "statement") {
		return "";
	}
	const fixed = FIXED_INTROS[field.type];
	if (fixed) {
		return formatAgentIntroLines(`${fixed}${optionalSuffix(field.required)}`);
	}
	return formatAgentIntroLines(labelBasedIntro(field));
}
