import type { ImageInfo } from "@jwc/print-editor/document";
import { sortedByName } from "@jwc/print-editor/image-order";
import { Button } from "@jwc/ui/components/button";

import { Option } from "./choice";
import { OrderButtons } from "./order-buttons";
import { usePrintSession } from "./print-context";

type Images = readonly ImageInfo[];

const SORTS: readonly {
	label: string;
	sort: (ordered: Images, picked: Images) => ImageInfo[];
}[] = [
	{ label: "이름순", sort: (_, picked) => sortedByName(picked) },
	{ label: "고른 순서", sort: (_, picked) => [...picked] },
	{ label: "거꾸로", sort: (ordered) => ordered.toReversed() },
];

/** 올린 이미지의 순서. 한 번에 맞추고, 어긋난 것만 화살표로 옮긴다 */
export function ImportOrder({
	onChange,
	ordered,
	picked,
}: {
	onChange: (ordered: ImageInfo[]) => void;
	ordered: Images;
	/** 사용자가 파일을 고른 순서 */
	picked: Images;
}) {
	return (
		<Option label="순서">
			<div className="grid grid-cols-3 gap-2 pointer-coarse:*:h-11">
				{SORTS.map(({ label, sort }) => (
					<Button
						key={label}
						onClick={() => onChange(sort(ordered, picked))}
						size="sm"
						variant="outline"
					>
						{label}
					</Button>
				))}
			</div>
			<OrderList onChange={onChange} ordered={ordered} />
		</Option>
	);
}

function OrderList({
	onChange,
	ordered,
}: {
	onChange: (ordered: ImageInfo[]) => void;
	ordered: Images;
}) {
	const session = usePrintSession();
	return (
		<ol aria-label="놓을 순서" className="space-y-1">
			{ordered.map((image, index) => (
				<li className="flex items-center gap-2" key={image.id}>
					<span className="text-muted-foreground type-label2 w-5 shrink-0 text-center tabular-nums">
						{index + 1}
					</span>
					<img
						alt=""
						className="size-11 shrink-0 rounded-md object-cover"
						decoding="async"
						loading="lazy"
						src={session.urlOf(image.id)}
					/>
					<span className="type-label2 min-w-0 flex-1 truncate">
						{image.name}
					</span>
					<OrderButtons
						index={index}
						name={image.name}
						onMove={(to) =>
							onChange(ordered.toSpliced(index, 1).toSpliced(to, 0, image))
						}
						total={ordered.length}
					/>
				</li>
			))}
		</ol>
	);
}
