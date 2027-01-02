import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "@jwc/ui/components/dialog";
import { ToolbarButton } from "@jwc/ui/components/toolbar";
import { CircleQuestionMark } from "lucide-react";

const STEPS = [
	"이미지를 올리면 이름순으로 맞춰 둡니다. 순서와 놓는 방식을 확인하고 용지에 놓습니다.",
	"배치에서 놓는 방식과 한 면의 개수를, 여백에서 종이 가장자리와 가운데를 비울 길이를 정합니다.",
	"도구 줄의 용지 돌리기로 가로·세로를 바꿉니다.",
	"이미지를 누르면 크기·위치·각도를 다듬을 수 있습니다. 두 손가락으로 벌려 키울 수도 있습니다.",
	"인쇄 창에서 용지 크기를 똑같이 맞추고, 배율 100%·여백 기본값으로 인쇄합니다.",
] as const;
const TERMS = [
	{
		term: "소책자",
		text: "종이 앞뒤에 두 쪽씩 인쇄해 반으로 접는 책. 4쪽이면 종이 한 장입니다. 가로 용지는 옆으로, 세로 용지는 위로 넘깁니다.",
	},
	{
		term: "짧은 쪽·긴 쪽으로 넘기기",
		text: "양면 인쇄에서 뒷면의 위아래를 정하는 설정. 가로 용지와 소책자는 짧은 쪽, 세로 용지는 긴 쪽을 고릅니다.",
	},
	{
		term: "수동 양면",
		text: "양면이 안 되는 프린터는 홀수 쪽을 먼저 인쇄하고, 종이를 뒤집어 넣은 뒤 짝수 쪽을 인쇄합니다.",
	},
	{
		term: "여백과 간격",
		text: "네 변 여백은 종이 가장자리와 이미지 사이, 가운데 여백은 나란히 놓인 두 이미지 사이입니다. 한 면에 셋 이상이면 이미지 사이를 좌우·위아래 간격으로 정합니다.",
	},
	{
		term: "프린터가 못 찍는 가장자리",
		text: "대부분의 프린터는 종이 가장자리 3~5mm를 찍지 못합니다. 네 변 여백을 5mm 이상 두면 이미지가 잘리지 않습니다.",
	},
	{
		term: "인쇄 화질",
		text: "올린 이미지를 종이에 맞는 크기로 줄여 씁니다. 원본은 이 기기에 그대로 있어 언제든 다시 고를 수 있습니다. 흐린 이미지를 또렷하게 만들지는 못합니다.",
	},
	{
		term: "해상도(dpi)",
		text: "1인치(2.54cm)에 찍히는 점의 수. 150dpi보다 낮으면 흐려 보일 수 있습니다.",
	},
] as const;

export function HelpDialog() {
	return (
		<Dialog>
			<DialogTrigger
				render={
					<ToolbarButton
						aria-label="도움말"
						render={
							<Button
								className="pointer-coarse:size-11"
								size="icon"
								variant="ghost"
							/>
						}
					/>
				}
			>
				<CircleQuestionMark aria-hidden />
			</DialogTrigger>
			<DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-lg">
				<div className="space-y-1">
					<DialogTitle>인쇄 도움말</DialogTitle>
					<DialogDescription>
						쓰는 순서와 화면에 나오는 말의 뜻입니다.
					</DialogDescription>
				</div>
				<ol className="type-label1 list-decimal space-y-2 pl-5">
					{STEPS.map((step) => (
						<li key={step}>{step}</li>
					))}
				</ol>
				<dl className="border-rule type-label1 space-y-3 border-t pt-4">
					{TERMS.map(({ term, text }) => (
						<div key={term}>
							<dt className="font-semibold">{term}</dt>
							<dd className="text-muted-foreground text-pretty">{text}</dd>
						</div>
					))}
				</dl>
			</DialogContent>
		</Dialog>
	);
}
