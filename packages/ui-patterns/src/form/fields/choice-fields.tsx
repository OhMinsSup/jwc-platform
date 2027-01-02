import type { ChoiceOption, FieldOf } from "@jwc/form-core/definition/fields";
import { Button } from "@jwc/ui/components/button";
import { RadioGroup, RadioOption } from "@jwc/ui/components/radio-group";
import { Toggle, ToggleGroup } from "@jwc/ui/components/toggle-group";
import { Check } from "lucide-react";

import { ChoiceSelect } from "../../components/pickers";
import { booleanKey } from "../../lib/boolean-key";
import { labelIdOf } from "./label-id";
import type { FieldProps } from "./types";

/**
 * 선택지 묶음 컨테이너 속성. 오류일 때 data-invalid를 달아 아직 고르지 않은 칩/카드 테두리를 오류색으로 바꾼다
 * (글자 입력의 aria-invalid 표시와 같은 모양). 묶음의 이름은 서버가 그린 HTML에도 있도록 질문 제목을 직접 가리킨다.
 */
function groupProps(inputId: string, invalid: boolean) {
	return {
		"aria-labelledby": labelIdOf(inputId),
		"data-invalid": invalid || undefined,
		id: inputId,
	};
}

const CHIP_CLASS =
	"focus-visible:ring-ring focus-visible:ring-offset-background border-input bg-card text-foreground hover:bg-muted group-data-invalid/choice:border-destructive/70 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground type-label1 max-w-full cursor-pointer rounded-full border px-4 py-2 font-semibold [overflow-wrap:anywhere] transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";

const TOGGLE_CHIP_CLASS =
	"focus-visible:ring-ring focus-visible:ring-offset-background border-input bg-card text-foreground hover:bg-muted group-data-invalid/choice:border-destructive/70 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground type-label1 max-w-full cursor-pointer rounded-full border px-4 py-2 font-semibold [overflow-wrap:anywhere] transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";

const CARD_CLASS =
	"focus-visible:ring-ring border-input bg-card hover:border-border-strong group-data-invalid/choice:border-destructive/70 data-checked:border-primary data-checked:bg-primary-subtle flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none";

function RadioCard({
	option,
	selected,
}: {
	option: ChoiceOption;
	selected: boolean;
}) {
	return (
		<RadioOption className={CARD_CLASS} value={option.value}>
			<span className="min-w-0 flex-1">
				<span className="block font-semibold [overflow-wrap:anywhere]">
					{option.label}
				</span>
				{option.description && (
					<span className="text-muted-foreground block text-sm [overflow-wrap:anywhere]">
						{option.description}
					</span>
				)}
			</span>
			{selected && (
				<Check aria-hidden className="text-primary size-5 shrink-0" />
			)}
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

function ClearSelectionButton({ onClear }: { onClear: () => void }) {
	return (
		<div>
			<Button
				className="text-muted-foreground h-auto px-1 py-0.5 text-xs"
				onClick={onClear}
				size="sm"
				type="button"
				variant="ghost"
			>
				선택 해제
			</Button>
		</div>
	);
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
	const selected = typeof value === "string" ? value : undefined;
	const view: SingleChoiceViewProps = {
		field,
		inputId,
		invalid,
		onSelect: onChange,
		selected,
	};
	let control = <ChoiceChips {...view} />;
	if (field.display === "dropdown") {
		control = <ChoiceDropdown {...view} />;
	} else if (field.display === "cards") {
		control = <ChoiceCards {...view} />;
	}
	if (field.required) {
		return control;
	}
	return (
		<div className="space-y-1.5">
			{control}
			{selected !== undefined && (
				<ClearSelectionButton onClear={() => onChange(undefined)} />
			)}
		</div>
	);
}

export function MultiChoiceField({
	field,
	inputId,
	invalid,
	value,
	onChange,
}: FieldProps<FieldOf<"multi_choice">>) {
	const selected = Array.isArray(value) ? value : [];
	return (
		<ToggleGroup
			{...groupProps(inputId, invalid)}
			aria-invalid={invalid}
			className="group/choice flex flex-wrap gap-2"
			multiple
			onValueChange={(next) => onChange(next.length > 0 ? next : undefined)}
			value={selected}
		>
			{field.options.map((option) => (
				<Toggle
					className={TOGGLE_CHIP_CLASS}
					key={option.value}
					value={option.value}
				>
					{option.label}
				</Toggle>
			))}
		</ToggleGroup>
	);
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
			className="group/choice flex flex-wrap gap-2"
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
