/** 여러 패널과 대화상자가 함께 쓰는 선택지 */
export const ORIENTATIONS = [
	{ label: "가로", value: "landscape" },
	{ label: "세로", value: "portrait" },
] as const;

export const FITS = [
	{ label: "꽉 채우기", value: "cover" },
	{ label: "전체 보이기", value: "contain" },
] as const;
