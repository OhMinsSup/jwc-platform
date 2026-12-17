/** Hono 요청 문맥에 싣는 값 (미들웨어가 채우고 라우트가 읽는다) */
export interface RelayEnv {
	Variables: {
		/** Worker가 넘긴 상관관계 id (형식이 맞을 때만) */
		requestId: string | undefined;
	};
}

export const REQUEST_ID_HEADER = "x-request-id";
