import { Button } from "@jwc/ui/components/button";
import { usePushDrawerSlot } from "@jwc/ui/components/push-drawer";
import { OVERLAY_BACKDROP_CLASS } from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	Drawer as UiDrawer,
	DrawerBackdrop as UiDrawerBackdrop,
	DrawerClose as UiDrawerClose,
	DrawerContent as UiDrawerContent,
	DrawerDescription as UiDrawerDescription,
	DrawerHandle as UiDrawerHandle,
	DrawerTitle as UiDrawerTitle,
	DrawerTrigger as UiDrawerTrigger,
} from "@ui-sdk/react/drawer";
import { XIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

/** 서랍이 닿는 화면 가장자리에는 노치 폭만큼 투명 테두리를 더해 내용이 노치 아래로 들어가지 않게 한다 (노치가 없으면 0) */
const CONTENT_CLASS =
	"group/drawer-content bg-popover text-popover-foreground border-border shadow-elev-xl relative z-50 flex flex-col gap-4 bg-clip-padding text-sm outline-none data-[side=bottom]:w-full data-[side=bottom]:max-h-[85dvh] data-[side=bottom]:rounded-t-3xl data-[side=bottom]:border-t data-[side=top]:w-full data-[side=top]:max-h-[85dvh] data-[side=top]:rounded-b-3xl data-[side=top]:border-b data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:sm:max-w-sm data-[side=left]:border-r data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:sm:max-w-sm data-[side=right]:border-l data-[side=left]:border-l-[length:env(safe-area-inset-left)] data-[side=left]:border-l-transparent data-[side=right]:border-r-[length:env(safe-area-inset-right)] data-[side=right]:border-r-transparent data-[side=bottom]:border-l-[length:env(safe-area-inset-left)] data-[side=bottom]:border-r-[length:env(safe-area-inset-right)] data-[side=bottom]:border-l-transparent data-[side=bottom]:border-r-transparent";

/**
 * `push`: 가장 가까운 PushDrawerScope의 서랍 뿌리를 빌려 열어, 그 화면을 서랍과 함께 밀어낸다.
 * 이때는 open·onOpenChange만 쓰고 쪽은 왼쪽으로 고정된다. 뿌리를 쥐지 않은 동안에는 내용을 그리지 않으므로
 * 여는 버튼(Trigger)은 서랍 밖에 두고 open으로 연다. Scope가 없으면 보통 서랍으로 연다.
 */
function Drawer({
	push = false,
	...props
}: ComponentProps<typeof UiDrawer> & { push?: boolean }) {
	const role = usePushDrawerSlot(push, props.open, props.onOpenChange);
	if (role === "plain") {
		return <UiDrawer data-slot="drawer" {...props} />;
	}
	return role === "owner" ? props.children : null;
}

function DrawerTrigger(props: ComponentProps<typeof UiDrawerTrigger>) {
	return <UiDrawerTrigger data-slot="drawer-trigger" {...props} />;
}

function DrawerClose(props: ComponentProps<typeof UiDrawerClose>) {
	return <UiDrawerClose data-slot="drawer-close" {...props} />;
}

function DrawerBackdrop({
	className,
	...props
}: ComponentProps<typeof UiDrawerBackdrop>) {
	return (
		<UiDrawerBackdrop
			className={partClass(OVERLAY_BACKDROP_CLASS, className)}
			data-slot="drawer-overlay"
			{...props}
		/>
	);
}

function DrawerContent({
	className,
	children,
	showBackdrop = true,
	showCloseButton = true,
	showHandle = false,
	...props
}: Omit<ComponentProps<typeof UiDrawerContent>, "children"> & {
	children?: ReactNode;
	/** 뒤 화면을 계속 쓰는 서랍(modal={false})은 어둡게 하지 않는다 */
	showBackdrop?: boolean;
	showCloseButton?: boolean;
	showHandle?: boolean;
}) {
	return (
		<>
			{showBackdrop && <DrawerBackdrop />}
			<UiDrawerContent
				className={partClass(CONTENT_CLASS, className)}
				data-slot="drawer-content"
				{...props}
			>
				{showHandle && (
					<UiDrawerHandle
						aria-label="시트 높이 조절"
						className="bg-muted mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full"
					/>
				)}
				{children}
				{showCloseButton && (
					<UiDrawerClose
						data-slot="drawer-close"
						render={
							<Button
								className="absolute top-3 right-3 rounded-full"
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<XIcon aria-hidden />
						<span className="sr-only">닫기</span>
					</UiDrawerClose>
				)}
			</UiDrawerContent>
		</>
	);
}

function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			className={cn("flex flex-col gap-0.5 p-4", className)}
			data-slot="drawer-header"
			{...props}
		/>
	);
}

function DrawerFooter({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			className={cn("mt-auto flex flex-col gap-2 p-4", className)}
			data-slot="drawer-footer"
			{...props}
		/>
	);
}

function DrawerTitle({
	className,
	...props
}: ComponentProps<typeof UiDrawerTitle>) {
	return (
		<UiDrawerTitle
			className={partClass(
				"type-headline1 text-foreground font-semibold",
				className,
			)}
			data-slot="drawer-title"
			{...props}
		/>
	);
}

function DrawerDescription({
	className,
	...props
}: ComponentProps<typeof UiDrawerDescription>) {
	return (
		<UiDrawerDescription
			className={partClass("text-muted-foreground type-label1", className)}
			data-slot="drawer-description"
			{...props}
		/>
	);
}

export {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
};
