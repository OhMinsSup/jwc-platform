import type { LinkProps } from "@tanstack/react-router";

export interface Widget {
	description: string;
	name: string;
	/** 위젯 화면의 정적 라우트. 없는 경로를 적으면 타입 오류가 난다 */
	to: NonNullable<LinkProps["to"]>;
}

/**
 * /lab 목록에 보이는 위젯 표. 위젯은 코드로 만들어 배포하므로 DB 없이 이 표가 단일 소스다.
 * routes/lab/<위젯>.tsx를 만들면 여기에 한 줄을 더한다 (빠뜨리면 test/widgets.test.ts가 알린다).
 */
export const WIDGETS: readonly Widget[] = [
	{
		name: "이미지 인쇄 편집기",
		description: "A4 용지에 이미지를 놓고 다듬어 여백 없이 인쇄합니다.",
		to: "/lab/print",
	},
];
