/**
 * @ui-sdk/core의 `presentation="auto"`가 터치 모바일에서 바텀 시트(`data-presentation="sheet"`)로
 * 전환될 때 공통으로 적용하는 Montage 표면·배경·안전 영역 스타일.
 */
export const OVERLAY_BACKDROP_CLASS =
	"data-open:fade-in-0 data-closed:fade-out-0 data-closed:animate-out data-open:animate-in bg-dimmer fixed inset-0 isolate z-50 duration-150";

/**
 * 바텀 시트의 좌우 safe area. 패딩은 쓰는 쪽(p-0 등)이 덮어쓸 수 있어, 노치 폭만큼 투명 테두리를 더한다.
 * 노치가 없으면 0이라 모양이 바뀌지 않는다.
 */
const SHEET_SAFE_AREA_X =
	"data-sheet:border-l-[length:env(safe-area-inset-left)] data-sheet:border-r-[length:env(safe-area-inset-right)] data-sheet:border-l-transparent data-sheet:border-r-transparent";

/** 팝오버(Select/Menu/DatePicker)가 바텀 시트로 바뀔 때의 공통 규칙 */
export const POPOVER_SHEET_CLASS = `[--sheet-backdrop:var(--dimmer)] data-sheet:static data-sheet:w-full data-sheet:min-w-0 data-sheet:max-w-none data-sheet:max-h-[min(85dvh,var(--available-height,85dvh))] data-sheet:rounded-t-3xl data-sheet:rounded-b-none data-sheet:border-b-0 data-sheet:border-t data-sheet:border-border data-sheet:p-3 data-sheet:pb-[calc(1rem+env(safe-area-inset-bottom))] data-sheet:shadow-elev-xl data-sheet:ring-0 data-sheet:animate-none ${SHEET_SAFE_AREA_X}`;

/** 대화상자(Dialog)가 바텀 시트로 바뀔 때의 공통 규칙 */
export const DIALOG_SHEET_CLASS = `[--sheet-backdrop:var(--dimmer)] data-sheet:static data-sheet:top-auto data-sheet:left-auto data-sheet:translate-x-0 data-sheet:translate-y-0 data-sheet:w-full data-sheet:max-w-none data-sheet:sm:max-w-none data-sheet:max-h-[min(88dvh,var(--available-height,88dvh))] data-sheet:overflow-y-auto data-sheet:rounded-t-3xl data-sheet:rounded-b-none data-sheet:border-t data-sheet:border-border data-sheet:pb-[calc(1rem+env(safe-area-inset-bottom))] data-sheet:shadow-elev-xl data-sheet:ring-0 data-sheet:animate-none ${SHEET_SAFE_AREA_X}`;
