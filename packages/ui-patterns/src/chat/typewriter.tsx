import { useEffect, useState } from "react";

/**
 * 에이전트 2단계 메시지(설명 → 입력 타이틀)를 그래핌 단위로 순차 타이핑하는 훅과 표시 컴포넌트.
 * 그래핌 UTF-16 끝 오프셋(Int32Array)은 시퀀스 시작 시 한 번 계산하고,
 * 렌더 시에는 오프셋 기반 문자열 슬라이스만 수행한다.
 */

const FIRST_MAX_DURATION_MS = 1050;
const FIRST_MIN_CHAR_MS = 12;
const FIRST_MAX_CHAR_MS = 26;
const SECOND_MAX_DURATION_MS = 650;
const SECOND_MIN_CHAR_MS = 14;
const SECOND_MAX_CHAR_MS = 28;
const MESSAGE_GAP_MS = 180;

const GRAPHEME_SEGMENTER = new Intl.Segmenter("ko", {
	granularity: "grapheme",
});

/** 누적 그래핌 UTF-16 끝 오프셋 배열 (offsets[0] = 0, offsets[k] = k번째 그래핌 끝) */
function graphemeEndOffsets(text: string): Int32Array {
	const ends: number[] = [0];
	for (const seg of GRAPHEME_SEGMENTER.segment(text)) {
		ends.push(seg.index + seg.segment.length);
	}
	return Int32Array.from(ends);
}

export interface TypewriterSequenceState {
	firstDone: boolean;
	firstTyping: boolean;
	firstVisible: string;
	secondDone: boolean;
	secondStarted: boolean;
	secondTyping: boolean;
	secondVisible: string;
	thinking: boolean;
}

type SequencePhase = "thinking" | "first" | "gap" | "second" | "done";

interface SequenceCursor {
	firstEnd: number;
	phase: SequencePhase;
	secondEnd: number;
}

function noopCleanup() {
	// 비활성 턴은 타이머를 만들지 않으므로 정리할 리소스가 없다
}

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function charDelay(
	charCount: number,
	maxTotal: number,
	minMs: number,
	maxMs: number,
): number {
	if (charCount <= 0) {
		return minMs;
	}
	return Math.min(maxMs, Math.max(minMs, Math.floor(maxTotal / charCount)));
}

function initialCursor(
	firstTextLen: number,
	secondTextLen: number,
	active: boolean,
	initialDelayMs: number,
): SequenceCursor {
	if (!active) {
		return { phase: "done", firstEnd: firstTextLen, secondEnd: secondTextLen };
	}
	if (initialDelayMs > 0) {
		return { phase: "thinking", firstEnd: 0, secondEnd: 0 };
	}
	return {
		phase: firstTextLen > 0 ? "first" : "second",
		firstEnd: 0,
		secondEnd: 0,
	};
}

interface TimerRuntime {
	firstDelay: number;
	firstEnds: Int32Array;
	firstIndex: number;
	initialDelayMs: number;
	phase: SequencePhase;
	secondDelay: number;
	secondEnds: Int32Array;
	secondIndex: number;
}

function createRuntime(
	firstText: string,
	secondText: string,
	active: boolean,
	initialDelayMs: number,
): TimerRuntime {
	const firstEnds = graphemeEndOffsets(firstText);
	const secondEnds = graphemeEndOffsets(secondText);
	const firstCount = firstEnds.length - 1;
	const secondCount = secondEnds.length - 1;
	const start = initialCursor(
		firstText.length,
		secondText.length,
		active,
		initialDelayMs,
	);
	return {
		phase: start.phase,
		firstEnds,
		secondEnds,
		firstIndex: start.phase === "done" ? firstCount : 0,
		secondIndex: start.phase === "done" ? secondCount : 0,
		firstDelay: charDelay(
			firstCount,
			FIRST_MAX_DURATION_MS,
			FIRST_MIN_CHAR_MS,
			FIRST_MAX_CHAR_MS,
		),
		secondDelay: charDelay(
			secondCount,
			SECOND_MAX_DURATION_MS,
			SECOND_MIN_CHAR_MS,
			SECOND_MAX_CHAR_MS,
		),
		initialDelayMs,
	};
}

function advanceRuntime(rt: TimerRuntime): number | null {
	const firstCount = rt.firstEnds.length - 1;
	const secondCount = rt.secondEnds.length - 1;
	if (rt.phase === "thinking") {
		rt.phase = firstCount > 0 ? "first" : "second";
		return rt.initialDelayMs;
	}
	if (rt.phase === "first") {
		rt.firstIndex += 1;
		if (rt.firstIndex >= firstCount) {
			rt.firstIndex = firstCount;
			rt.phase = secondCount > 0 ? "gap" : "done";
		}
		return rt.firstDelay;
	}
	if (rt.phase === "gap") {
		rt.phase = "second";
		return MESSAGE_GAP_MS;
	}
	if (rt.phase === "second") {
		rt.secondIndex += 1;
		if (rt.secondIndex >= secondCount) {
			rt.secondIndex = secondCount;
			rt.phase = "done";
		}
		return rt.secondDelay;
	}
	return null;
}

function scheduleReducedMotionDone(
	firstEnd: number,
	secondEnd: number,
	onStep: (cursor: SequenceCursor) => void,
): () => void {
	const id = setTimeout(
		() => onStep({ phase: "done", firstEnd, secondEnd }),
		0,
	);
	return () => clearTimeout(id);
}

function startTypewriterTimer(
	firstText: string,
	secondText: string,
	options: { active: boolean; delay: number },
	onStep: (cursor: SequenceCursor) => void,
): () => void {
	if (!options.active) {
		return noopCleanup;
	}
	if (prefersReducedMotion()) {
		return scheduleReducedMotionDone(
			firstText.length,
			secondText.length,
			onStep,
		);
	}
	let cancelled = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const rt = createRuntime(
		firstText,
		secondText,
		options.active,
		options.delay,
	);
	const schedule = () => {
		if (cancelled || !options.active || rt.phase === "done") {
			return;
		}
		const waitMs = advanceRuntime(rt);
		if (waitMs === null) {
			return;
		}
		const snapshot: SequenceCursor = {
			phase: rt.phase,
			firstEnd: rt.firstEnds[rt.firstIndex] ?? firstText.length,
			secondEnd: rt.secondEnds[rt.secondIndex] ?? secondText.length,
		};
		timer = setTimeout(() => {
			onStep(snapshot);
			schedule();
		}, waitMs);
	};
	schedule();
	return () => {
		cancelled = true;
		if (timer !== undefined) {
			clearTimeout(timer);
		}
	};
}

function toSequenceState(
	cursor: SequenceCursor,
	firstText: string,
	secondText: string,
): TypewriterSequenceState {
	const firstVisible =
		cursor.firstEnd >= firstText.length
			? firstText
			: firstText.slice(0, cursor.firstEnd);
	const secondVisible =
		cursor.secondEnd >= secondText.length
			? secondText
			: secondText.slice(0, cursor.secondEnd);
	return {
		thinking: cursor.phase === "thinking",
		firstVisible,
		firstTyping: cursor.phase === "first",
		firstDone:
			cursor.phase === "gap" ||
			cursor.phase === "second" ||
			cursor.phase === "done",
		secondStarted: cursor.phase === "second" || cursor.phase === "done",
		secondVisible,
		secondTyping: cursor.phase === "second",
		secondDone: cursor.phase === "done",
	};
}

export function useTypewriterSequence(
	firstText: string,
	secondText: string,
	options: { active: boolean; initialDelayMs?: number },
): TypewriterSequenceState {
	const delay = options.initialDelayMs ?? 0;
	const seed = `${firstText}\0${secondText}\0${options.active}\0${delay}`;
	const [state, setState] = useState(() => ({
		seed,
		cursor: initialCursor(
			firstText.length,
			secondText.length,
			options.active,
			delay,
		),
	}));
	const cursor =
		state.seed === seed
			? state.cursor
			: initialCursor(
					firstText.length,
					secondText.length,
					options.active,
					delay,
				);

	useEffect(
		() =>
			startTypewriterTimer(
				firstText,
				secondText,
				{ active: options.active, delay },
				(next) => setState({ seed, cursor: next }),
			),
		[seed, firstText, secondText, options.active, delay],
	);

	return toSequenceState(cursor, firstText, secondText);
}

/** 스크린 리더에는 전체 문장을 즉시 제공하고, 화면에는 한 글자씩 타이핑 효과를 렌더링한다 */
export function TypedText({
	text,
	visible,
	typing,
}: {
	text: string;
	typing: boolean;
	visible: string;
}) {
	if (!typing && visible === text) {
		return text;
	}
	return (
		<>
			<span className="sr-only">{text}</span>
			<span aria-hidden="true">
				{visible}
				{typing && <span className="ob-type-cursor" />}
			</span>
		</>
	);
}
