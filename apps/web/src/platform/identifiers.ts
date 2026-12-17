/** randomId()가 만드는 id (base64url 22자). 경계에서는 길이에 여유를 둔다 */
export const ID_PATTERN = /^[A-Za-z0-9_-]{10,40}$/u;

/** 폼 공개 주소. HTML pattern 속성(v 플래그)에서도 그대로 쓰도록 하이픈을 이스케이프한다 */
export const SLUG_SOURCE = String.raw`[a-z0-9][a-z0-9\-]{1,60}`;

export const SLUG_PATTERN = new RegExp(`^${SLUG_SOURCE}$`, "u");
