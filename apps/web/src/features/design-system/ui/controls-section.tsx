import { FormRow, Section } from "@jwc/ui-patterns/components/form-controls";
import { SearchInput } from "@jwc/ui-patterns/components/search-input";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { Button } from "@jwc/ui/components/button";
import { Checkbox } from "@jwc/ui/components/checkbox";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@jwc/ui/components/radio-group";
import { Switch } from "@jwc/ui/components/switch";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@jwc/ui/components/tabs";
import { Textarea } from "@jwc/ui/components/textarea";
import { Plus, Sparkles } from "lucide-react";
import { useState } from "react";

const BUTTON_VARIANTS = [
	{ variant: "default", label: "Primary" },
	{ variant: "outline", label: "Outline" },
	{ variant: "secondary", label: "Secondary" },
	{ variant: "ghost", label: "Ghost" },
	{ variant: "destructive", label: "Destructive" },
	{ variant: "link", label: "Link" },
] as const;

const SEGMENT_OPTIONS = [
	{ value: "all", label: "전체" },
	{ value: "open", label: "접수 중" },
	{ value: "closed", label: "마감" },
] as const;

function ButtonShowcase() {
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				{BUTTON_VARIANTS.map((item) => (
					<Button key={item.variant} variant={item.variant}>
						{item.label}
					</Button>
				))}
				<Button disabled>Disabled</Button>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<Button size="xs">XS</Button>
				<Button size="sm">SM</Button>
				<Button size="default">Default</Button>
				<Button size="lg">
					<Sparkles aria-hidden />
					Large CTA
				</Button>
				<Button aria-label="항목 추가" size="icon" variant="outline">
					<Plus aria-hidden />
				</Button>
			</div>
		</div>
	);
}

function InputShowcase() {
	const [query, setQuery] = useState("");
	const [name, setName] = useState("김원티드");
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<FormRow hint="공개·관리자 기본 텍스트 입력입니다." label="기본 입력">
				{({ inputId, describedBy }) => (
					<Input
						aria-describedby={describedBy}
						id={inputId}
						onChange={(event) => setName(event.target.value)}
						placeholder="이름을 입력하세요"
						value={name}
					/>
				)}
			</FormRow>
			<FormRow error="올바른 이메일 형식이 아닙니다." label="오류 상태">
				{({ inputId, describedBy, invalid }) => (
					<Input
						aria-describedby={describedBy}
						aria-invalid={invalid}
						defaultValue="invalid-email"
						id={inputId}
						type="email"
					/>
				)}
			</FormRow>
			<FormRow label="검색 입력">
				{() => (
					<SearchInput label="신청서 검색" onChange={setQuery} value={query} />
				)}
			</FormRow>
			<FormRow label="여러 줄 입력">
				{({ inputId }) => (
					<Textarea id={inputId} placeholder="안내 문구나 메모를 입력하세요" />
				)}
			</FormRow>
		</div>
	);
}

function ChoiceControls() {
	const [checked, setChecked] = useState(true);
	const [enabled, setEnabled] = useState(true);
	const [radio, setRadio] = useState("cards");
	return (
		<div className="space-y-4">
			<div className="flex items-center gap-2.5">
				<Checkbox
					checked={checked}
					id="ds-check"
					onCheckedChange={(next) => setChecked(next === true)}
				/>
				<Label htmlFor="ds-check">개인정보 수집 및 이용에 동의합니다</Label>
			</div>
			<div className="flex items-center gap-4">
				<div className="flex items-center gap-2">
					<Switch
						checked={enabled}
						id="ds-switch"
						onCheckedChange={setEnabled}
					/>
					<Label htmlFor="ds-switch">안내 문자 발송</Label>
				</div>
				<Switch
					aria-label="소형 스위치"
					checked={enabled}
					onCheckedChange={setEnabled}
					size="sm"
				/>
			</div>
			<RadioGroup
				aria-label="선택 방식"
				onValueChange={(next) => next !== null && setRadio(next)}
				value={radio}
			>
				<div className="flex items-center gap-2">
					<RadioGroupItem id="ds-radio-cards" value="cards" />
					<Label htmlFor="ds-radio-cards">카드형 선택</Label>
				</div>
				<div className="flex items-center gap-2">
					<RadioGroupItem id="ds-radio-chips" value="chips" />
					<Label htmlFor="ds-radio-chips">칩형 선택</Label>
				</div>
			</RadioGroup>
		</div>
	);
}

function NavigationControls() {
	const [segment, setSegment] = useState("open");
	return (
		<div className="space-y-4">
			<div className="space-y-2">
				<p className="type-label2 text-muted-foreground font-medium">
					SegmentedControl
				</p>
				<SegmentedControl
					label="폼 상태 필터"
					onChange={setSegment}
					segments={SEGMENT_OPTIONS}
					value={segment}
				/>
			</div>
			<Tabs defaultValue="questions">
				<TabsList>
					<TabsTrigger value="questions">질문</TabsTrigger>
					<TabsTrigger value="settings">설정</TabsTrigger>
					<TabsTrigger value="preview">미리보기</TabsTrigger>
				</TabsList>
				<TabsContent className="text-muted-foreground pt-2" value="questions">
					질문 목록을 구성하는 편집 탭입니다.
				</TabsContent>
				<TabsContent className="text-muted-foreground pt-2" value="settings">
					접수 기간과 회비·시트 연동을 설정합니다.
				</TabsContent>
				<TabsContent className="text-muted-foreground pt-2" value="preview">
					신청자가 보게 될 실제 폼 화면을 미리 봅니다.
				</TabsContent>
			</Tabs>
		</div>
	);
}

function SelectionShowcase() {
	return (
		<div className="grid gap-6 sm:grid-cols-2">
			<ChoiceControls />
			<NavigationControls />
		</div>
	);
}

/** 기본 인터랙션 컨트롤 카탈로그 */
export function ControlsSection() {
	return (
		<div className="space-y-6">
			<Section
				description="Montage Solid / Outlined / Secondary / Ghost / Destructive 변형과 크기 단계입니다."
				id="ds-buttons"
				title="버튼 (Button)"
			>
				<ButtonShowcase />
			</Section>
			<Section
				description="12px 반경·카드 표면·Montage 포커스 헤일로가 기본 적용됩니다."
				id="ds-inputs"
				title="텍스트 입력 (Input · Textarea)"
			>
				<InputShowcase />
			</Section>
			<Section
				description="@ui-sdk/react 상태 속성(data-checked · data-selected)으로 동작하는 선택 컨트롤입니다."
				id="ds-selection"
				title="선택 & 전환 (Checkbox · Switch · Radio · Tabs)"
			>
				<SelectionShowcase />
			</Section>
		</div>
	);
}
