import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FieldDef, FieldOf } from "@jwc/form-core/definition/fields";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@jwc/ui/components/alert-dialog";
import { Button } from "@jwc/ui/components/button";
import { useSyncExternalStore } from "react";

type EntryField = FieldOf<"boolean">;

/** 정의의 진입 질문. 설정이 없거나 예/아니오 질문이 아니면 undefined */
function entryFieldOf(definition: FormDefinition): EntryField | undefined {
	const fieldId = definition.entry?.fieldId;
	const field = definition.fields.find((f) => f.id === fieldId);
	return field?.type === "boolean" ? field : undefined;
}

/** 페이지에 그릴 질문: 진입 질문은 팝업이 묻으므로 뺀다 */
export function withoutEntryField(
	definition: FormDefinition,
	fields: readonly FieldDef[],
): FieldDef[] {
	const entryId = definition.entry?.fieldId;
	return fields.filter((field) => field.id !== entryId);
}

function unsubscribeNothing() {
	// 바뀌지 않는 값(하이드레이션 여부)이라 해제할 구독이 없다
}
const subscribeNothing = () => unsubscribeNothing;

/** 서버 렌더와 첫 하이드레이션 깜박임을 막기 위해 클라이언트 마운트 뒤에만 팝업을 연다 */
function useHydrated(): boolean {
	return useSyncExternalStore(
		subscribeNothing,
		() => true,
		() => false,
	);
}

interface EntryDialogProps {
	answers: Answers;
	definition: FormDefinition;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
}

/** 진입 질문 팝업. 답이 없는 동안 열려 있고, 닫기(Esc)는 "아니오"로 본다 */
export function EntryDialog({
	definition,
	answers,
	onSetAnswer,
}: EntryDialogProps) {
	const field = entryFieldOf(definition);
	const hydrated = useHydrated();
	if (!field) {
		return null;
	}
	const value = answers[field.id];
	const answer = (next: boolean) => onSetAnswer(field.id, next);
	return (
		<AlertDialog
			onOpenChange={(open) => !open && answer(false)}
			open={hydrated && value === undefined}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{field.label}</AlertDialogTitle>
					{field.description && (
						<AlertDialogDescription className="whitespace-pre-line">
							{field.description}
						</AlertDialogDescription>
					)}
				</AlertDialogHeader>
				<AlertDialogFooter>
					<Button onClick={() => answer(false)} variant="outline">
						{field.falseLabel}
					</Button>
					<Button onClick={() => answer(true)}>{field.trueLabel}</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

interface EntryAnswerProps {
	answers: Answers;
	definition: FormDefinition;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
}

/** 진입 질문이 있는 페이지 맨 위: 고른 답 + 다시 선택(답을 지우면 팝업이 다시 열린다) */
export function EntryAnswer({
	answers,
	definition,
	onSetAnswer,
}: EntryAnswerProps) {
	const field = entryFieldOf(definition);
	const value = field ? answers[field.id] : undefined;
	if (!field || value === undefined) {
		return null;
	}
	return (
		<div className="bg-raised type-label1 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3">
			<p className="min-w-0">
				<span className="text-muted-foreground">{field.label} </span>
				<strong className="font-semibold">
					{formatFieldValue(field, value)}
				</strong>
			</p>
			<Button
				onClick={() => onSetAnswer(field.id, undefined)}
				size="sm"
				type="button"
				variant="ghost"
			>
				다시 선택
			</Button>
		</div>
	);
}
