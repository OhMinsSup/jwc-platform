import { ConfirmDialog } from "@jwc/ui-patterns/components/confirm-dialog";
import { DatePicker } from "@jwc/ui-patterns/components/date-picker";
import { FormRow, Section } from "@jwc/ui-patterns/components/form-controls";
import { ChoiceSelect } from "@jwc/ui-patterns/components/pickers";
import { TimePicker } from "@jwc/ui-patterns/components/time-picker";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@jwc/ui/components/dialog";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@jwc/ui/components/drawer";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@jwc/ui/components/dropdown-menu";
import { ChevronDown, Copy, PanelBottom, Trash2 } from "lucide-react";
import { useState } from "react";

const SELECT_GROUPS = [
	{
		label: "기본 입력",
		choices: [
			{ value: "short_text", label: "단답형" },
			{ value: "long_text", label: "장문형" },
		],
	},
	{
		label: "선택 항목",
		choices: [
			{ value: "single_choice", label: "단일 선택" },
			{
				value: "payment_only",
				label: "결제 전용 항목",
				disabled: true,
				hint: "준비 중",
			},
		],
	},
] as const;

function PickerDemos() {
	const [fieldType, setFieldType] = useState<string | undefined>("short_text");
	const [date, setDate] = useState<string | undefined>("2026-12-25");
	const [time, setTime] = useState<string | undefined>("14:00");
	return (
		<div className="grid gap-4 sm:grid-cols-3">
			<FormRow label="ChoiceSelect (그룹 + 비활성 힌트)">
				{({ inputId }) => (
					<ChoiceSelect
						groups={SELECT_GROUPS}
						id={inputId}
						onChange={setFieldType}
						placeholder="질문 유형 선택"
						value={fieldType}
					/>
				)}
			</FormRow>
			<FormRow label="DatePicker (presentation=auto)">
				{({ inputId }) => (
					<DatePicker clearable id={inputId} onChange={setDate} value={date} />
				)}
			</FormRow>
			<FormRow label="TimePicker (30분 간격)">
				{({ inputId }) => (
					<TimePicker id={inputId} onChange={setTime} value={time} />
				)}
			</FormRow>
		</div>
	);
}

function DialogAndConfirmDemos({
	onAction,
}: {
	onAction: (message: string) => void;
}) {
	const [confirmOpen, setConfirmOpen] = useState(false);
	return (
		<>
			<Dialog>
				<DialogTrigger render={<Button variant="outline" />}>
					Dialog 열기
				</DialogTrigger>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Montage 상승 모달</DialogTitle>
						<DialogDescription>
							데스크톱에서는 20px 반경의 중앙 모달로, 터치 모바일에서는 바텀
							시트로 자동 전환됩니다.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter showCloseButton />
				</DialogContent>
			</Dialog>

			<Button onClick={() => setConfirmOpen(true)} variant="destructive">
				ConfirmDialog (위험)
			</Button>
			<ConfirmDialog
				confirmLabel="삭제"
				description="이 작업은 데모 확인 대화상자입니다. 실제 데이터는 삭제되지 않습니다."
				onCancel={() => setConfirmOpen(false)}
				onConfirm={() => {
					setConfirmOpen(false);
					onAction("삭제 확인 동작이 실행되었습니다.");
				}}
				open={confirmOpen}
				title="항목을 삭제할까요?"
				tone="destructive"
			/>
		</>
	);
}

function MenuAndDrawerDemos({
	onAction,
}: {
	onAction: (message: string) => void;
}) {
	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button variant="outline" />}>
					DropdownMenu
					<ChevronDown aria-hidden />
				</DropdownMenuTrigger>
				<DropdownMenuContent>
					<DropdownMenuGroup>
						<DropdownMenuLabel>작업</DropdownMenuLabel>
						<DropdownMenuItem
							onSelect={() => onAction("링크 복사가 선택되었습니다.")}
						>
							<Copy aria-hidden />
							링크 복사
						</DropdownMenuItem>
					</DropdownMenuGroup>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onSelect={() => onAction("보관 삭제가 선택되었습니다.")}
						variant="destructive"
					>
						<Trash2 aria-hidden />
						보관함으로 이동
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<Drawer side="bottom">
				<DrawerTrigger render={<Button variant="secondary" />}>
					<PanelBottom aria-hidden />
					바텀 Drawer
				</DrawerTrigger>
				<DrawerContent showHandle>
					<DrawerHeader>
						<DrawerTitle>바텀 시트 드로어</DrawerTitle>
						<DrawerDescription>
							핸들과 Montage 딤머·20px 상단 반경이 적용된 드로어입니다.
						</DrawerDescription>
					</DrawerHeader>
				</DrawerContent>
			</Drawer>
		</>
	);
}

function ModalAndMenuDemos() {
	const [menuAction, setMenuAction] = useState<string | null>(null);
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2.5">
				<DialogAndConfirmDemos onAction={setMenuAction} />
				<MenuAndDrawerDemos onAction={setMenuAction} />
			</div>
			{menuAction && (
				<output className="text-muted-foreground type-label2 block">
					{menuAction}
				</output>
			)}
		</div>
	);
}

/** 적응형 오버레이 & 선택기 카탈로그 */
export function OverlaysSection() {
	return (
		<Section
			description="Select · DatePicker · Dialog · DropdownMenu 모두 presentation='auto'가 기본 적용되어 터치 모바일에서 바텀 시트로 전환됩니다."
			id="ds-overlays"
			title="오버레이 & 적응형 바텀 시트"
		>
			<div className="space-y-6">
				<PickerDemos />
				<ModalAndMenuDemos />
			</div>
		</Section>
	);
}
