import { bytesOfChunk, type DatabaseLayout } from "../db/chunks.ts";

/* The offline copy of a dictionary: every chunk of one database version, whole,
   in a cache of its own. This module writes it; public/sw.js reads it and
   answers the database's requests from it. The two names below are the
   contract between them and are spelled the same in sw.js. */
const DB_CACHE_PREFIX = "yomidachi-db-";
/* Written last. Its presence is what makes a copy count as usable offline. */
const COMPLETE_MARKER = "complete";

/* Enough to keep a phone's connection busy without holding many 10 MB bodies in memory. */
const PARALLEL_DOWNLOADS = 3;

const cacheName = (layout: DatabaseLayout) => DB_CACHE_PREFIX + layout.version;
const markerUrl = (layout: DatabaseLayout) => new URL(COMPLETE_MARKER, layout.chunkUrls[0]).href;

export function isSupported(): boolean {
	return "serviceWorker" in navigator && "caches" in window;
}

export interface StoredCopy {
	complete: boolean;
	storedBytes: number;
}

export async function inspect(layout: DatabaseLayout): Promise<StoredCopy> {
	if (!(await caches.has(cacheName(layout)))) return { complete: false, storedBytes: 0 };
	const cache = await caches.open(cacheName(layout));
	const stored = new Set((await cache.keys()).map((request) => request.url));
	const storedBytes = layout.chunkUrls.reduce((sum, url, i) => (stored.has(url) ? sum + bytesOfChunk(layout, i) : sum), 0);
	return { complete: stored.has(markerUrl(layout)), storedBytes };
}

export async function hasRoomFor(bytes: number): Promise<boolean> {
	if (!navigator.storage?.estimate) return true;
	const { quota, usage } = await navigator.storage.estimate();
	return quota === undefined || usage === undefined || quota - usage > bytes;
}

/* Reads a chunk to the end, reporting bytes as they arrive so progress moves within a chunk. */
async function readBody(response: Response, onBytes: (count: number) => void): Promise<Blob> {
	if (!response.body) return response.blob();
	const reader = response.body.getReader();
	const parts: Uint8Array<ArrayBuffer>[] = [];
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return new Blob(parts);
		parts.push(value);
		onBytes(value.byteLength);
	}
}

/* Fetches the chunks not yet stored. Stored chunks are kept on failure or
   abort, so calling again resumes. `onProgress` gets the running byte total. */
export async function downloadMissing(layout: DatabaseLayout, onProgress: (storedBytes: number) => void, signal: AbortSignal): Promise<void> {
	// Without this the browser may evict the copy when the device runs short of space.
	void navigator.storage?.persist?.().catch(() => {});
	const cache = await caches.open(cacheName(layout));
	const stored = new Set((await cache.keys()).map((request) => request.url));
	const missing = layout.chunkUrls.map((url, index) => ({ url, index })).filter(({ url }) => !stored.has(url));
	let bytes = (await inspect(layout)).storedBytes;

	// One failure stops the other downloads too, instead of letting them run on into an error state.
	const stop = new AbortController();
	signal.addEventListener("abort", () => stop.abort(signal.reason), { once: true });

	const worker = async () => {
		for (let next = missing.shift(); next; next = missing.shift()) {
			const response = await fetch(next.url, { cache: "no-store", signal: stop.signal });
			if (response.status !== 200) throw new Error(`chunk ${next.index}: HTTP ${response.status}`);
			const body = await readBody(response, (count) => onProgress((bytes += count)));
			// A short body stored as a chunk would hand SQLite a corrupt page later.
			const expected = bytesOfChunk(layout, next.index);
			if (body.size !== expected) throw new Error(`chunk ${next.index}: ${body.size} bytes, expected ${expected}`);
			await cache.put(next.url, new Response(body, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(expected) } }));
		}
	};
	try {
		await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker));
	} catch (err) {
		stop.abort(err);
		throw err;
	}
	await cache.put(markerUrl(layout), new Response(layout.version));
}

export async function remove(layout: DatabaseLayout): Promise<void> {
	await caches.delete(cacheName(layout));
}

/* Copies of dictionaries that are no longer served are dead weight: their chunks can never complete. */
export async function removeAllExcept(keep: DatabaseLayout[]): Promise<void> {
	const wanted = new Set(keep.map(cacheName));
	const names = (await caches.keys()).filter((name) => name.startsWith(DB_CACHE_PREFIX) && !wanted.has(name));
	await Promise.all(names.map((name) => caches.delete(name)));
}

/* The service worker caches the page's own files as they pass through it, but
   it is not in control during a first visit, so those were fetched past it.
   Asking for them again once it is in control is what lets the app start
   offline. `unseenUrls` are files the page needs but never fetches itself. */
export async function cacheAppShell(unseenUrls: string[]): Promise<void> {
	if (!navigator.serviceWorker.controller) {
		await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
	}
	const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
	const own = [...new Set([...loaded, ...unseenUrls])].filter((url) => {
		const { origin, pathname } = new URL(url, location.href);
		// Chunk requests sit in a version directory under db/; the config beside them is wanted.
		return origin === location.origin && !/\/db\/[^/]+\//.test(pathname);
	});
	await Promise.allSettled(own.map((url) => fetch(url)));
}
