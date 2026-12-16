import {
	opNeedsValue,
	RULE_SPEC_BY_TYPE,
	valueChoicesOf,
} from "@jwc/form-builder/conditions";
import type { ConditionRule } from "@jwc/form-builder/conditions";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { DatePicker } from "@jwc/ui-patterns/components/date-picker";
import { NumberInput } from "@jwc/ui-patterns/components/form-controls";
import { ChoiceSelect } from "@jwc/ui-patterns/components/pickers";
import { TimePicker } from "@jwc/ui-patterns/components/time-picker";
import { Checkbox } from "@jwc/ui/components/checkbox";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { useId } from "react";

interface RuleValueInputProps {
	field: FieldDef;
	label: string;
	onChange: (rule: ConditionRule) => void;
	rule: ConditionRule;
}

const TRIGGER = "w-full bg-background sm:w-48";

function OptionValues({ field, rule, label, onChange }: RuleValueInputProps) {
	const groupId = useId();
	if (!("options" in field)) {
		return null;
	}
	const selected = new Set(rule.values);
	const toggle = (value: string, on: boolean) => {
		const values = field.options
			.map((o) => o.value)
			.filter((v) => (v === value ? on : selected.has(v)));
		onChange({ ...rule, values });
	};
	return (
		<fieldset className="flex w-full flex-wrap gap-x-4 gap-y-2">
			<legend className="sr-only">{label}</legend>
			{field.options.map((option) => {
				const id = `${groupId}-${option.value}`;
				return (
					<div className="flex items-center gap-1.5" key={option.value}>
						<Checkbox
							checked={selected.has(option.value)}
							id={id}
							onCheckedChange={(on) => toggle(option.value, on === true)}
						/>
						<Label className="font-normal" htmlFor={id}>
							{option.label}
						</Label>
					</div>
				);
			})}
		</fieldset>
	);
}

function TemporalRuleInput({
	field,
	rule,
	label,
	onChange,
}: RuleValueInputProps) {
	const raw =
		typeof rule.value === "string" && rule.value ? rule.value : undefined;
	if (field.type === "date") {
		return (
			<DatePicker
				className={TRIGGER}
				clearable
				onChange={(value) => onChange({ ...rule, value: value ?? "" })}
				placeholder={label}
				value={raw}
			/>
		);
	}
	return (
		<TimePicker
			className="w-full sm:w-56"
			onChange={(value) => onChange({ ...rule, value: value ?? "" })}
			stepMinutes={field.type === "time" ? field.stepMinutes : undefined}
			value={raw}
		/>
	);
}

/** 질문 유형에 맞는 값 입력. 선택형/예·아니오/날짜·시각은 전용 선택기를 써서 오타와 네이티브 입력 편차를 막는다 */
export function RuleValueInput(props: RuleValueInputProps) {
	const { field, rule, label, onChange } = props;
	if (!opNeedsValue(rule.op)) {
		return null;
	}
	if (rule.op === "in") {
		return <OptionValues {...props} />;
	}
	const listed = valueChoicesOf(field);
	if (listed) {
		return (
			<ChoiceSelect
				choices={listed.choices}
				className={TRIGGER}
				label={label}
				onChange={(raw) => onChange({ ...rule, value: listed.parse(raw) })}
				placeholder="선택"
				value={rule.value === undefined ? undefined : String(rule.value)}
			/>
		);
	}
	if (field.type === "date" || field.type === "time") {
		return <TemporalRuleInput {...props} />;
	}
	if (RULE_SPEC_BY_TYPE[field.type].valueKind === "number") {
		return (
			<NumberInput
				aria-label={label}
				className={TRIGGER}
				onValueChange={(value) => onChange({ ...rule, value: value ?? 0 })}
				value={typeof rule.value === "number" ? rule.value : undefined}
			/>
		);
	}
	return (
		<Input
			aria-label={label}
			className={TRIGGER}
			onChange={(event) => onChange({ ...rule, value: event.target.value })}
			type="text"
			value={String(rule.value ?? "")}
		/>
	);
}
