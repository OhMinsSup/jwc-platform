/** 응답을 받지 못한 요청의 상태: 끊긴 연결, 시간 초과. `Response.error()`의 상태와 같다 */
export const NO_RESPONSE_STATUS = 0;

const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

/** 같은 요청을 다시 보내면 결과가 달라질 수 있는 상태: 응답 없음, 429, 5xx */
export function isRetryableStatus(status: number): boolean {
	return (
		status === NO_RESPONSE_STATUS ||
		status === TOO_MANY_REQUESTS ||
		status >= SERVER_ERROR
	);
}
