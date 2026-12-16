import type { NotificationKind } from "@jwc/form-core/definition/definition";

/** 기능을 켤 때 채워 넣는 시작 문구. 운영 데이터가 아니라 편집 편의용 초기값이다. */
export const DEFAULT_TEMPLATES: Record<NotificationKind, string> = {
	onCreate: "[{{title}}]\n신청이 완료되었습니다.\n{{link}}",
	onUpdate: "[{{title}}]\n신청 내용이 수정되었습니다.\n{{link}}",
};
