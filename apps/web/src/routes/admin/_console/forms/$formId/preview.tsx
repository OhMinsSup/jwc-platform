import { keysOf } from "@jwc/common/object";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { firstPageId } from "@jwc/form-core/logic/visibility";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { Button } from "@jwc/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Eye, RotateCcw, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { FormRunner } from "../../../../../features/form-engine/form-runner";
import { clearDraft } from "../../../../../features/form-engine/store";
import { draftPreviewQueryOptions } from "../../../../../features/forms/queries";

export const Route = createFileRoute("/admin/_console/forms/$formId/preview")({
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query({
			...draftPreviewQueryOptions(params.formId),
			staleTime: 0,
		});
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	component: PreviewPage,
});

/** 미리보기 화면 폭. 신청자는 대부분 휴대폰이므로 기본은 모바일 */
const DEVICES = {
	mobile: { label: "모바일", width: "max-w-[390px]" },
	tablet: { label: "태블릿", width: "max-w-[768px]" },
	desktop: { label: "데스크톱", width: "max-w-3xl" },
} as const;
type Device = keyof typeof DEVICES;
const DEVICE_SEGMENTS = keysOf(DEVICES).map((value) => ({
	value,
	label: DEVICES[value].label,
}));

function PreviewToolbar({
	device,
	isChat,
	onDeviceChange,
	onReset,
}: {
	device: Device;
	isChat: boolean;
	onDeviceChange: (device: Device) => void;
	onReset: () => void;
}) {
	return (
		<div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5">
			<div className="flex flex-wrap items-center gap-2">
				<p className="text-muted-foreground flex items-center gap-2 text-sm">
					<Eye aria-hidden className="text-muted-foreground h-4 w-4" />
					저장된 초안 기준 · 실제로 제출되지 않습니다
				</p>
				{isChat && <StatusBadge label="에이전트 채팅" tone="brand" />}
			</div>
			<div className="flex items-center gap-2">
				<Button onClick={onReset} size="sm" variant="ghost">
					<RotateCcw aria-hidden className="h-4 w-4" />
					{isChat ? "대화 초기화" : "첫 페이지로"}
				</Button>
				<SegmentedControl
					label="미리보기 화면 폭"
					onChange={onDeviceChange}
					segments={DEVICE_SEGMENTS}
					value={device}
				/>
			</div>
		</div>
	);
}

function previewCanvasClass(isChat: boolean, device: Device): string {
	const surface = isChat
		? "max-h-[76dvh] overflow-x-hidden overflow-y-auto"
		: "p-4 sm:p-8";
	return `bg-background mx-auto rounded-xl border transition-[max-width] ${surface} ${DEVICES[device].width}`;
}

function PreviewFrame({
	definition,
	formId,
}: {
	definition: FormDefinition;
	formId: string;
}) {
	const [device, setDevice] = useState<Device>("mobile");
	const [resetCount, setResetCount] = useState(0);
	const previewSlug = `preview:${formId}`;
	const isChat = presentationModeOf(definition) === "chat";
	const start = (): PageStep => ({
		kind: "page",
		pageId: firstPageId(definition),
	});
	const [step, setStep] = useState<PageStep>(start);
	const handleReset = () => {
		clearDraft(previewSlug);
		setStep(start());
		setResetCount((count) => count + 1);
	};
	return (
		<div className="space-y-4">
			<PreviewToolbar
				device={device}
				isChat={isChat}
				onDeviceChange={setDevice}
				onReset={handleReset}
			/>
			<div className="bg-muted/40 rounded-2xl border p-2 sm:p-6">
				<div className={previewCanvasClass(isChat, device)}>
					<FormRunner
						definition={definition}
						key={resetCount}
						onStepChange={setStep}
						preview
						slug={previewSlug}
						step={step}
					/>
				</div>
			</div>
		</div>
	);
}

function PreviewPage() {
	const { formId } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { data: result } = useSuspenseQuery(draftPreviewQueryOptions(formId));
	const parsed = result.ok ? result.data : fallback;
	if (!parsed.ok) {
		return (
			<EmptyState
				action={
					<Button
						render={<Link params={{ formId }} to="/admin/forms/$formId" />}
						variant="outline"
					>
						편집 화면에서 고치기
					</Button>
				}
				description={`저장된 초안에 고칠 곳이 ${parsed.issues.length}건 있습니다.`}
				icon={TriangleAlert}
				title="아직 미리볼 수 없습니다"
			/>
		);
	}
	return <PreviewFrame definition={parsed.definition} formId={formId} />;
}
