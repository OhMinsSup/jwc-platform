/** 콘솔 시험이 만들고 지우는 폼의 전용 주소. 다른 데이터와 섞이지 않게 끝나면 정리한다 */
export const CONSOLE_FORM_SLUGS = {
	created: "e2e-created-form",
	deletedFromList: "e2e-delete-list",
	deletedFromSettings: "e2e-delete-settings",
	draftConflict: "e2e-draft-conflict",
};

const slugs = Object.values(CONSOLE_FORM_SLUGS)
	.map((slug) => `'${slug}'`)
	.join(", ");

export const deleteConsoleFormsSql = [
	`DELETE FROM form_versions WHERE form_id IN (SELECT id FROM forms WHERE slug IN (${slugs}));`,
	`DELETE FROM forms WHERE slug IN (${slugs});`,
].join("\n");
