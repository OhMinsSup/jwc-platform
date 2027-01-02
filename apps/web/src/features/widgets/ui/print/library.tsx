import type { ImageInfo } from "@jwc/print-editor/document";
import { placeImage, removeImage } from "@jwc/print-editor/edits";
import { Button } from "@jwc/ui/components/button";
import { ImagePlus, X } from "lucide-react";

import { IMAGE_DRAG_TYPE } from "./image-drag";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";

/** 올린 이미지 보관함. 누르면 고른 칸(없으면 빈 칸)에, 끌면 놓은 칸에 들어간다 */
export function Library() {
	const images = usePrintDocument((doc) => doc.images);
	return (
		<section aria-label="이미지 보관함" className="min-w-0 space-y-3">
			<ImageDropzone />
			{images.length > 0 && (
				<>
					<ul
						aria-label="올린 이미지"
						className="flex gap-2 overflow-x-auto p-0.5 lg:flex-col lg:overflow-visible"
					>
						{images.map((image, index) => (
							<LibraryItem image={image} index={index} key={image.id} />
						))}
					</ul>
					<p className="text-muted-foreground type-caption1">
						이미지를 누르면 고른 칸에 들어갑니다. 칸으로 끌어다 놓아도 됩니다.
					</p>
				</>
			)}
		</section>
	);
}

/** 투명한 파일 입력이 상자 전체를 덮는다. 누르기·키보드·끌어다 놓기를 브라우저가 그대로 처리한다 */
function ImageDropzone() {
	const session = usePrintSession();
	const loading = usePrintState((state) => state.status === "loading");
	return (
		<div className="border-input bg-card hover:bg-muted focus-within:ring-ring relative flex flex-col items-center rounded-2xl border border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2">
			<ImagePlus aria-hidden className="text-muted-foreground size-5" />
			<p className="type-label1 mt-2 font-semibold">이미지 올리기</p>
			<p className="text-muted-foreground type-caption1 mt-0.5">
				화면 어디에나 끌어다 놓아도 됩니다.
			</p>
			<input
				accept="image/*"
				aria-label="이미지 올리기"
				className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
				disabled={loading}
				multiple
				onChange={async (event) => {
					const files = [...(event.target.files ?? [])];
					// 같은 파일을 지웠다가 다시 골라도 change가 일어나게 비운다
					event.target.value = "";
					await session.addFiles(files);
				}}
				type="file"
			/>
		</div>
	);
}

function LibraryItem({ image, index }: { image: ImageInfo; index: number }) {
	const session = usePrintSession();
	return (
		// oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- 끌기는 마우스용 지름길이다. 키보드·화면 낭독기는 안의 버튼으로 같은 일을 한다
		<li
			className="bg-card border-border flex shrink-0 items-center rounded-xl border pr-1"
			draggable
			onDragStart={(event) => {
				event.dataTransfer.setData(IMAGE_DRAG_TYPE, String(index));
				event.dataTransfer.effectAllowed = "copy";
			}}
		>
			<button
				aria-label={`${image.name} 칸에 놓기`}
				className="focus-visible:ring-ring hover:bg-muted flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl p-1.5 text-left focus-visible:ring-2 focus-visible:outline-none"
				onClick={() =>
					session.edit((doc) =>
						placeImage(doc, index, session.store.get().selection),
					)
				}
				type="button"
			>
				<img
					alt=""
					className="size-10 shrink-0 rounded-md object-cover"
					draggable={false}
					src={session.urlOf(image.id)}
				/>
				<span className="type-label2 max-w-32 truncate lg:max-w-none">
					{image.name}
				</span>
			</button>
			<Button
				aria-label={`${image.name} 빼기`}
				onClick={() => session.edit((doc) => removeImage(doc, index))}
				size="icon-xs"
				variant="ghost"
			>
				<X aria-hidden />
			</Button>
		</li>
	);
}
