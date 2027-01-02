import type { EditorDispatch } from "@jwc/form-builder/actions";
import type { IssueIndex } from "@jwc/form-builder/issues";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import { createContext, use } from "react";

/**
 * 컨텍스트를 변경 빈도별로 나눈다 (React 19: `<Context value={...}>` 직접 렌더 + `use()`로 읽기).
 * - Actions: 발행할 때만 (dispatch, 최신 상태 읽기, 알림, 잠긴 질문 id) → 편집 중에는 구독해도 리렌더 없음
 * - Index: 정의가 바뀔 때마다
 * - Issues: 검증이 끝날 때만 (useDeferredValue로 입력보다 늦게)
 */
export interface EditorActions {
	/** 스크린리더 알림 (aria-live) */
	announce: (message: string) => void;
	dispatch: EditorDispatch;
	/** 이벤트 핸들러에서 최신 정의를 읽는다 (렌더 중에는 쓰지 않는다) */
	getDefinition: () => FormDefinition;
	lockedFieldIds: ReadonlySet<string>;
}

export const EditorActionsContext = createContext<EditorActions | null>(null);
export const EditorIndexContext = createContext<FormLayout | null>(null);
export const EditorIssuesContext = createContext<IssueIndex | null>(null);

function required<T>(value: T | null, name: string): T {
	if (value === null) {
		throw new Error(`${name} must be used inside <FormBuilder>`);
	}
	return value;
}

export function useEditorActions(): EditorActions {
	return required(use(EditorActionsContext), "useEditorActions");
}

export function useEditorIndex(): FormLayout {
	return required(use(EditorIndexContext), "useEditorIndex");
}

export function useEditorIssues(): IssueIndex {
	return required(use(EditorIssuesContext), "useEditorIssues");
}
