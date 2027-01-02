import { validateDefinition } from "@jwc/form-builder/issues";
import type { IssueIndex } from "@jwc/form-builder/issues";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formLayout } from "@jwc/form-core/definition/layout";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import type { LiveRegionHandle } from "@jwc/ui-patterns/components/live-region";
import { useBlocker } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import {
	useDeferredValue,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
	useTransition,
} from "react";
import type { RefObject } from "react";

import type { EditorActions } from "./editor-context";
import { createEditorStore } from "./editor-store";
import type { SaveState } from "./toolbar";

export type CommandOutcome =
	| { ok: true; message: string }
	| {
			ok: false;
			message: string;
			/** 이 편집기를 연 뒤 다른 곳에서 초안을 저장해 멈췄다 */
			stale?: boolean;
	  };

/** 서버 호출 자체는 라우트가 주입한다 (부수효과는 경계에) */
export interface DraftServer {
	/** 다른 곳에서 저장한 내용을 버리고 이 정의로 저장 */
	onOverwrite: (definition: FormDefinition) => Promise<CommandOutcome>;
	/** 저장된 초안을 발행 (호출 전에 편집기가 검증과 저장을 마친다) */
	onPublish: () => Promise<CommandOutcome>;
	/** 저장된 최신 초안으로 편집기를 다시 연다 */
	onReload: () => Promise<CommandOutcome>;
	onSave: (definition: FormDefinition) => Promise<CommandOutcome>;
}

/**
 * 편집 상태 + 파생 데이터.
 * - 정의와 저장 스냅샷은 인스턴스별 store 하나 (액션 데이터 → 순수 리듀서)
 * - 인덱스는 정의가 바뀔 때 한 번, 검증은 useDeferredValue로 입력보다 늦게 한 번
 */
export function useEditorState(
	initial: FormDefinition,
	publishedFieldIds: readonly string[],
	/** 화면 낭독기 알림 영역. 마운트 전·해제 후(null)의 알림은 버린다 (알림 상태는 LiveRegion 안에만 있다) */
	announcer: RefObject<LiveRegionHandle | null>,
) {
	// oxlint-disable-next-line react/hook-use-state -- store는 마운트 동안 교체하지 않는다. useState로 인스턴스 수명을 보장한다.
	const [editor] = useState(() => createEditorStore(initial));
	const definition = useSelector(editor.store, (state) => state.definition);
	const dirty = useSelector(
		editor.store,
		(state) => state.definition !== state.saved,
	);

	const index: FormLayout = useMemo(() => formLayout(definition), [definition]);
	const deferred = useDeferredValue(definition, initial);
	const issues: IssueIndex = useMemo(
		() => validateDefinition(deferred),
		[deferred],
	);

	const [lockedFieldIds, setLockedFieldIds] = useState<ReadonlySet<string>>(
		() => new Set(publishedFieldIds),
	);
	const actions = useMemo<EditorActions>(
		() => ({
			dispatch: editor.dispatch,
			getDefinition: editor.getDefinition,
			announce: (message) => announcer.current?.announce(message),
			lockedFieldIds,
		}),
		[editor, announcer, lockedFieldIds],
	);
	return {
		definition,
		dirty,
		getDefinition: editor.getDefinition,
		isDirty: editor.isDirty,
		setSaved: editor.setSaved,
		/** 발행되는 것은 저장된 초안이므로 그 질문 id를 잠근다 */
		markPublished: () => {
			const { fields } = editor.store.get().saved;
			setLockedFieldIds(new Set(fields.map(({ id }) => id)));
		},
		index,
		issues,
		actions,
	};
}

interface CommandDeps extends DraftServer {
	getDefinition: () => FormDefinition;
	isDirty: () => boolean;
	markPublished: () => void;
	markSaved: (definition: FormDefinition) => void;
	/** 발행 전 검증 실패 시 첫 오류로 안내 */
	onInvalid: (issues: IssueIndex) => void;
}

/** React 19 async useTransition + 중복 실행 방지 */
function useBusyRunner() {
	const [pending, startTransition] = useTransition();
	const [notice, setNotice] = useState<string | null>(null);
	const [stale, setStale] = useState(false);
	const inFlightRef = useRef(false);

	const run = (
		action: () => Promise<CommandOutcome>,
		fallbackMessage: string,
	): Promise<boolean> => {
		if (inFlightRef.current) {
			return Promise.resolve(false);
		}
		inFlightRef.current = true;
		setStale(false);
		// oxlint-disable-next-line promise/avoid-new -- startTransition(async)의 완료 bool을 호출자에게 돌려준다
		return new Promise<boolean>((resolve) => {
			startTransition(async () => {
				let ok = false;
				try {
					const outcome = await action();
					setNotice(outcome.message);
					setStale(!outcome.ok && outcome.stale === true);
					({ ok } = outcome);
				} catch {
					setNotice(fallbackMessage);
				}
				inFlightRef.current = false;
				resolve(ok);
			});
		});
	};

	return {
		busy: pending,
		dismissStale: () => setStale(false),
		notice,
		run,
		setNotice,
		stale,
	};
}

/** 초안 저장과, 다른 곳의 저장과 부딪혔을 때 고르는 명령 */
function draftCommands(
	{
		getDefinition,
		markSaved,
		onOverwrite,
		onReload,
		onSave,
	}: Omit<CommandDeps, "isDirty" | "markPublished" | "onInvalid" | "onPublish">,
	run: ReturnType<typeof useBusyRunner>["run"],
) {
	const store = async (send: DraftServer["onSave"]): Promise<boolean> => {
		const snapshot = getDefinition();
		const ok = await run(
			() => send(snapshot),
			"저장하지 못했습니다. 잠시 후 다시 시도해주세요.",
		);
		if (ok) {
			markSaved(snapshot);
		}
		return ok;
	};
	return {
		overwrite: () => store(onOverwrite),
		reload: () =>
			run(
				onReload,
				"최신 초안을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.",
			),
		save: () => store(onSave),
	};
}

export function useEditorCommands(deps: CommandDeps) {
	const { run, setNotice, ...status } = useBusyRunner();
	const draft = draftCommands(deps, run);

	const publish = async () => {
		const fresh = validateDefinition(deps.getDefinition());
		if (fresh.total > 0) {
			setNotice(
				`고칠 곳 ${fresh.total}건이 있어 발행할 수 없습니다. 첫 오류로 이동합니다.`,
			);
			deps.onInvalid(fresh);
			return;
		}
		if (deps.isDirty() && !(await draft.save())) {
			return;
		}
		if (
			await run(
				deps.onPublish,
				"발행하지 못했습니다. 잠시 후 다시 시도해주세요.",
			)
		) {
			deps.markPublished();
		}
	};

	return { ...draft, ...status, publish };
}

export function saveStateOf(busy: boolean, dirty: boolean): SaveState {
	if (busy) {
		return "saving";
	}
	return dirty ? "dirty" : "saved";
}

const SAVE_KEY = "s";

/** ⌘S / Ctrl+S → 초안 저장 (React 19.2 useEffectEvent로 리스너를 한 번만 등록한다) */
export function useSaveShortcut(
	save: () => Promise<boolean>,
	isDirty: () => boolean,
): void {
	const onKey = useEffectEvent((event: KeyboardEvent) => {
		if (
			(event.metaKey || event.ctrlKey) &&
			event.key.toLowerCase() === SAVE_KEY
		) {
			event.preventDefault();
			if (isDirty()) {
				// 결과(성공/실패)는 save가 notice로 알린다
				void save();
			}
		}
	});
	useEffect(() => {
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
}

/** 저장하지 않은 변경이 있으면 앱 내 이동은 확인 창으로, 탭 닫기는 브라우저 경고로 막는다 */
export function useLeaveGuard(isDirty: () => boolean) {
	return useBlocker({
		shouldBlockFn: isDirty,
		enableBeforeUnload: isDirty,
		withResolver: true,
	});
}
