/** 입력칸의 질문 제목(Label)이 쓰는 id. 여러 선택지를 묶은 입력은 이 id로 제목을 가리킨다 */
export function labelIdOf(inputId: string): string {
	return `${inputId}-label`;
}
