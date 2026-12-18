import { z } from "zod";

import { ID_PATTERN } from "../../../platform/identifiers";
import {
	browserStore,
	useBrowserStore,
} from "../../../platform/ui/browser-store";

const MAX_RECENT_SUBMISSIONS = 5;

const DeviceSubmissionSchema = z.object({
	formSlug: z.string().min(1).max(60).optional(),
	formTitle: z.string().min(1).max(120),
	submissionId: z.string().regex(ID_PATTERN),
	submittedAt: z.number().int().positive().optional(),
});

export type DeviceSubmissionRecord = z.infer<typeof DeviceSubmissionSchema>;

const EMPTY: readonly DeviceSubmissionRecord[] = [];

function parseRecords(value: unknown): readonly DeviceSubmissionRecord[] {
	const parsed = z.array(DeviceSubmissionSchema).safeParse(value);
	return parsed.success ? parsed.data.slice(0, MAX_RECENT_SUBMISSIONS) : EMPTY;
}

const recentSubmissions = browserStore(
	"jwc-form-device-submissions",
	parseRecords,
	EMPTY,
);

/** 이 기기(브라우저)에서 열거나 불러온 신청 내역. 최신순, 중복 없이 최대 5건 */
export function readDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	return recentSubmissions.read();
}

function mergeRecords(
	incoming: readonly DeviceSubmissionRecord[],
	existing: readonly DeviceSubmissionRecord[],
): DeviceSubmissionRecord[] {
	const merged: DeviceSubmissionRecord[] = [];
	for (const item of [...incoming, ...existing]) {
		const foundIndex = merged.findIndex(
			(kept) => kept.submissionId === item.submissionId,
		);
		if (foundIndex !== -1) {
			const kept = merged[foundIndex];
			if (kept) {
				merged[foundIndex] = {
					...item,
					...kept,
					formSlug: kept.formSlug ?? item.formSlug,
					submittedAt: kept.submittedAt ?? item.submittedAt,
				};
			}
			continue;
		}
		if (merged.length < MAX_RECENT_SUBMISSIONS) {
			merged.push(item);
		}
	}
	return merged;
}

export function recordDeviceSubmissions(
	entries: readonly DeviceSubmissionRecord[],
): void {
	const valid: DeviceSubmissionRecord[] = [];
	for (const entry of entries) {
		const checked = DeviceSubmissionSchema.safeParse(entry);
		if (checked.success) {
			valid.push(checked.data);
		}
	}
	if (valid.length === 0) {
		return;
	}
	recentSubmissions.write(mergeRecords(valid, recentSubmissions.read()));
}

export function recordDeviceSubmission(entry: DeviceSubmissionRecord): void {
	recordDeviceSubmissions([entry]);
}

export function useDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	return useBrowserStore(recentSubmissions);
}
