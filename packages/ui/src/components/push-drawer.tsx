import { cn } from "@jwc/ui/lib/utils";
import {
	Drawer as UiDrawer,
	DrawerOutlet as UiDrawerOutlet,
} from "@ui-sdk/react/drawer";
import type { ComponentProps, ReactNode } from "react";
import {
	createContext,
	useCallback,
	useContext,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

type OnOpenChange = ComponentProps<typeof UiDrawer>["onOpenChange"];

/**
 * 밀어내기 서랍의 폭. 서랍 내용 폭과 화면이 밀리는 거리를 같은 값으로 묶어
 * 서랍 오른쪽 끝에 밀린 화면이 틈 없이 붙는다 (작은 화면은 85%, 넓은 화면은 20rem)
 */
const PUSH_DRAWER_WIDTH = "min(85vw, 20rem)";

/**
 * 왼쪽 서랍과 함께 쓰는 서랍 내용 모양.
 * 폭은 기본(3/4·max-w-sm)을 덮어 밀린 거리와 맞추고, 경계선·그림자 대신 밀린 화면의 둥근 모서리로 나눈다
 * (모서리 조각은 globals.css `.jwc-push-drawer`)
 */
export const PUSH_DRAWER_CONTENT_CLASS =
	"jwc-push-drawer data-[side=left]:w-[min(85vw,20rem)] data-[side=left]:sm:max-w-none data-[side=left]:border-r-0 shadow-none";

/** 밀린 화면이 감속을 시작하는 열림 정도. 이보다 덜 열렸을 때는 화면이 천천히 멎는다 */
const PUSH_EASE_ZONE = 0.2;

/**
 * 서랍이 열린 정도(0→1)에 대해 화면이 밀린 비율(0→1).
 * 라이브러리는 그림자까지 가리려고 서랍을 화면 밖 32px까지 밀어 넣으므로, 서랍이 가장자리에 닿을 때(열린 정도 0)
 * 아직 빠르게 움직인다. 화면이 그 속도로 0에 멈추면 착지가 툭 끊기므로, 0 근처는 2차 곡선으로 기울기 0에 닿게 하고
 * 나머지는 직선으로 잇는다(이음매에서 기울기가 같다).
 * 늘 `비율 ≤ 열린 정도`라 밀린 화면은 서랍 가장자리보다 앞서 나오지 않고 서랍 아래에 숨는다 (둘 사이에 틈이 없다).
 */
export function pushedRatio(progress: number): number {
	const p = Math.min(1, Math.max(0, progress));
	const a = PUSH_EASE_ZONE;
	const eased = p < a ? (p * p) / (2 * a) : p - a / 2;
	return eased / (1 - a / 2);
}

/** 키프레임 칸 수. 키프레임 사이는 직선으로 이어지므로 곡선을 잘게 나눈다 */
const PUSH_KEYFRAME_STEPS = 20;

/**
 * 서랍이 열린 정도에 따라 화면이 움직이는 모양(키프레임은 열린 정도 0→1에 고르게 놓인다).
 * 닫혀 있을 때는 `none`으로 두어 변형이 없게 한다 — 0px 이동도 고정(fixed) 자식의 기준 상자를 바꾼다
 */
const PUSH_KEYFRAMES = {
	translate: Array.from({ length: PUSH_KEYFRAME_STEPS + 1 }, (_, step) =>
		step === 0
			? "none"
			: `calc(${PUSH_DRAWER_WIDTH} * ${pushedRatio(step / PUSH_KEYFRAME_STEPS).toFixed(4)}) 0`,
	),
};

/**
 * 서랍 스프링. 기본(iOS 0.34초)보다 조금 느긋하게 해 열고 닫힘이 부드럽게 이어진다.
 * 감쇠비는 기본(1)을 그대로 둬 튀지 않는다
 */
const PUSH_PHYSICS = { response: 0.42 };

/** 범위의 서랍 뿌리를 지금 쥔 `<Drawer push>`와 그 열림 상태 */
export interface PushDrawerSlot {
	id: string;
	onOpenChange: OnOpenChange;
	open: boolean;
}

/** 안쪽 서랍이 알리는 변화: 열림 상태가 바뀌었거나(`open`), 화면에서 사라졌다(`gone`) */
export type PushDrawerChange =
	| { id: string; onOpenChange: OnOpenChange; open: boolean }
	| { gone: true; id: string };

/**
 * 범위 하나에 push 서랍이 여럿 있어도(예: 관리자 메뉴 + 미리보기 대화 메뉴) 뿌리는 하나다.
 * 여는 서랍이 뿌리를 가져가고, 닫힘·사라짐은 지금 주인일 때만 반영한다.
 * 닫힌 주인은 닫히는 모션이 끝나도록 자리를 지킨다.
 */
export function nextPushDrawerSlot(
	current: PushDrawerSlot | null,
	change: PushDrawerChange,
): PushDrawerSlot | null {
	if ("gone" in change) {
		return current?.id === change.id ? null : current;
	}
	if (change.open) {
		return change;
	}
	if (current?.id !== change.id || !current.open) {
		return current;
	}
	return { ...current, open: false };
}

interface PushDrawerScopeValue {
	change: (change: PushDrawerChange) => void;
	ownerId: string | null;
}

const PushDrawerContext = createContext<PushDrawerScopeValue | null>(null);

/** `<Drawer push>`가 할 일: 보통 서랍(plain) · 범위 뿌리에 내용을 그림(owner) · 다른 서랍이 뿌리를 쥠(idle) */
export type PushDrawerRole = "idle" | "owner" | "plain";

/**
 * 안쪽 `<Drawer push>`가 가장 가까운 PushDrawerScope의 서랍 뿌리를 빌려 쓰게 한다.
 * 범위가 없거나 push가 아니면 "plain"(보통 서랍)이다.
 */
export function usePushDrawerSlot(
	push: boolean,
	open: boolean | undefined,
	onOpenChange: OnOpenChange,
): PushDrawerRole {
	const scope = useContext(PushDrawerContext);
	const id = useId();
	const active = push && scope !== null;
	// 렌더마다 새로 만들어지는 콜백을 다시 맡기지 않도록 최신 값만 ref에 둔다
	const latest = useRef(onOpenChange);
	useLayoutEffect(() => {
		latest.current = onOpenChange;
	});
	const forward = useCallback<NonNullable<OnOpenChange>>((next, details) => {
		latest.current?.(next, details);
	}, []);
	const change = scope?.change;
	useLayoutEffect(() => {
		change?.({ id, onOpenChange: forward, open: active && (open ?? false) });
	}, [active, change, forward, id, open]);
	useLayoutEffect(() => () => change?.({ gone: true, id }), [change, id]);
	if (!active) {
		return "plain";
	}
	return scope.ownerId === id ? "owner" : "idle";
}

/**
 * 왼쪽 서랍이 열릴 때 함께 오른쪽으로 밀려나는 화면 범위.
 * 서랍 뿌리(Drawer)와 Outlet을 범위가 늘 들고 있고, 안쪽 `<Drawer push>` 중 연 서랍이 열림 상태와 내용을 맡긴다.
 * 라이브러리 Outlet은 연결된 서랍이 생기거나 사라질 때 감싼 화면을 통째로 다시 만들기 때문에(상태 초기화)
 * 서랍마다 연결하지 않고 범위의 수명에 묶는다.
 * 밀린 화면이 가로 스크롤을 만들지 않게 바깥 상자에서 잘라낸다 (clip은 sticky를 깨지 않는다).
 */
export function PushDrawerScope({
	children,
	className,
	frameClassName,
}: {
	children: ReactNode;
	/** 밀리는 상자(Outlet) */
	className?: string;
	/** 밀린 화면을 잘라내는 바깥 상자. 부모가 flex 틀이면 여기에 크기를 준다 */
	frameClassName?: string;
}) {
	const [slot, setSlot] = useState<PushDrawerSlot | null>(null);
	const change = useCallback((next: PushDrawerChange) => {
		setSlot((current) => nextPushDrawerSlot(current, next));
	}, []);
	const value = useMemo(
		() => ({ change, ownerId: slot?.id ?? null }),
		[change, slot?.id],
	);
	return (
		<PushDrawerContext value={value}>
			<UiDrawer
				onOpenChange={slot?.onOpenChange}
				open={slot?.open ?? false}
				physics={PUSH_PHYSICS}
				side="left"
			>
				<div
					className={cn("overflow-x-clip", frameClassName)}
					data-slot="push-drawer-scope"
				>
					<UiDrawerOutlet className={className} keyframes={PUSH_KEYFRAMES}>
						{children}
					</UiDrawerOutlet>
				</div>
			</UiDrawer>
		</PushDrawerContext>
	);
}
