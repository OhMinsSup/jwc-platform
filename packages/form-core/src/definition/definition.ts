import { z } from "zod";

import { fieldSheetColumns } from "../field-types/values";
import { ConditionSchema } from "./condition";
import {
	columnHeaderOf,
	FieldSchema,
	LOCAL_DATETIME_PATTERN,
	MAX_OPTIONS,
} from "./fields";
import { checkDefinitionIntegrity } from "./integrity";
import type { HeaderRules } from "./integrity-types";
import {
	STORED_RESERVED_HEADERS,
	SYSTEM_COLUMN_HEADERS,
} from "./system-columns";

export const DEFINITION_SCHEMA_VERSION = 1;

const PAGE_ID_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/u;
const MAX_FIELDS = 200;
const MAX_PAGES = 50;
const MAX_TEMPLATE_LENGTH = 1000;

/** 편집기가 추가 버튼을 막는 데 쓰는 상한 (스키마와 같은 값) */
export const DEFINITION_LIMITS = {
	fields: MAX_FIELDS,
	pages: MAX_PAGES,
	options: MAX_OPTIONS,
	templateLength: MAX_TEMPLATE_LENGTH,
} as const;

const PageSchema = z.object({
	id: z.string().regex(PAGE_ID_PATTERN, "페이지 id는 소문자로 시작해야 합니다"),
	title: z.string().trim().min(1, "페이지 제목을 입력해주세요").max(100),
	description: z.string().max(500).optional(),
	fieldIds: z
		.array(z.string())
		.min(1, "페이지에 질문이 하나 이상 있어야 합니다")
		.max(MAX_FIELDS),
	showIf: ConditionSchema.optional(),
});

const AmountSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("fixed"), value: z.number().int().min(0) }),
	z.object({
		kind: z.literal("byOption"),
		fieldId: z.string(),
		amounts: z.record(z.string(), z.number().int().min(0)),
	}),
]);

const template = z
	.string()
	.trim()
	.min(1, "알림 문구를 입력해주세요")
	.max(MAX_TEMPLATE_LENGTH);

const NotificationsSchema = z.object({
	onCreate: template.optional(),
	onUpdate: template.optional(),
});

/** 면제 이름 최대 길이 (예: "VIP") — 관리자 표·신청 내역에 짧게 표시된다 */
const MAX_EXEMPTION_LABEL = 30;

/**
 * 회비 면제: 예/아니오 질문(fieldId)에 "예"로 답한 응답은 금액이 0원이다.
 * notifications가 있으면 면제 응답에는 기본 알림 문구 대신 이 문구를 보낸다 (계좌 안내가 필요 없으므로).
 */
const ExemptionSchema = z.object({
	fieldId: z.string(),
	label: z
		.string()
		.trim()
		.min(1, "면제 이름을 입력해주세요")
		.max(MAX_EXEMPTION_LABEL),
	notifications: NotificationsSchema.optional(),
});

const PaymentSchema = z.object({
	/** 입금 계좌 안내 문구 (예: "카카오뱅크 3333-00-0000000 홍길동") */
	account: z.string().trim().min(1, "입금 계좌를 입력해주세요").max(100),
	amount: AmountSchema,
	exemption: ExemptionSchema.optional(),
});

/**
 * 진입 질문: 신청 화면에 들어오면 첫 페이지보다 먼저 팝업으로 묻는 예/아니오 질문.
 * 질문 제목이 팝업 제목, 질문 설명이 본문, 예/아니오 문구가 버튼이 된다.
 * 이후 화면 분기(전용 질문·페이지)는 이 질문을 참조하는 표시 조건(showIf)으로 표현한다.
 */
const EntrySchema = z.object({ fieldId: z.string() });

/**
 * 공개 신청 화면 표시 방식.
 * - form(기본): 페이지 단위 입력 폼
 * - chat: 에이전트가 한 문항씩 대화하듯 묻는 채팅 UI
 */
export const FormPresentationModeSchema = z.enum(["form", "chat"]);
export type FormPresentationMode = z.infer<typeof FormPresentationModeSchema>;

const PresentationSchema = z.object({
	mode: FormPresentationModeSchema.default("form"),
	/** 에이전트 채팅 모드에서 표시할 진행자 이름 (비우면 서비스 이름 사용) */
	assistantName: z.string().trim().min(1).max(40).optional(),
	/** 에이전트 채팅 모드 첫 인사말 (비우면 폼 소개 문구 사용) */
	welcomeMessage: z.string().trim().min(1).max(500).optional(),
});

const BaseDefinitionSchema = z.object({
	schemaVersion: z.literal(DEFINITION_SCHEMA_VERSION),
	title: z.string().trim().min(1, "폼 제목을 입력해주세요").max(100),
	description: z.string().max(2000).optional(),
	/** IANA 타임존. 날짜/시간 표시와 시트 타임스탬프 포맷에 사용 */
	timezone: z.string().min(1).default("Asia/Seoul"),
	/** 이 시각(로컬) 이후 제출 거부 */
	closesAt: z.string().regex(LOCAL_DATETIME_PATTERN).optional(),
	fields: z
		.array(FieldSchema)
		.min(1, "질문이 하나 이상 필요합니다")
		.max(MAX_FIELDS),
	pages: z.array(PageSchema).min(1).max(MAX_PAGES),
	/** 중복 제출 판정 키. 같은 값으로 다시 제출하면 기존 응답을 수정한다. */
	identity: z.object({ fieldId: z.string() }),
	/** SMS 수신 번호로 쓸 phone 필드 */
	contact: z.object({ phoneFieldId: z.string() }).optional(),
	/** 첫 페이지보다 먼저 팝업으로 묻는 예/아니오 질문 */
	entry: EntrySchema.optional(),
	payment: PaymentSchema.optional(),
	notifications: NotificationsSchema.optional(),
	/** 완료 화면 안내 문구 */
	completionMessage: z.string().max(1000).optional(),
	/** 공개 신청 화면 표시 방식 (생략 시 기본 폼 방식) */
	presentation: PresentationSchema.optional(),
});

function definitionSchema(rules: HeaderRules) {
	return BaseDefinitionSchema.superRefine((definition, ctx) => {
		for (const issue of checkDefinitionIntegrity(definition, rules)) {
			ctx.addIssue({
				code: "custom",
				message: issue.message,
				path: issue.path,
			});
		}
	});
}

/**
 * 폼 정의 스키마 (편집·발행용).
 * 구조 검증 + 상호 참조 무결성(필드/페이지/조건/결제/알림)까지 검사한다.
 */
export const FormDefinitionSchema = definitionSchema({
	reservedHeaders: SYSTEM_COLUMN_HEADERS,
	uniqueLabels: true,
	headersOf: (field) => fieldSheetColumns(field).map((column) => column.header),
});

/** 저장된 정의를 읽을 때 쓰는 스키마: STORED_RESERVED_HEADERS만 막고, 헤더 겹침은 질문당 대표 열 하나로 판정한다 */
const StoredFormDefinitionSchema = definitionSchema({
	reservedHeaders: STORED_RESERVED_HEADERS,
	uniqueLabels: false,
	// 나눈 열 이름이 다른 질문과 겹치면 시트에서 앞선 열이 이긴다 (sheet/columns.ts)
	headersOf: (field) => [columnHeaderOf(field)],
});

export type FormDefinition = z.output<typeof FormDefinitionSchema>;
export type FormDefinitionInput = z.input<typeof FormDefinitionSchema>;
export type PageDef = z.infer<typeof PageSchema>;
export type PaymentDef = z.infer<typeof PaymentSchema>;
export type ExemptionDef = z.infer<typeof ExemptionSchema>;
export type PresentationDef = z.infer<typeof PresentationSchema>;
export const NotificationKindSchema = NotificationsSchema.keyof();
export type NotificationKind = z.infer<typeof NotificationKindSchema>;

/** 공개 신청 화면의 표시 방식. 생략된 기존 정의는 모두 기본 폼("form")으로 동작한다. */
export function presentationModeOf(
	definition: Pick<FormDefinition, "presentation">,
): FormPresentationMode {
	return definition.presentation?.mode ?? "form";
}

export type DefinitionParseResult =
	| { ok: true; definition: FormDefinition }
	| { ok: false; issues: { path: string; message: string }[] };

/** 스키마에 직접 적지 않은 일반 오류(범위/형식)를 한국어로. 전역 설정이 아니라 이 파싱에만 적용한다. */
const KOREAN_ERRORS = z.locales.ko().localeError;

function toParseResult(
	result: ReturnType<typeof FormDefinitionSchema.safeParse>,
): DefinitionParseResult {
	if (result.success) {
		return { ok: true, definition: result.data };
	}
	return {
		ok: false,
		issues: result.error.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
		})),
	};
}

/** 외부 입력(관리자 편집기 초안, 발행할 정의)을 경계에서 검증한다. */
export function parseFormDefinition(input: unknown): DefinitionParseResult {
	return toParseResult(
		FormDefinitionSchema.safeParse(input, { error: KOREAN_ERRORS }),
	);
}

/**
 * 이미 발행된 정의(form_versions)를 다시 읽을 때 검증한다. 이후 버전에서 예약한 헤더 때문에
 * 운영 중인 폼이 "손상"으로 막히지 않게 그 규칙만 느슨하다. 나머지 검사는 같다.
 */
export function parseStoredFormDefinition(
	input: unknown,
): DefinitionParseResult {
	return toParseResult(
		StoredFormDefinitionSchema.safeParse(input, { error: KOREAN_ERRORS }),
	);
}
