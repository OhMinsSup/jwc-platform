import type { EditorAction } from "@jwc/form-builder/actions";
import { editorReducer } from "@jwc/form-builder/reducer";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { createStore } from "@tanstack/react-store";

interface EditorSnapshot {
	definition: FormDefinition;
	saved: FormDefinition;
}

/** 편집기 인스턴스의 TanStack Store 원본. React 구독과 이벤트 명령이 같은 스냅샷을 읽는다. */
export function createEditorStore(initial: FormDefinition) {
	const store = createStore<EditorSnapshot>({
		definition: initial,
		saved: initial,
	});
	return {
		store,
		dispatch: (action: EditorAction) =>
			store.setState((state) => ({
				...state,
				definition: editorReducer(state.definition, action),
			})),
		getDefinition: () => store.get().definition,
		isDirty: () => {
			const { definition, saved } = store.get();
			return definition !== saved;
		},
		setSaved: (saved: FormDefinition) =>
			store.setState((state) => ({ ...state, saved })),
	};
}
