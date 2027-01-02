import { ConfirmDialog } from "@jwc/ui-patterns/components/confirm-dialog";

import type { useEditorCommands } from "./use-editor-session";

type StaleDraftCommands = Pick<
	ReturnType<typeof useEditorCommands>,
	"dismissStale" | "overwrite" | "reload" | "stale"
>;

/** 다른 곳에서 먼저 저장한 초안과 부딪혔을 때 어느 쪽을 남길지 묻는다 */
export function StaleDraftDialog({
	commands,
}: {
	commands: StaleDraftCommands;
}) {
	return (
		<ConfirmDialog
			cancelLabel="계속 편집"
			confirmLabel="최신 초안 불러오기"
			description="최신 초안을 불러오면 이 화면에서 저장하지 않은 변경이 사라집니다. 내 내용으로 덮어쓰면 다른 탭이나 다른 관리자가 저장한 변경이 사라집니다."
			onCancel={() => commands.dismissStale()}
			onConfirm={async () => {
				await commands.reload();
			}}
			open={commands.stale}
			secondaryAction={{
				label: "내 내용으로 덮어쓰기",
				onClick: () => {
					void commands.overwrite();
				},
			}}
			title="다른 곳에서 이 초안을 먼저 저장했습니다"
		/>
	);
}
