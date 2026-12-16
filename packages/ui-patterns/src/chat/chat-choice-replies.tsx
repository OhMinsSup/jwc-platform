import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldOf } from "@jwc/form-core/definition/fields";
import { Button } from "@jwc/ui/components/button";
import { RadioGroup, RadioOption } from "@jwc/ui/components/radio-group";
import { Toggle, ToggleGroup } from "@jwc/ui/components/toggle-group";
import { ArrowUp, Check } from "lucide-react";

import { SingleChoiceField } from "../form/fields/choice-fields";

const LETTER_A = 65;

const OPTION_ROW_CLASS =
	"ob-option-row focus-visible:ring-ring-halo focus-visible:ring-3 focus-visible:outline-none";

function optionLetter(index: number): string {
	return index < 26
		? String.fromCodePoint(LETTER_A + index)
		: String(index + 1);
}

function OptionRowContent({
	letter,
	label,
	description,
	checked,
}: {
	letter: string;
	label: string;
	description?: string;
	checked: boolean;
}) {
	return (
		<>
			<kbd aria-hidden="true" className="ob-kbd type-caption2">
				{letter}
			</kbd>
			<span className="min-w-0">
				<span className="type-body2 block font-medium [overflow-wrap:anywhere]">
					{label}
				</span>
				{description && (
					<span className="text-muted-foreground type-caption1 mt-0.5 block [overflow-wrap:anywhere]">
						{description}
					</span>
				)}
			</span>
			{checked ? (
				<Check
					aria-hidden="true"
					className="text-primary size-4 shrink-0"
					strokeWidth={2}
				/>
			) : (
				<span aria-hidden="true" className="size-4 shrink-0" />
			)}
		</>
	);
}

function booleanKey(value: AnswerValue | undefined): "true" | "false" | null {
	if (value === true) {
		return "true";
	}
	if (value === false) {
		return "false";
	}
	return null;
}

export function BooleanReply({
	field,
	current,
	onPick,
}: {
	field: FieldOf<"boolean">;
	current: AnswerValue | undefined;
	onPick: (value: boolean) => void;
}) {
	const items = [
		{ key: "true", value: true, label: field.trueLabel, letter: "A" },
		{ key: "false", value: false, label: field.falseLabel, letter: "B" },
	] as const;
	return (
		<RadioGroup
			aria-label={field.label}
			className="gap-0.5"
			onValueChange={(next) => {
				if (next !== null) {
					onPick(next === "true");
				}
			}}
			value={booleanKey(current)}
		>
			{items.map((item) => (
				<RadioOption
					className={OPTION_ROW_CLASS}
					key={item.key}
					onClick={() => {
						if (current === item.value) {
							onPick(item.value);
						}
					}}
					value={item.key}
				>
					<OptionRowContent
						checked={current === item.value}
						label={item.label}
						letter={item.letter}
					/>
				</RadioOption>
			))}
		</RadioGroup>
	);
}

interface SingleChoiceDropdownProps {
	field: FieldOf<"single_choice">;
	invalid: boolean;
	onConfirm: () => void;
	onSelectLocal: (value: AnswerValue | undefined) => void;
	selected: string | undefined;
}

function SingleChoiceDropdown(props: SingleChoiceDropdownProps) {
	const { field, invalid, selected } = props;
	return (
		<div className="space-y-3 px-1.5">
			<SingleChoiceField
				field={field}
				inputId={`chat-field-${field.id}`}
				invalid={invalid}
				onChange={props.onSelectLocal}
				value={selected}
			/>
			<div className="flex justify-end">
				<Button
					className="rounded-full"
					onClick={props.onConfirm}
					size="sm"
					type="button"
				>
					<span>선택 완료</span>
					<ArrowUp aria-hidden="true" className="size-3.5" strokeWidth={2} />
				</Button>
			</div>
		</div>
	);
}

interface SingleChoiceReplyProps extends SingleChoiceDropdownProps {
	current: AnswerValue | undefined;
	onPick: (value: string) => void;
}

export function SingleChoiceReply(props: SingleChoiceReplyProps) {
	const { field, current, onPick } = props;
	if (field.display === "dropdown") {
		return <SingleChoiceDropdown {...props} />;
	}
	const selectedKey = typeof current === "string" ? current : null;
	return (
		<RadioGroup
			aria-label={field.label}
			className="gap-0.5"
			onValueChange={(next) => {
				if (next !== null) {
					onPick(next);
				}
			}}
			value={selectedKey}
		>
			{field.options.map((option, index) => (
				<RadioOption
					className={OPTION_ROW_CLASS}
					key={option.value}
					onClick={() => {
						if (current === option.value) {
							onPick(option.value);
						}
					}}
					value={option.value}
				>
					<OptionRowContent
						checked={current === option.value}
						description={option.description}
						label={option.label}
						letter={optionLetter(index)}
					/>
				</RadioOption>
			))}
		</RadioGroup>
	);
}

export function MultiChoiceReply({
	field,
	selected,
	onChangeSelected,
}: {
	field: FieldOf<"multi_choice">;
	selected: readonly string[];
	onChangeSelected: (next: string[] | undefined) => void;
}) {
	return (
		<ToggleGroup
			aria-label={field.label}
			className="flex-col flex-nowrap gap-0.5"
			multiple
			onValueChange={(next) =>
				onChangeSelected(next.length > 0 ? next : undefined)
			}
			orientation="vertical"
			value={[...selected]}
		>
			{field.options.map((option, index) => (
				<Toggle
					className={OPTION_ROW_CLASS}
					key={option.value}
					value={option.value}
				>
					<OptionRowContent
						checked={selected.includes(option.value)}
						description={option.description}
						label={option.label}
						letter={optionLetter(index)}
					/>
				</Toggle>
			))}
		</ToggleGroup>
	);
}

export function RatingReply({
	field,
	current,
	onPick,
}: {
	field: FieldOf<"rating">;
	current: AnswerValue | undefined;
	onPick: (score: number) => void;
}) {
	const scores = Array.from({ length: field.scale }, (_, i) => i + 1);
	return (
		<RadioGroup
			aria-label={field.label}
			className="flex flex-wrap gap-1.5 px-1.5 py-1"
			onValueChange={(next) => {
				if (next !== null) {
					onPick(Number(next));
				}
			}}
			value={typeof current === "number" ? String(current) : null}
		>
			{scores.map((score) => (
				<RadioOption
					className="ob-kbd type-label1 focus-visible:ring-ring-halo data-checked:bg-primary data-checked:text-primary-foreground hover:bg-primary-subtle size-9 rounded-lg tabular-nums focus-visible:ring-3 focus-visible:outline-none"
					key={score}
					onClick={() => {
						if (current === score) {
							onPick(score);
						}
					}}
					value={String(score)}
				>
					{score}
				</RadioOption>
			))}
		</RadioGroup>
	);
}
