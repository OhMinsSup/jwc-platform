import { ImagePlus } from "lucide-react";

/** 파일을 끌고 들어온 동안 창 전체를 덮어 어디에 놓아도 된다는 것을 알린다 */
export function DropOverlay() {
	return (
		<div
			aria-hidden
			className="border-primary bg-primary/10 pointer-events-none fixed inset-2 z-50 hidden items-center justify-center rounded-2xl border-2 border-dashed group-data-dragging/dropzone:flex"
		>
			<p className="bg-card shadow-elev-sm type-headline2 flex items-center gap-2 rounded-2xl px-6 py-4 font-semibold">
				<ImagePlus className="text-primary size-5" />
				여기에 놓으면 이미지를 올립니다
			</p>
		</div>
	);
}
