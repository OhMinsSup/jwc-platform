import type { ImageInfo } from "@jwc/print-editor/document";
import { removeAllImages } from "@jwc/print-editor/edit-all";
import { placeImage, removeImage } from "@jwc/print-editor/edits";
import { moveImage, sortImagesByName } from "@jwc/print-editor/image-order";
import { Button } from "@jwc/ui/components/button";
import { ArrowDown01, ImagePlus, Trash2, X } from "lucide-react";

import { EditorPanel } from "./editor-panel";
import { allowImageDrop, droppedImage, IMAGE_DRAG_TYPE } from "./image-drag";
import { OrderButtons } from "./order-buttons";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";

/** 올린 이미지 보관함. 누르면 고른 칸(없으면 빈 칸)에, 끌면 놓은 칸에 들어간다 */
export function Library() {
	const session = usePrintSession();
	const images = usePrintDocument((doc) => doc.images);
	return (
		<EditorPanel name="images" title="이미지">
			<ImageDropzone />
			{images.length > 0 && (
				<>
					<ul aria-label="올린 이미지" className="space-y-2">
						{images.map((image, index) => (
							<LibraryItem image={image} index={index} key={image.id} />
						))}
					</ul>
					<p className="text-muted-foreground type-caption1 text-pretty">
						번호는 인쇄 순서입니다. 화살표로 바꾸고, 이미지를 누르면 고른 칸에
						들어갑니다.
						<span className="pointer-coarse:hidden">
							{" "}
							끌어다 놓아도 됩니다.
						</span>
					</p>
					<div className="grid grid-cols-2 gap-2 pointer-coarse:*:h-11">
						<Button
							onClick={() => session.edit(sortImagesByName)}
							size="sm"
							variant="outline"
						>
							<ArrowDown01 aria-hidden />
							이름순
						</Button>
						<Button
							onClick={() => session.edit(removeAllImages)}
							size="sm"
							variant="outline"
						>
							<Trash2 aria-hidden />
							모두 빼기
						</Button>
					</div>
				</>
			)}
		</EditorPanel>
	);
}

/** 투명한 파일 입력이 상자 전체를 덮는다. 누르기·키보드·끌어다 놓기를 브라우저가 그대로 처리한다 */
function ImageDropzone() {
	const session = usePrintSession();
	const loading = usePrintState((state) => state.status === "loading");
	const opening = usePrintState((state) => state.opening);
	return (
		<div className="border-input bg-card hover:bg-muted focus-within:ring-ring relative flex flex-col items-center rounded-2xl border border-dashed px-4 py-5 text-center transition-colors focus-within:ring-2">
			<ImagePlus aria-hidden className="text-muted-foreground size-5" />
			<output className="type-label1 mt-2 font-semibold">
				{opening > 0 ? `이미지 여는 중 · ${opening}장 남음` : "이미지 올리기"}
			</output>
			<p className="text-muted-foreground type-caption1 mt-0.5">
				여러 장을 한꺼번에 고를 수 있습니다.
				<span className="pointer-coarse:hidden">
					{" "}
					끌어다 놓거나 붙여넣어도 됩니다.
				</span>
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
			className="bg-card border-border flex items-center rounded-xl border pr-1"
			draggable
			onDragStart={(event) => {
				event.dataTransfer.setData(IMAGE_DRAG_TYPE, String(index));
				event.dataTransfer.effectAllowed = "copy";
			}}
			onDragOver={allowImageDrop}
			onDrop={(event) => {
				const from = droppedImage(event);
				if (from !== null) {
					session.edit((doc) => moveImage(doc, from, index));
				}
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
				<span className="text-muted-foreground type-label2 w-4 shrink-0 text-center tabular-nums">
					{index + 1}
				</span>
				<img
					alt=""
					className="size-10 shrink-0 rounded-md object-cover"
					decoding="async"
					draggable={false}
					loading="lazy"
					src={session.urlOf(image.id)}
				/>
				<span className="type-label2 min-w-0 truncate">{image.name}</span>
			</button>
			<LibraryItemActions index={index} name={image.name} />
		</li>
	);
}

function LibraryItemActions({ index, name }: { index: number; name: string }) {
	const session = usePrintSession();
	const total = usePrintDocument((doc) => doc.images.length);
	return (
		<>
			<div className="flex lg:flex-col">
				<OrderButtons
					index={index}
					name={name}
					onMove={(to) => session.edit((doc) => moveImage(doc, index, to))}
					total={total}
				/>
			</div>
			<Button
				aria-label={`${name} 빼기`}
				className="pointer-coarse:size-11"
				onClick={() => session.edit((doc) => removeImage(doc, index))}
				size="icon-xs"
				variant="ghost"
			>
				<X aria-hidden />
			</Button>
		</>
	);
}
