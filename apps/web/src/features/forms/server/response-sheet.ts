import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { SubmissionStoreError } from "@jwc/submission-store";
import { bindSubmissionStore } from "@jwc/submission-store/bound";
import type { BoundSubmissionStore } from "@jwc/submission-store/bound";

import {
	DomainError,
	domainError,
} from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import {
	defaultSpreadsheetId,
	submissionStore,
} from "../../../platform/server/runtime";
import {
	isSameSheet,
	normalizeLocation,
	parseSheetLocation,
	resolveSheet,
	sheetNameCandidates,
} from "../domain/sheet-location";
import type { ResponseSheet, SheetLocation } from "../domain/sheet-location";
import {
	findFormById,
	findVersion,
	listFormsBySheetName,
	updateSheetLocation,
} from "./forms-repository";

/**
 * 폼의 응답 시트 경계(위치 해석·저장소 바인딩·중복 검사·위치 변경).
 * 저장된 설정(spreadsheetId null = 기본)을 여기서 한 번 실제 위치로 바꾸고,
 * 서비스는 그 위치에 묶인 저장소만 쓴다.
 */

const SHEET_TAKEN_MESSAGE =
	"다른 폼이 이미 이 스프레드시트의 같은 탭을 쓰고 있습니다. 탭 이름을 바꿔주세요";
const NO_FREE_SHEET_MESSAGE =
	"이 주소로 쓸 수 있는 시트 탭 이름이 없습니다. 다른 주소를 써주세요";

export function responseSheetOf(location: SheetLocation): ResponseSheet {
	return resolveSheet(location, defaultSpreadsheetId());
}

export function responseStore(
	sheet: ResponseSheet,
	definition: FormDefinition,
): BoundSubmissionStore {
	return bindSubmissionStore(submissionStore(sheet.spreadsheetId), {
		collection: sheet.sheetName,
		definition,
	});
}

/** 저장소 준비 실패 중 운영자가 조치할 수 있는 것(권한/구조)은 그 문장을 그대로 보여 준다 */
export async function prepareStore(store: BoundSubmissionStore): Promise<void> {
	try {
		await store.prepare();
	} catch (error) {
		if (
			error instanceof SubmissionStoreError &&
			(error.failure === "forbidden" || error.failure === "layout")
		) {
			throw new DomainError(error.message, {
				code: "store_misconfigured",
				cause: error,
			});
		}
		throw error;
	}
}

/** 다른 폼이 같은 탭(대소문자 무시)을 쓰는지 */
async function isSheetTaken(
	sheet: ResponseSheet,
	formId: string | null,
): Promise<boolean> {
	const sameName = await listFormsBySheetName(sheet.sheetName);
	return sameName.some(
		(other) =>
			other.id !== formId && isSameSheet(responseSheetOf(other), sheet),
	);
}

/**
 * 새 폼의 탭 이름: 기본 스프레드시트에서 아직 쓰지 않은 첫 이름 (base, base-2, base-3 …).
 * 만들기 화면에는 탭 이름 칸이 없으므로 겹친다고 거절하지 않고 번호를 붙인다 (설정에서 바꿀 수 있다).
 */
export async function firstFreeSheetName(base: string): Promise<string> {
	for (const candidate of sheetNameCandidates(base)) {
		// oxlint-disable-next-line no-await-in-loop -- 앞 후보가 쓰이고 있을 때만 다음 후보를 확인한다 (보통 첫 후보에서 끝난다)
		const taken = await isSheetTaken(
			responseSheetOf({ spreadsheetId: null, sheetName: candidate }),
			null,
		);
		if (!taken) {
			return candidate;
		}
	}
	throw domainError("conflict", NO_FREE_SHEET_MESSAGE);
}

/**
 * 폼의 응답 시트 위치(스프레드시트 + 탭) 변경.
 * 이미 받은 응답은 옮기지 않는다: 바꾼 뒤의 제출·목록·납입 변경은 새 위치를 쓴다 (화면에서 안내).
 */
export async function changeSheetLocation(
	formId: string,
	input: { spreadsheet: string; sheetName: string },
	now: number,
): Promise<SheetLocation> {
	const parsed = parseSheetLocation(input);
	if (!parsed.ok) {
		throw domainError("invalid_input", "시트 설정을 확인해주세요", {
			fieldErrors: parsed.fieldErrors,
		});
	}
	const location = normalizeLocation(parsed.location, defaultSpreadsheetId());
	const sheet = responseSheetOf(location);
	const form = await findFormById(formId);
	if (!form) {
		throw domainError("not_found", "폼을 찾을 수 없습니다");
	}
	if (await isSheetTaken(sheet, form.id)) {
		throw domainError("conflict", SHEET_TAKEN_MESSAGE);
	}
	// 발행된 폼은 저장하기 전에 새 위치를 준비해 본다: 권한이 없으면 여기서 알려 주고 설정은 그대로 둔다
	if (form.publishedVersionId) {
		const version = await findVersion(form.publishedVersionId);
		const parsedDefinition = parseStoredFormDefinition(version?.definition);
		if (!parsedDefinition.ok) {
			throw domainError("not_found", "발행된 폼 버전을 찾을 수 없습니다");
		}
		await prepareStore(responseStore(sheet, parsedDefinition.definition));
	}
	// 검사와 저장 사이에 다른 관리자가 같은 탭을 저장했으면 DB 유니크 인덱스가 막는다
	const outcome = await updateSheetLocation(form.id, location, now);
	if (outcome === "taken") {
		throw domainError("conflict", SHEET_TAKEN_MESSAGE);
	}
	log.info("form.sheet_changed", {
		formId: form.id,
		customSpreadsheet: location.spreadsheetId !== null,
	});
	return location;
}
