import { z } from "zod";

import { ID_PATTERN, SLUG_PATTERN } from "../identifiers";

/**
 * 서버 함수 경계에서 쓰는 공통 입력 형식 (모든 기능이 같은 규칙을 쓴다).
 */

export const ID = z.string().regex(ID_PATTERN);

/** 폼 공개 주소 */
export const SLUG = z.string().regex(SLUG_PATTERN, "소문자/숫자/하이픈 2~61자");

/** RFC 5321 주소 길이 상한 */
export const MAX_EMAIL_LENGTH = 254;
