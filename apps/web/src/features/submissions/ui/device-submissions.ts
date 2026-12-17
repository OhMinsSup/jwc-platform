import { z } from "zod";

import { ID_PATTERN } from "../../../platform/identifiers";
import {
	browserStore,
	useBrowserStore,
} from "../../../platform/ui/browser-store";

const MAX_RECENT_SUBMISSIONS = 5;

const DeviceSubmissionSchema = z.object({
	formTitle: z.string().min(1).max(120),
	submissionId: z.string().regex(ID_PATTERN),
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

/** 이 기기(브라우저)에서 연 신청 내역. 최신순, 중복 없이 최대 5건 */
export function readDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	return recentSubmissions.read();
}

export function recordDeviceSubmission(entry: DeviceSubmissionRecord): void {
	const checked = DeviceSubmissionSchema.safeParse(entry);
	if (!checked.success) {
		return;
	}
	const rest = recentSubmissions
		.read()
		.filter((item) => item.submissionId !== checked.data.submissionId);
	recentSubmissions.write(
		[checked.data, ...rest].slice(0, MAX_RECENT_SUBMISSIONS),
	);
}

export function useDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	return useBrowserStore(recentSubmissions);
}
