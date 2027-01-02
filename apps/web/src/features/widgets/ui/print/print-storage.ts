import type { PrintDocument } from "@jwc/print-editor/document";
import { z } from "zod";

/** 편집기가 작업을 두는 곳. 세션은 이 모양만 안다 */
export interface PrintStorage {
	/** 저장한 것이 없으면 null. 문서 모양은 믿지 않고 세션이 검사한다 */
	load: () => Promise<{
		document: unknown;
		images: ReadonlyMap<string, Blob>;
	} | null>;
	/** 문서와 이미지를 한 번에 맞춘다. images에 없는 이미지는 지운다 */
	save: (
		document: PrintDocument,
		images: ReadonlyMap<string, Blob>,
	) => Promise<void>;
}

const DATABASE = "jwc-form-widget:print";
const DOCUMENTS = "documents";
const IMAGES = "images";
const DOCUMENT_KEY = "v1";

const recordsSchema = z.array(
	z.object({ blob: z.instanceof(Blob), id: z.string() }),
);

function failure(): Error {
	return new Error("IndexedDB 작업이 실패했습니다");
}

function settled<T>(request: IDBRequest<T>): Promise<T> {
	// oxlint-disable-next-line promise/avoid-new -- IndexedDB 요청 이벤트(콜백 API)를 Promise로 바꾼다
	return new Promise((resolve, reject) => {
		request.addEventListener("success", () => resolve(request.result));
		request.addEventListener("error", () => reject(request.error ?? failure()));
	});
}

function completed(transaction: IDBTransaction): Promise<void> {
	// oxlint-disable-next-line promise/avoid-new -- 트랜잭션 완료 이벤트(콜백 API)를 Promise로 바꾼다
	return new Promise((resolve, reject) => {
		transaction.addEventListener("complete", () => resolve());
		transaction.addEventListener("abort", () =>
			reject(transaction.error ?? failure()),
		);
	});
}

function openDatabase(): Promise<IDBDatabase> {
	const request = indexedDB.open(DATABASE, 1);
	request.addEventListener("upgradeneeded", () => {
		request.result.createObjectStore(DOCUMENTS);
		request.result.createObjectStore(IMAGES, { keyPath: "id" });
	});
	return settled(request);
}

async function withDatabase<T>(
	work: (database: IDBDatabase) => Promise<T>,
): Promise<T> {
	const database = await openDatabase();
	try {
		return await work(database);
	} finally {
		database.close();
	}
}

async function readAll(database: IDBDatabase) {
	const transaction = database.transaction([DOCUMENTS, IMAGES]);
	const [document, records] = await Promise.all([
		settled<unknown>(transaction.objectStore(DOCUMENTS).get(DOCUMENT_KEY)),
		settled<unknown[]>(transaction.objectStore(IMAGES).getAll()),
	]);
	const images = recordsSchema.parse(records);
	return document === undefined
		? null
		: { document, images: new Map(images.map(({ blob, id }) => [id, blob])) };
}

async function writeAll(
	database: IDBDatabase,
	document: PrintDocument,
	images: ReadonlyMap<string, Blob>,
): Promise<void> {
	const transaction = database.transaction([DOCUMENTS, IMAGES], "readwrite");
	const store = transaction.objectStore(IMAGES);
	const keys = await settled(store.getAllKeys());
	const saved = new Set(keys);
	for (const key of saved) {
		if (typeof key !== "string" || !images.has(key)) {
			store.delete(key);
		}
	}
	for (const [id, blob] of images) {
		// 이미지 내용은 바뀌지 않으므로 처음 한 번만 쓴다
		if (!saved.has(id)) {
			store.put({ blob, id });
		}
	}
	transaction.objectStore(DOCUMENTS).put(document, DOCUMENT_KEY);
	await completed(transaction);
}

/** 이 브라우저의 IndexedDB. localStorage(약 5MB)에는 이미지가 들어가지 않는다 */
export function indexedDbStorage(): PrintStorage {
	return {
		load: () => withDatabase(readAll),
		save: (document, images) =>
			withDatabase((database) => writeAll(database, document, images)),
	};
}
