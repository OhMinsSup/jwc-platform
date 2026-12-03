import { Button } from "@jwc/ui/components/button";
import { Label } from "@jwc/ui/components/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "@jwc/ui/components/select";
import { Switch } from "@jwc/ui/components/switch";
import { cn } from "@jwc/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import { useId } from "react";

interface IconButtonProps {
	disabled?: boolean;
	icon: LucideIcon;
	id?: string;
	/** 아이콘만 보이므로 스크린리더용 이름이 필수 */
	label: string;
	onClick: () => void;
}

/** 아이콘 전용 버튼. 이름 누락(접근성 결함)이 타입 수준에서 불가능하다 */
export function IconButton({
	label,
	icon: Icon,
	onClick,
	disabled,
	id,
}: IconButtonProps) {
	return (
		<Button
			aria-label={label}
			disabled={disabled}
			id={id}
			onClick={onClick}
			size="icon"
			title={label}
			variant="ghost"
		>
			<Icon aria-hidden className="h-4 w-4" />
		</Button>
	);
}

export interface Choice {
	disabled?: boolean;
	/** 항목 옆 보조 문구 (비활성 사유 등). 트리거 라벨에는 포함되지 않는다 */
	hint?: string;
	label: string;
	value: string;
}

export interface ChoiceGroup {
	choices: readonly Choice[];
	label: string;
}

interface ChoiceSelectProps {
	choices?: readonly Choice[];
	className?: string;
	describedBy?: string;
	disabled?: boolean;
	groups?: readonly ChoiceGroup[];
	id?: string;
	invalid?: boolean;
	/** 보이는 라벨이 없을 때의 접근 가능한 이름 */
	label?: string;
	labelledBy?: string;
	onChange: (value: string) => void;
	placeholder?: string;
	presentation?: "auto" | "popover" | "sheet";
	size?: "sm" | "default" | "lg";
	/** undefined = 아직 고르지 않음 (placeholder 표시) */
	value: string | undefined;
}

function ChoiceOption({ choice }: { choice: Choice }) {
	return (
		<SelectItem
			disabled={choice.disabled}
			hint={choice.hint}
			label={choice.label}
			value={choice.value}
		>
			{choice.label}
		</SelectItem>
	);
}

function findChoiceLabel(
	value: string | undefined,
	choices?: readonly Choice[],
	groups?: readonly ChoiceGroup[],
): string | undefined {
	if (value === undefined) {
		return undefined;
	}
	const list = groups
		? groups.flatMap((group) => group.choices)
		: (choices ?? []);
	return list.find((choice) => choice.value === value)?.label;
}

function ChoiceOptions({
	choices,
	groups,
}: {
	choices?: readonly Choice[];
	groups?: readonly ChoiceGroup[];
}) {
	if (groups && groups.length > 0) {
		return (
			<>
				{groups.map((group) => (
					<SelectGroup key={group.label}>
						<SelectLabel>{group.label}</SelectLabel>
						{group.choices.map((choice) => (
							<ChoiceOption choice={choice} key={choice.value} />
						))}
					</SelectGroup>
				))}
			</>
		);
	}
	return (
		<>
			{(choices ?? []).map((choice) => (
				<ChoiceOption choice={choice} key={choice.value} />
			))}
		</>
	);
}

/**
 * 선택지 목록을 데이터로 받는 Select.
 * 평면 목록(`choices`)과 그룹 목록(`groups`), 비활성 사유(`hint`), 크기(`size`),
 * 반응형 `presentation="auto"`(데스크톱 팝오버 ↔ 터치 모바일 바텀 시트)를 한 seam에 모은다.
 */
export function ChoiceSelect(props: ChoiceSelectProps) {
	const {
		choices,
		groups,
		value,
		onChange,
		label,
		labelledBy,
		placeholder,
		presentation = "auto",
		size = "default",
		className,
		invalid,
		id,
		describedBy,
		disabled,
	} = props;
	const selectedLabel = findChoiceLabel(value, choices, groups);
	return (
		<Select
			disabled={disabled}
			onValueChange={(next) => {
				if (next !== null) {
					onChange(next);
				}
			}}
			presentation={presentation}
			value={value ?? null}
		>
			<SelectTrigger
				aria-describedby={describedBy}
				aria-invalid={invalid}
				aria-label={label}
				aria-labelledby={labelledBy}
				className={cn("w-full", className)}
				id={id}
				size={size}
			>
				<SelectValue placeholder={placeholder}>{selectedLabel}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				<ChoiceOptions choices={choices} groups={groups} />
			</SelectContent>
		</Select>
	);
}

/** 스위치 + 클릭 가능한 라벨 */
export function LabeledSwitch({
	checked,
	onChange,
	label,
}: {
	checked: boolean;
	onChange: (on: boolean) => void;
	label: string;
}) {
	const id = useId();
	return (
		<div className="flex items-center gap-2">
			<Switch checked={checked} id={id} onCheckedChange={onChange} />
			<Label htmlFor={id}>{label}</Label>
		</div>
	);
}
