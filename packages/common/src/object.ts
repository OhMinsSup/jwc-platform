/**
 * 코드에서 정의한 상수 레코드(`{ draft: ..., open: ... } as const`)의 키를 키 타입 그대로 돌려준다.
 *
 * 외부 입력 객체에는 쓰지 않는다: 런타임 객체는 타입에 없는 키를 더 가질 수 있어 이 단언이 틀릴 수 있다.
 * 그런 값은 zod 등으로 먼저 검증한다.
 */
export function keysOf<K extends string>(
	record: Readonly<Record<K, unknown>>,
): K[] {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 코드 상수 레코드 전용(위 설명). Object.keys는 string[]만 돌려준다
	return Object.keys(record) as K[];
}

function definedKeyCount(target: object): number {
	let count = 0;
	for (const key of Object.keys(target)) {
		if (Reflect.get(target, key) !== undefined) {
			count += 1;
		}
	}
	return count;
}

function equalArrays(
	left: readonly unknown[],
	right: readonly unknown[],
): boolean {
	return (
		left.length === right.length &&
		left.every((item, index) => sameData(item, right[index]))
	);
}

function equalObjects(left: object, right: object): boolean {
	if (definedKeyCount(left) !== definedKeyCount(right)) {
		return false;
	}
	for (const key of Object.keys(left)) {
		const leftValue: unknown = Reflect.get(left, key);
		if (leftValue === undefined) {
			continue;
		}
		if (
			!Object.hasOwn(right, key) ||
			!sameData(leftValue, Reflect.get(right, key))
		) {
			return false;
		}
	}
	return true;
}

/**
 * 두 JSON 값의 내용이 같은지. 객체의 키 순서는 보지 않고, 값이 undefined인 키는 없는 것과 같게 본다.
 */
export function sameData(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) {
		return true;
	}
	if (
		typeof left !== "object" ||
		typeof right !== "object" ||
		left === null ||
		right === null
	) {
		return false;
	}
	if (Array.isArray(left) || Array.isArray(right)) {
		return (
			Array.isArray(left) && Array.isArray(right) && equalArrays(left, right)
		);
	}
	return equalObjects(left, right);
}
