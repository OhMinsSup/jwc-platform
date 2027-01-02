interface Modifiers {
	altKey: boolean;
	shiftKey: boolean;
}

/** 화살표·방향키 한 번의 배율. Shift는 10배, Alt는 1/10배 */
export function stepScale({ altKey, shiftKey }: Modifiers): number {
	if (shiftKey) {
		return 10;
	}
	return altKey ? 0.1 : 1;
}
