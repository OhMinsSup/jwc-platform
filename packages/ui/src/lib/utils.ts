import { clsx } from "clsx";
import type { ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/** @ui-sdk/react 파트의 `className`(문자열 또는 상태 함수)을 기본 클래스와 병합한다 */
export function partClass<State>(
	base: string,
	className?: string | ((state: State) => string | undefined),
): string | ((state: State) => string) {
	if (typeof className === "function") {
		return (state: State) => cn(base, className(state));
	}
	return cn(base, className);
}
