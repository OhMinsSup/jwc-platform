/** Workers/브라우저/Node 공통 바이트 인코딩 (Buffer 미사용) */

const BASE64_CHUNK = 0x80_00;
const HEX_TABLE = Array.from({ length: 256 }, (_, value) =>
	value.toString(16).padStart(2, "0"),
);
const UTF8_ENCODER = new TextEncoder();

export function bytesToBase64(bytes: Uint8Array): string {
	let binary = "";
	for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK) {
		binary += String.fromCodePoint(
			...bytes.subarray(offset, offset + BASE64_CHUNK),
		);
	}
	return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) {
		// atob 결과는 0–255 문자만 담으므로 i < length 범위에서 값이 항상 있다
		bytes[i] = binary.codePointAt(i) ?? 0;
	}
	return bytes;
}

const BASE64_PADDING = /[=]+$/u;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/u;

export function bytesToBase64Url(bytes: Uint8Array): string {
	return bytesToBase64(bytes)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(BASE64_PADDING, "");
}

export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
	if (!BASE64URL_PATTERN.test(input)) {
		throw new Error("올바른 base64url 형식이 아닙니다");
	}
	const remainder = input.length % 4;
	const padding = remainder === 0 ? "" : "=".repeat(4 - remainder);
	const base64 = input.replaceAll("-", "+").replaceAll("_", "/") + padding;
	return base64ToBytes(base64);
}

export function bytesToHex(bytes: Uint8Array): string {
	let hex = "";
	for (const byte of bytes) {
		hex += HEX_TABLE[byte] ?? "";
	}
	return hex;
}

const HEX_PATTERN = /^(?:[\da-f]{2})*$/u;

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
	if (!HEX_PATTERN.test(hex)) {
		throw new Error("올바른 hex 형식이 아닙니다");
	}
	const bytes = new Uint8Array(hex.length / 2);
	for (let index = 0; index < bytes.length; index += 1) {
		bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
	}
	return bytes;
}

export function utf8(text: string): Uint8Array<ArrayBuffer> {
	return UTF8_ENCODER.encode(text);
}

const ID_BYTES = 16;

/** 추측 불가능한 128비트 식별자 (URL 안전) */
export function randomId(): string {
	return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(ID_BYTES)));
}
