import { describe, expect, it } from "vite-plus/test";

import { validateAnswers, validatePage } from "../src/answers/validate";
import { parseFormDefinition } from "../src/definition/definition";
import { formLayout } from "../src/definition/layout";
import {
	formatPhone,
	formatPhoneInput,
	isValidPhone,
	normalizePhone,
	validatePhoneDraft,
} from "../src/field-types/text";
import { resolveVisibility, visibleFields } from "../src/logic/visibility";
import { minutesOfDay } from "../src/time";
import { retreat, validRetreatAnswers } from "./fixtures";

function withDateTimeField() {
	const base = retreat();
	const parsed = parseFormDefinition({
		...base,
		fields: [
			...base.fields,
			{
				id: "arrival_at",
				type: "datetime",
				label: "도착 일시",
				min: "2027-01-14T06:00",
				max: "2027-01-17T22:00",
				stepMinutes: 30,
			},
		],
		pages: base.pages.map((page) =>
			page.id === "attendance"
				? { ...page, fieldIds: [...page.fieldIds, "arrival_at"] }
				: page,
		),
	});
	if (!parsed.ok) {
		throw new Error("datetime fixture invalid");
	}
	return parsed.definition;
}

describe(validateAnswers, () => {
	const definition = retreat();
	const dateTimeDef = withDateTimeField();
	const withArrival = (arrival_at: string) =>
		validateAnswers(dateTimeDef, { ...validRetreatAnswers, arrival_at });

	it("정상 답변을 통과시키고 전화번호를 정규화한다", () => {
		const result = validateAnswers(definition, validRetreatAnswers);
		expect(result.ok).toBe(true);
		expect(result.answers.phone).toBe("01012345678");
		expect(result.answers.tf_team).toStrictEqual(["praise", "media"]);
	});

	it("필수 항목 누락을 보고한다", () => {
		const result = validateAnswers(definition, {
			...validRetreatAnswers,
			name: "  ",
		});
		expect(result.ok).toBe(false);
		expect(!result.ok && result.errors.name).toBe("필수 항목입니다");
	});

	it("목록에 없는 옵션 값을 거부한다", () => {
		const result = validateAnswers(definition, {
			...validRetreatAnswers,
			gender: "unknown",
		});
		expect(!result.ok && result.errors.gender).toBe("목록에서 선택해주세요");
	});

	it("차량 지원 가능을 고르면 차량 지원 항목만 보이고 픽업 항목은 숨겨 버린다", () => {
		const result = validateAnswers(definition, {
			...validRetreatAnswers,
			ride_mode: "offer",
			ride_date: "2027-01-15",
			ride_time: "19:00",
			ride_origin: "church",
			ride_seats: "s3",
			ride_return: true,
		});
		expect(result.ok).toBe(true);
		expect(result.answers).toMatchObject({
			ride_date: "2027-01-15",
			ride_time: "19:00",
			ride_origin: "church",
			ride_seats: "s3",
			ride_return: true,
		});
		expect(result.answers.pickup_date).toBeUndefined();
		expect(result.answers.pickup_time).toBeUndefined();
		expect(result.answers.pickup_place).toBeUndefined();
	});

	it("차량 지원 출발 장소에서 수인분당선·기타를 고르면 상세 입력이 필수이고, 교회를 고르면 숨긴다", () => {
		const missing = validateAnswers(definition, {
			...validRetreatAnswers,
			ride_mode: "offer",
			ride_date: "2027-01-15",
			ride_time: "19:00",
			ride_origin: "suin_bundang",
			ride_seats: "s3",
			ride_return: true,
		});
		expect(missing.ok).toBe(false);
		expect(!missing.ok && missing.errors.ride_origin_other).toBe(
			"필수 항목입니다",
		);

		const provided = validateAnswers(definition, {
			...validRetreatAnswers,
			ride_mode: "offer",
			ride_date: "2027-01-15",
			ride_time: "19:00",
			ride_origin: "other",
			ride_origin_other: "판교역 1번 출구",
			ride_seats: "s3",
			ride_return: true,
		});
		expect(provided.ok).toBe(true);
		expect(provided.answers.ride_origin_other).toBe("판교역 1번 출구");

		const otherCleared = validateAnswers(definition, {
			...validRetreatAnswers,
			ride_mode: "offer",
			ride_date: "2027-01-15",
			ride_time: "19:00",
			ride_origin: "church",
			ride_origin_other: "판교역 1번 출구",
			ride_seats: "s3",
			ride_return: true,
		});
		expect(otherCleared.answers.ride_origin_other).toBeUndefined();
	});

	it("픽업 요청인데 픽업 날짜·시간·장소가 없으면 필수 오류", () => {
		const {
			pickup_date: _d,
			pickup_time: _t,
			pickup_place: _p,
			...rest
		} = validRetreatAnswers;
		const result = validateAnswers(definition, rest);
		expect(!result.ok && result.errors.pickup_date).toBe("필수 항목입니다");
		expect(!result.ok && result.errors.pickup_time).toBe("필수 항목입니다");
		expect(!result.ok && result.errors.pickup_place).toBe("필수 항목입니다");
	});

	it("픽업 장소로 수인분당선 지하철역을 고르면 픽업 지하철역이 필수이고, 경기광주역이면 숨긴다", () => {
		const missing = validateAnswers(definition, {
			...validRetreatAnswers,
			pickup_place: "suin_bundang",
		});
		expect(missing.ok).toBe(false);
		expect(!missing.ok && missing.errors.pickup_station).toBe(
			"필수 항목입니다",
		);

		const provided = validateAnswers(definition, {
			...validRetreatAnswers,
			pickup_place: "suin_bundang",
			pickup_station: "죽전역 1번 출구",
		});
		expect(provided.ok).toBe(true);
		expect(provided.answers.pickup_station).toBe("죽전역 1번 출구");

		const cleared = validateAnswers(definition, {
			...validRetreatAnswers,
			pickup_place: "gyeonggi_gwangju",
			pickup_station: "죽전역 1번 출구",
		});
		expect(cleared.answers.pickup_station).toBeUndefined();
	});

	it("차량/픽업을 선택하지 않아도(개별 이동) 통과하며 상세 답변은 버린다", () => {
		const { ride_mode: _, ...rest } = validRetreatAnswers;
		const result = validateAnswers(definition, rest);
		expect(result.ok).toBe(true);
		expect(result.answers.pickup_time).toBeUndefined();
		expect(result.answers.pickup_place).toBeUndefined();
	});

	it("datetime 범위를 경계값으로 검사한다", () => {
		expect(withArrival("2027-01-14T06:00").ok).toBe(true);
		expect(withArrival("2027-01-17T22:00").ok).toBe(true);
		expect(withArrival("2027-01-14T05:30").ok).toBe(false);
		expect(withArrival("2027-01-17T22:30").ok).toBe(false);
	});

	it("datetime 분 단위와 실존 날짜를 검사한다", () => {
		expect(withArrival("2027-01-15T14:15").ok).toBe(false);
		expect(withArrival("2027-02-30T10:00").ok).toBe(false);
	});

	it("휴대전화가 아닌 번호를 거부한다", () => {
		expect(
			validateAnswers(definition, {
				...validRetreatAnswers,
				phone: "02-123-4567",
			}).ok,
		).toBe(false);
		expect(
			validateAnswers(definition, {
				...validRetreatAnswers,
				phone: "+82 10-1234-5678",
			}).ok,
		).toBe(true);
	});

	it("정의에 없는 키는 결과에서 제거한다", () => {
		const result = validateAnswers(definition, {
			...validRetreatAnswers,
			injected: "x",
		});
		expect(result.answers).not.toHaveProperty("injected");
	});

	it("페이지 단위 검증은 해당 페이지 필드만 본다", () => {
		const result = validatePage(
			formLayout(definition),
			{ is_vip: false, name: "홍길동" },
			"personal",
		);
		expect(result.ok).toBe(false);
		expect(Object.keys(result.ok ? {} : result.errors)).toStrictEqual([
			"phone",
			"gender",
			"age_group",
		]);
	});

	it("숨김이 연쇄된다: 픽업 요청 → 차량 출발 상세 숨김", () => {
		const layout = formLayout(definition);
		const state = resolveVisibility(layout, {
			...validRetreatAnswers,
			ride_mode: "pickup",
			ride_origin: "other",
			ride_origin_other: "판교역",
		});
		expect(visibleFields(layout, state).map((field) => field.id)).not.toContain(
			"ride_origin_other",
		);
		expect(state.answers).not.toHaveProperty("ride_origin_other");
	});

	it("회귀: 숫자가 아닌 시각 문자열은 minutesOfDay가 null을 반환한다", () => {
		expect(minutesOfDay("ab:cd")).toBeNull();
		expect(minutesOfDay("09:30")).toBe(570);
	});
});

describe("한국 휴대전화 포맷·검증", () => {
	it("입력하는 중간에도 010-0000-0000 형태로 실시간 하이픈을 채우고 10자리 010에서 뒤로 튀지 않는다", () => {
		expect(formatPhoneInput("010")).toBe("010");
		expect(formatPhoneInput("0101")).toBe("010-1");
		expect(formatPhoneInput("0101234")).toBe("010-1234");
		expect(formatPhoneInput("0101234567")).toBe("010-1234-567");
		expect(formatPhoneInput("01012345678")).toBe("010-1234-5678");
	});

	it("국제 형식·점 구분·초과 자릿수·백스페이스 꼬리 하이픈을 모두 안전하게 정리한다", () => {
		expect(formatPhoneInput("+82 10-1234-5678")).toBe("010-1234-5678");
		expect(formatPhoneInput("+82 010-1234-5678")).toBe("010-1234-5678");
		expect(formatPhoneInput("010.1234.5678")).toBe("010-1234-5678");
		expect(formatPhoneInput("0101234567899")).toBe("010-1234-5678");
		expect(formatPhone("01112345678")).toBe("011-1234-5678");
	});

	it("정규화와 엄격한 한국 휴대전화 유효성 검사를 수행한다 (10자리 010·010-0xxx·예약대역 거절)", () => {
		expect(normalizePhone("+82 10-1234-5678")).toBe("01012345678");
		expect(isValidPhone("010-1234-5678")).toBe(true);
		expect(isValidPhone("011-123-4567")).toBe(true);
		expect(isValidPhone("010-123-4567")).toBe(false);
		expect(isValidPhone("010-5970-1234")).toBe(false);
	});

	it("입력 중 잘못된 접두사(유선·010-0xxx·없는 통신사)는 즉시 오류를 반환한다", () => {
		expect(validatePhoneDraft("010-1234")).toBeNull();
		expect(validatePhoneDraft("02-1234")).not.toBeNull();
		expect(validatePhoneDraft("010-0123")).not.toBeNull();
		expect(validatePhoneDraft("012-3456")).not.toBeNull();
		expect(validatePhoneDraft("999")).not.toBeNull();
	});
});
