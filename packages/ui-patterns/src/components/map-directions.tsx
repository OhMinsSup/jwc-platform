import { Button } from "@jwc/ui/components/button";
import { cn } from "@jwc/ui/lib/utils";
import { ExternalLink, MapPin, Navigation } from "lucide-react";

const EARTH_RADIUS_METERS = 6_378_137;

export interface VenueLocation {
	address: string;
	lat: number;
	lng: number;
	name: string;
}

/** 기본 수련회 장소: 광림수도원 (경기도 광주시 추자길 107) */
export const DEFAULT_RETREAT_VENUE: VenueLocation = {
	name: "광림수도원",
	address: "경기도 광주시 추자길 107",
	lat: 37.36400988,
	lng: 127.20874271,
};

function toWebMercator(lat: number, lng: number): { x: number; y: number } {
	const x = (lng * Math.PI * EARTH_RADIUS_METERS) / 180;
	const rad = (lat * Math.PI) / 180;
	const y = Math.log(Math.tan(Math.PI / 4 + rad / 2)) * EARTH_RADIUS_METERS;
	return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/** 네이버 지도 목적지 길찾기 다이렉트 URL (모바일 앱·웹 공용) */
export function naverMapDirectionsUrl(
	venue: VenueLocation = DEFAULT_RETREAT_VENUE,
): string {
	const { x, y } = toWebMercator(venue.lat, venue.lng);
	return `https://map.naver.com/p/directions/-/${x},${y},${encodeURIComponent(venue.name)},,/-/car`;
}

/** 카카오맵 목적지 길찾기 다이렉트 URL (모바일 앱·웹 공용) */
export function kakaoMapDirectionsUrl(
	venue: VenueLocation = DEFAULT_RETREAT_VENUE,
): string {
	return `https://map.kakao.com/link/to/${encodeURIComponent(venue.name)},${venue.lat},${venue.lng}`;
}

interface MapProviderSpec {
	badgeClass: string;
	buildUrl: (venue: VenueLocation) => string;
	key: "naver" | "kakao";
	label: string;
	mark: string;
	shortLabel: string;
}

const MAP_PROVIDERS: readonly MapProviderSpec[] = [
	{
		key: "naver",
		label: "네이버 지도",
		shortLabel: "네이버",
		mark: "N",
		badgeClass: "bg-success-soft text-success-ink border-success-line",
		buildUrl: naverMapDirectionsUrl,
	},
	{
		key: "kakao",
		label: "카카오맵",
		shortLabel: "카카오",
		mark: "K",
		badgeClass: "bg-warning-soft text-warning border-warning-line",
		buildUrl: kakaoMapDirectionsUrl,
	},
];

function ProviderBadge({
	badgeClass,
	mark,
}: {
	badgeClass: string;
	mark: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex size-5 shrink-0 items-center justify-center rounded-md border text-xs leading-none font-bold",
				badgeClass,
			)}
		>
			{mark}
		</span>
	);
}

function MapLinkButton({
	compact,
	provider,
	venue,
}: {
	compact: boolean;
	provider: MapProviderSpec;
	venue: VenueLocation;
}) {
	const href = provider.buildUrl(venue);
	const label = `${provider.label}에서 ${venue.name} 길찾기`;
	return (
		<Button
			className={cn(
				"justify-between font-medium",
				compact ? "h-10 rounded-full px-3.5" : "h-11 rounded-xl px-3",
			)}
			render={
				// oxlint-disable-next-line jsx-a11y/anchor-has-content -- Button children이 링크 텍스트를 제공한다
				<a
					aria-label={label}
					href={href}
					rel="noopener noreferrer"
					target="_blank"
				/>
			}
			variant="outline"
		>
			<span className="flex min-w-0 items-center gap-2">
				<ProviderBadge badgeClass={provider.badgeClass} mark={provider.mark} />
				<span className="type-label2 truncate">
					{compact ? provider.shortLabel : provider.label}
				</span>
			</span>
			<ExternalLink
				aria-hidden="true"
				className="text-muted-foreground size-3.5 shrink-0"
				strokeWidth={1.75}
			/>
		</Button>
	);
}

function VenueIconStrip({
	className,
	venue,
}: {
	className?: string;
	venue: VenueLocation;
}) {
	return (
		<div
			className={cn(
				"inline-flex flex-wrap items-center justify-center gap-1.5",
				className,
			)}
		>
			<span className="text-muted-foreground type-caption1 mr-0.5 inline-flex items-center gap-1">
				<MapPin aria-hidden="true" className="size-3.5 shrink-0" />
				<span>{venue.name}</span>
			</span>
			{MAP_PROVIDERS.map((provider) => {
				const label = `${provider.label}에서 ${venue.name} 길찾기`;
				return (
					<Button
						className="h-8 gap-1.5 rounded-full px-2.5 font-medium"
						key={provider.key}
						render={
							// oxlint-disable-next-line jsx-a11y/anchor-has-content -- Button children이 링크 텍스트를 제공한다
							<a
								aria-label={label}
								href={provider.buildUrl(venue)}
								rel="noopener noreferrer"
								target="_blank"
							/>
						}
						size="sm"
						variant="outline"
					>
						<ProviderBadge
							badgeClass={provider.badgeClass}
							mark={provider.mark}
						/>
						<span className="type-caption1">{provider.shortLabel}</span>
					</Button>
				);
			})}
		</div>
	);
}

export interface VenueDirectionsProps {
	className?: string;
	variant?: "card" | "compact" | "icons";
	venue?: VenueLocation;
}

/**
 * 네이버 지도 · 카카오맵 길찾기 바로가기 패턴.
 * 완료 화면(card), 드로어·요약(compact), 에이전트 프로필 헤더(icons)에서 재사용한다.
 */
export function VenueDirections({
	className,
	variant = "card",
	venue = DEFAULT_RETREAT_VENUE,
}: VenueDirectionsProps) {
	if (variant === "icons") {
		return <VenueIconStrip className={className} venue={venue} />;
	}
	const compact = variant === "compact";
	return (
		<section
			aria-label={`${venue.name} 길찾기`}
			className={cn(
				"bg-card border-border rounded-2xl border text-left",
				compact ? "space-y-2.5 p-3.5" : "space-y-3.5 p-4 sm:p-5",
				className,
			)}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0 space-y-0.5">
					<p className="type-label1 flex items-center gap-1.5 font-semibold">
						<MapPin
							aria-hidden="true"
							className="text-primary size-4 shrink-0"
							strokeWidth={2}
						/>
						<span className="truncate">{venue.name}</span>
					</p>
					<p className="text-muted-foreground type-caption1 truncate">
						{venue.address}
					</p>
				</div>
				<span className="text-muted-foreground type-caption1 inline-flex shrink-0 items-center gap-1">
					<Navigation aria-hidden="true" className="size-3.5" strokeWidth={2} />
					<span>길찾기</span>
				</span>
			</div>
			<div className="grid grid-cols-2 gap-2">
				{MAP_PROVIDERS.map((provider) => (
					<MapLinkButton
						compact={compact}
						key={provider.key}
						provider={provider}
						venue={venue}
					/>
				))}
			</div>
		</section>
	);
}
