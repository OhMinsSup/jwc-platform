import type { StoreMigrationResult } from "@jwc/submission-store/migration";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import {
	applySheetMigrationFn,
	previewSheetMigrationFn,
} from "../functions/sheet-migration";
import type { FormSheetMigrationPreview } from "../server/sheet-migration";

interface MigrationUiState {
	applied: StoreMigrationResult | null;
	data: FormSheetMigrationPreview | null;
	error: string | null;
	preserved: string[] | undefined;
}

const INITIAL_UI_STATE: MigrationUiState = {
	applied: null,
	data: null,
	error: null,
	preserved: undefined,
};

function defaultPreservedOf(state: FormSheetMigrationPreview): string[] {
	return state.preview.extraColumns
		.filter((extra) => extra.preserveByDefault)
		.map((extra) => extra.header);
}

function toggleHeaderList(
	current: readonly string[] | undefined,
	header: string,
	checked: boolean,
): string[] {
	const next = new Set(current);
	if (checked) {
		next.add(header);
	} else {
		next.delete(header);
	}
	return [...next];
}

function migrationPayload(
	formId: string,
	preserveExtraHeaders?: readonly string[],
) {
	return {
		data: {
			formId,
			preserveExtraHeaders: preserveExtraHeaders
				? [...preserveExtraHeaders]
				: undefined,
		},
	};
}

function useMigrationMutations(formId: string) {
	const previewMutation = useMutation({
		mutationFn: (preserveExtraHeaders?: readonly string[]) =>
			previewSheetMigrationFn(migrationPayload(formId, preserveExtraHeaders)),
	});
	const applyMutation = useMutation({
		mutationFn: (preserveExtraHeaders?: readonly string[]) =>
			applySheetMigrationFn(migrationPayload(formId, preserveExtraHeaders)),
	});
	return { previewMutation, applyMutation };
}

async function fetchPreview(
	mutate: (
		headers?: readonly string[],
	) => ReturnType<typeof previewSheetMigrationFn>,
	nextPreserved?: string[],
): Promise<
	| { ok: true; data: FormSheetMigrationPreview; preserved: string[] }
	| { ok: false; message: string }
> {
	try {
		const res = await mutate(nextPreserved);
		if (!res.ok) {
			return { ok: false, message: res.message };
		}
		return {
			ok: true,
			data: res.data,
			preserved: nextPreserved ?? defaultPreservedOf(res.data),
		};
	} catch {
		return {
			ok: false,
			message: "시트 상태를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.",
		};
	}
}

async function executeApply(
	mutate: (
		headers?: readonly string[],
	) => ReturnType<typeof applySheetMigrationFn>,
	preserved: string[] | undefined,
): Promise<
	{ ok: true; data: StoreMigrationResult } | { ok: false; message: string }
> {
	try {
		const res = await mutate(preserved);
		return res.ok
			? { ok: true, data: res.data }
			: { ok: false, message: res.message };
	} catch {
		return {
			ok: false,
			message: "마이그레이션을 실행하지 못했습니다. 원본 탭은 그대로입니다.",
		};
	}
}

export function useSheetMigration(formId: string) {
	const [state, setState] = useState<MigrationUiState>(INITIAL_UI_STATE);
	const { previewMutation, applyMutation } = useMigrationMutations(formId);

	const loadPreview = async (nextPreserved?: string[], keepApplied = false) => {
		setState((prev) => ({
			...prev,
			error: null,
			applied: keepApplied ? prev.applied : null,
		}));
		const outcome = await fetchPreview(
			previewMutation.mutateAsync,
			nextPreserved,
		);
		setState((prev) =>
			outcome.ok
				? { ...prev, data: outcome.data, preserved: outcome.preserved }
				: { ...prev, error: outcome.message },
		);
	};

	const runApply = async () => {
		setState((prev) => ({ ...prev, error: null }));
		const outcome = await executeApply(
			applyMutation.mutateAsync,
			state.preserved,
		);
		if (!outcome.ok) {
			setState((prev) => ({ ...prev, error: outcome.message }));
			return;
		}
		setState((prev) => ({ ...prev, applied: outcome.data }));
		await loadPreview(state.preserved, true);
	};

	return {
		...state,
		applying: applyMutation.isPending,
		handlePreview: () => {
			loadPreview(state.preserved).catch(() => false);
		},
		handleToggleExtra: (header: string, checked: boolean) => {
			loadPreview(toggleHeaderList(state.preserved, header, checked)).catch(
				() => false,
			);
		},
		preserved: state.preserved ?? [],
		previewing: previewMutation.isPending,
		runApply,
	};
}
