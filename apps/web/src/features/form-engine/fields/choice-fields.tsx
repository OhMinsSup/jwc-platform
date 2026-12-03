import type { ChoiceOption, FieldOf } from "@jwc/form-core/definition/fields";
import { ChoiceSelect } from "@jwc/ui-patterns/components/pickers";
import { RadioGroup, RadioOption } from "@jwc/ui/components/radio-group";
import { cn } from "@jwc/ui/lib/utils";
import { Check } from "lucide-react";

import type { FieldProps } from "./types";

/**
 * 선택지 묶음 컨테이너 속성. 오류일 때 data-invalid를 달아 아직 고르지 않은 칩/카드 테두리를 오류색으로 바꾼다
 * (글자 입력의 aria-invalid 표시와 같은 모양).
 */
function groupProps(inputId: string, invalid: boolean) {
	return { id: inputId, "data-invalid": invalid || undefined };
}

const CHIP_CLASS =
	"focus-visible:ring-ring-halo border-input bg-card text-foreground hover:bg-muted group-data-invalid/choice:border-destructive/70 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground type-label1 max-w-full cursor-pointer rounded-full border px-4 py-2 font-semibold [overflow-wrap:anywhere] transition-colors focus-visible:ring-3 focus-visible:outline-none";

const CARD_CLASS =
	"focus-visible:ring-ring-halo border-input bg-card hover:border-border-strong group-data-invalid/choice:border-destructive/70 data-checked:border-primary data-checked:bg-primary-subtle flex w-full cursor-pointer items-center justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:ring-3 focus-visible:outline-none";

function ToggleChip({
	selected,
	onClick,
	children,
}: {
	selected: boolean;
	onClick: () => void;
	children: React.ReactNode;
}) {
	return (
		<button
			aria-pressed={selected}
			className={cn(
				"focus-visible:ring-ring-halo type-label1 max-w-full cursor-pointer rounded-full border px-4 py-2 font-semibold [overflow-wrap:anywhere] transition-colors focus-visible:ring-3 focus-visible:outline-none",
				selected
					? "border-primary bg-primary text-primary-foreground"
					: "border-input bg-card text-foreground hover:bg-muted group-data-invalid/choice:border-destructive/70",
			)}
			onClick={onClick}
			type="button"
		>
			{children}
		</button>
	);
}

function RadioCard({
	option,
	selected,
}: {
	option: ChoiceOption;
	selected: boolean;
}) {
	return (
		<RadioOption className={CARD_CLASS} value={option.value}>
			<span>
				<span className="block font-semibold">{option.label}</span>
				{option.description && (
					<span className="text-muted-foreground block text-sm">
						{option.description}
					</span>
				)}
			</span>
			{selected && <Check aria-hidden className="text-primary size-5" />}
		</RadioOption>
	);
}

/** 단일 선택의 표시 방식(드롭다운/카드/칩)이 공유하는 입력 */
interface SingleChoiceViewProps {
	field: FieldOf<"single_choice">;
	inputId: string;
	invalid: boolean;
	onSelect: (value: string) => void;
	selected: string | undefined;
}

function ChoiceDropdown({
	field,
	inputId,
	invalid,
	selected,
	onSelect,
}: SingleChoiceViewProps) {
	return (
		<ChoiceSelect
			choices={field.options}
			id={inputId}
			invalid={invalid}
			onChange={onSelect}
			placeholder={field.placeholder ?? "선택하세요"}
			size="lg"
			value={selected}
		/>
	);
}

function ChoiceCards({
	field,
	inputId,
	invalid,
	selected,
	onSelect,
}: SingleChoiceViewProps) {
	return (
		<RadioGroup
			{...groupProps(inputId, invalid)}
			aria-invalid={invalid}
			className="group/choice grid gap-3"
			onValueChange={(next) => {
				if (next !== null) {
					onSelect(next);
				}
			}}
			value={selected ?? null}
		>
			{field.options.map((option) => (
				<RadioCard
					key={option.value}
					option={option}
					selected={selected === option.value}
				/>
			))}
		</RadioGroup>
	);
}

function ChoiceChips({
	field,
	inputId,
	invalid,
	selected,
	onSelect,
}: SingleChoiceViewProps) {
	return (
		<RadioGroup
			{...groupProps(inputId, invalid)}
			aria-invalid={invalid}
			className="group/choice flex flex-wrap gap-2"
			onValueChange={(next) => {
				if (next !== null) {
					onSelect(next);
				}
			}}
			value={selected ?? null}
		>
			{field.options.map((option) => (
				<RadioOption
					className={CHIP_CLASS}
					key={option.value}
					value={option.value}
				>
					{option.label}
				</RadioOption>
			))}
		</RadioGroup>
	);
}

export function SingleChoiceField({
	field,
	inputId,
	invalid,
	value,
	onChange,
}: FieldProps<FieldOf<"single_choice">>) {
	const view: SingleChoiceViewProps = {
		field,
		inputId,
		invalid,
		onSelect: onChange,
		selected: typeof value === "string" ? value : undefined,
	};
	if (field.display === "dropdown") {
		return <ChoiceDropdown {...view} />;
	}
	if (field.display === "cards") {
		return <ChoiceCards {...view} />;
	}
	return <ChoiceChips {...view} />;
}

export function MultiChoiceField({
	field,
	inputId,
	invalid,
	value,
	onChange,
}: FieldProps<FieldOf<"multi_choice">>) {
	const selected = Array.isArray(value) ? value : [];
	const toggle = (optionValue: string) => {
		const next = selected.includes(optionValue)
			? selected.filter((v) => v !== optionValue)
			: [...selected, optionValue];
		onChange(next.length > 0 ? next : undefined);
	};
	return (
		<div
			{...groupProps(inputId, invalid)}
			className="group/choice flex flex-wrap gap-2"
		>
			{field.options.map((option) => (
				<ToggleChip
					key={option.value}
					onClick={() => toggle(option.value)}
					selected={selected.includes(option.value)}
				>
					{option.label}
				</ToggleChip>
			))}
		</div>
	);
}

function booleanKey(value: unknown): "true" | "false" | null {
	if (value === true) {
		return "true";
	}
	if (value === false) {
		return "false";
	}
	return null;
}

export function BooleanField({
	field,
	inputId,
	invalid,
	value,
	onChange,
}: FieldProps<FieldOf<"boolean">>) {
	return (
		<RadioGroup
			{...groupProps(inputId, invalid)}
			aria-invalid={invalid}
			className="group/choice flex gap-2"
			onValueChange={(next) => {
				if (next !== null) {
					onChange(next === "true");
				}
			}}
			value={booleanKey(value)}
		>
			<RadioOption className={CHIP_CLASS} value="true">
				{field.trueLabel}
			</RadioOption>
			<RadioOption className={CHIP_CLASS} value="false">
				{field.falseLabel}
			</RadioOption>
		</RadioGroup>
	);
}

export function RatingField({
	field,
	inputId,
	invalid,
	value,
	onChange,
}: FieldProps<FieldOf<"rating">>) {
	const scores = Array.from({ length: field.scale }, (_, i) => i + 1);
	return (
		<RadioGroup
			{...groupProps(inputId, invalid)}
			aria-invalid={invalid}
			className="group/choice flex flex-wrap gap-2"
			onValueChange={(next) => {
				if (next !== null) {
					onChange(Number(next));
				}
			}}
			value={typeof value === "number" ? String(value) : null}
		>
			{scores.map((score) => (
				<RadioOption className={CHIP_CLASS} key={score} value={String(score)}>
					{score}
				</RadioOption>
			))}
		</RadioGroup>
	);
}
