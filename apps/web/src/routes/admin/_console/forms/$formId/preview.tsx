import { keysOf } from "@jwc/common/object";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formLayout } from "@jwc/form-core/definition/layout";
import { firstPageId } from "@jwc/form-core/logic/visibility";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { Button } from "@jwc/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Eye, Maximize2, RotateCcw, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { FormRunner } from "../../../../../features/form-engine/form-runner";
import { FullscreenPreviewDialog } from "../../../../../features/form-engine/preview-fullscreen-dialog";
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
	onFullscreen,
	onReset,
	resetLabel,
}: {
	device: Device;
	isChat: boolean;
	onDeviceChange: (device: Device) => void;
	onFullscreen: () => void;
	onReset: () => void;
	resetLabel: string;
}) {
	return (
		<div className="bg-card flex flex-col gap-3 rounded-xl border p-3 sm:px-4 sm:py-3 lg:flex-row lg:items-center lg:justify-between">
			<div className="flex min-w-0 flex-wrap items-center gap-2">
				<p className="text-muted-foreground flex min-w-0 items-center gap-2 text-sm">
					<Eye aria-hidden className="text-muted-foreground h-4 w-4 shrink-0" />
					<span>저장된 초안 기준 · 실제로 제출되지 않습니다</span>
				</p>
				{isChat && <StatusBadge label="에이전트 채팅" tone="brand" />}
			</div>
			<div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
				<SegmentedControl
					className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
					label="미리보기 화면 폭"
					onChange={onDeviceChange}
					segments={DEVICE_SEGMENTS}
					value={device}
				/>
				<div className="flex flex-wrap items-center justify-end gap-2">
					<Button onClick={onReset} size="sm" variant="ghost">
						<RotateCcw aria-hidden className="h-4 w-4" />
						{resetLabel}
					</Button>
					<Button onClick={onFullscreen} size="sm" variant="outline">
						<Maximize2 aria-hidden className="h-4 w-4" />
						전체 화면
					</Button>
				</div>
			</div>
		</div>
	);
}

function previewCanvasClass(isChat: boolean, device: Device): string {
	const surface = isChat
		? "max-h-[76dvh] overflow-x-hidden overflow-y-auto"
		: "overflow-x-hidden p-4 sm:p-8";
	return `bg-background mx-auto w-full min-w-0 rounded-xl border transition-[max-width] ${surface} ${DEVICES[device].width}`;
}

function usePreviewState(definition: FormDefinition, formId: string) {
	const [device, setDevice] = useState<Device>("mobile");
	const [fullscreen, setFullscreen] = useState(false);
	const [resetCount, setResetCount] = useState(0);
	const previewSlug = `preview:${formId}`;
	const start = (): PageStep => ({
		kind: "page",
		pageId: firstPageId(formLayout(definition)),
	});
	const [step, setStep] = useState<PageStep>(start);
	const handleReset = () => {
		clearDraft(previewSlug);
		setStep(start());
		setResetCount((count) => count + 1);
	};
	return {
		device,
		fullscreen,
		handleCloseFullscreen: () => setFullscreen(false),
		handleDeviceChange: setDevice,
		handleOpenFullscreen: () => setFullscreen(true),
		handleReset,
		handleStepChange: setStep,
		isChat: presentationModeOf(definition) === "chat",
		previewSlug,
		resetCount,
		step,
	};
}

function PreviewFrame({
	definition,
	formId,
}: {
	definition: FormDefinition;
	formId: string;
}) {
	const state = usePreviewState(definition, formId);
	const resetLabel = state.isChat ? "대화 초기화" : "첫 페이지로";
	const runner = (
		<FormRunner
			definition={definition}
			key={state.resetCount}
			onStepChange={state.handleStepChange}
			preview
			slug={state.previewSlug}
			step={state.step}
		/>
	);
	return (
		<div className="space-y-4">
			<PreviewToolbar
				device={state.device}
				isChat={state.isChat}
				onDeviceChange={state.handleDeviceChange}
				onFullscreen={state.handleOpenFullscreen}
				onReset={state.handleReset}
				resetLabel={resetLabel}
			/>
			<div className="sm:bg-muted/40 sm:rounded-2xl sm:border sm:p-4 md:p-6">
				<div className={previewCanvasClass(state.isChat, state.device)}>
					{!state.fullscreen && runner}
				</div>
			</div>
			<FullscreenPreviewDialog
				isChat={state.isChat}
				onClose={state.handleCloseFullscreen}
				onReset={state.handleReset}
				open={state.fullscreen}
				resetLabel={resetLabel}
				title={definition.title}
			>
				{runner}
			</FullscreenPreviewDialog>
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
	return (
		<PreviewFrame definition={parsed.definition} formId={formId} key={formId} />
	);
}
