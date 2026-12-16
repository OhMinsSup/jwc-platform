import { Button } from "@jwc/ui/components/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

/** 공개 폼 단계 화면의 공통 틀: 단계 제목, 이전/다음 버튼 줄 */

/** 입력 페이지의 주 버튼 (폼 제출 = 검증 후 다음 단계) */
export function NextButton() {
	return (
		<Button className="h-12 flex-1" size="lg" type="submit">
			다음
			<ArrowRight className="ml-2 h-4 w-4" />
		</Button>
	);
}

/**
 * 단계 제목. 화면의 h1은 공개 화면에서는 폼 제목, 미리보기에서는 관리자 화면 제목이라 단계 제목은 늘 h2다.
 */
export function StepHeader({
	title,
	description,
}: {
	title: string;
	description?: string;
}) {
	return (
		<header className="space-y-2">
			<h2 className="type-title2 sm:type-title1 font-bold">{title}</h2>
			{description && (
				<p className="text-muted-foreground type-body1-reading">
					{description}
				</p>
			)}
		</header>
	);
}

export function NavButtons({
	onBack,
	children,
}: {
	onBack?: () => void;
	children: ReactNode;
}) {
	return (
		<div className="flex gap-3 pt-2">
			{onBack && (
				<Button
					className="h-12 px-5"
					onClick={onBack}
					size="lg"
					type="button"
					variant="outline"
				>
					<ArrowLeft className="mr-2 h-4 w-4" />
					이전
				</Button>
			)}
			{children}
		</div>
	);
}
