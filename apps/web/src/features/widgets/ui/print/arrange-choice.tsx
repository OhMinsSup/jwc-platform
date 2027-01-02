import type { Arrange } from "@jwc/print-editor/document";

import { Choice } from "./choice";

const ARRANGES = [
	{ label: "같은 이미지", value: "repeat" },
	{ label: "순서대로", value: "sequence" },
	{ label: "소책자", value: "booklet" },
] as const;
const HINTS: Record<Arrange, string> = {
	booklet:
		"양면으로 인쇄해 반으로 접는 책입니다. 이미지 순서가 쪽 순서가 됩니다.",
	repeat: "이미지마다 한 면을 만들고, 그 면을 같은 이미지로 채웁니다.",
	sequence: "이미지를 순서대로 한 칸에 하나씩 놓습니다.",
};

export function ArrangeChoice({
	note = "",
	onChange,
	value,
}: {
	/** 고른 방식의 설명 뒤에 덧붙이는 말 */
	note?: string;
	onChange: (arrange: Arrange) => void;
	value: Arrange;
}) {
	return (
		<Choice
			choices={ARRANGES}
			hint={`${HINTS[value]} ${note}`.trim()}
			label="배치 방식"
			onChange={onChange}
			value={value}
		/>
	);
}
