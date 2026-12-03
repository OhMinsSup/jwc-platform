import { Section } from "@jwc/ui-patterns/components/form-controls";
import { COLOR_TOKEN_GROUPS } from "@jwc/ui/lib/color-tokens";
import type { ColorTokenGroup } from "@jwc/ui/lib/color-tokens";
import {
	ELEVATION_TOKENS,
	RADIUS_TOKENS,
	TYPOGRAPHY_TOKENS,
} from "@jwc/ui/lib/tokens";
import { cn } from "@jwc/ui/lib/utils";

function ColorGroupCard({ group }: { group: ColorTokenGroup }) {
	return (
		<div className="space-y-3">
			<h3 className="type-label1 text-muted-foreground font-semibold">
				{group.title}
			</h3>
			<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{group.tokens.map((token) => (
					<li
						className="bg-card border-border flex items-start gap-3 rounded-xl border p-3"
						key={token.variable}
					>
						<span
							aria-hidden
							className={cn(
								"border-border size-10 shrink-0 rounded-lg border",
								token.swatchClass,
							)}
						/>
						<div className="min-w-0 flex-1 space-y-0.5">
							<p className="type-label1 font-semibold">{token.label}</p>
							<p className="text-faint-foreground type-caption1 font-mono">
								{token.variable}
							</p>
							<p className="text-muted-foreground type-caption1 tabular-nums">
								{token.light} / {token.dark}
							</p>
							<p className="text-faint-foreground type-caption1">
								{token.usage}
							</p>
						</div>
					</li>
				))}
			</ul>
		</div>
	);
}

function TypographyList() {
	return (
		<ul className="divide-rule divide-y">
			{TYPOGRAPHY_TOKENS.map((item) => (
				<li
					className="flex flex-col gap-2 py-4 sm:flex-row sm:items-baseline sm:gap-6"
					key={item.className}
				>
					<div className="w-44 shrink-0 space-y-0.5">
						<p className="type-label1 font-semibold">{item.name}</p>
						<p className="text-primary type-caption1 font-mono">
							.{item.className}
						</p>
						<p className="text-faint-foreground type-caption1 tabular-nums">
							{item.fontSize} / {item.lineHeight} · {item.letterSpacing}
						</p>
					</div>
					<p className={cn("min-w-0 flex-1 font-bold", item.className)}>
						{item.sample}
					</p>
				</li>
			))}
		</ul>
	);
}

function ElevationGrid() {
	return (
		<div>
			<h3 className="type-label1 text-muted-foreground mb-3 font-semibold">
				5단계 엘리베이션 그림자
			</h3>
			<div className="grid gap-4 sm:grid-cols-5">
				{ELEVATION_TOKENS.map((elev) => (
					<div
						className={cn(
							"bg-popover border-border flex flex-col justify-between gap-3 rounded-2xl border p-4",
							elev.className,
						)}
						key={elev.token}
					>
						<span className="type-headline2 font-bold">{elev.label}</span>
						<div className="space-y-0.5">
							<p className="text-primary type-caption1 font-mono">
								{elev.className}
							</p>
							<p className="text-muted-foreground type-caption1">
								{elev.usage}
							</p>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function RadiusGrid() {
	return (
		<div>
			<h3 className="type-label1 text-muted-foreground mb-3 font-semibold">
				반경 스케일
			</h3>
			<div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
				{RADIUS_TOKENS.map((radius) => (
					<div
						className={cn(
							"bg-raised border-border flex flex-col gap-1 border p-3.5",
							radius.className,
						)}
						key={radius.token}
					>
						<span className="type-label1 font-semibold tabular-nums">
							{radius.px}
						</span>
						<span className="text-primary type-caption1 font-mono">
							{radius.className}
						</span>
						<span className="text-faint-foreground type-caption1">
							{radius.usage}
						</span>
					</div>
				))}
			</div>
		</div>
	);
}

function ElevationAndRadiusGrid() {
	return (
		<div className="space-y-6">
			<ElevationGrid />
			<RadiusGrid />
		</div>
	);
}

/** 파운데이션 카탈로그: 시맨틱 컬러, 타이포그래피, 엘리베이션·반경 */
export function FoundationsSection() {
	return (
		<div className="space-y-6">
			<Section
				description="packages/ui/src/styles/globals.css 단일 소스의 라이트 / 다크 토큰입니다. 시스템 테마에 따라 자동 전환됩니다."
				id="ds-colors"
				title="시맨틱 컬러 토큰"
			>
				<div className="space-y-6">
					{COLOR_TOKEN_GROUPS.map((group) => (
						<ColorGroupCard group={group} key={group.id} />
					))}
				</div>
			</Section>
			<Section
				description="원티드 공식 Wanted Sans Variable 기반 16단계 타이포그래피 유틸리티입니다."
				id="ds-typography"
				title="타이포그래피 스케일"
			>
				<TypographyList />
			</Section>
			<Section
				description="Montage v4.4.0 5단계 그림자와 6단계 모서리 반경 체계입니다."
				id="ds-elevation"
				title="엘리베이션 & 반경"
			>
				<ElevationAndRadiusGrid />
			</Section>
		</div>
	);
}
