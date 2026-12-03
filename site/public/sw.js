/* Two kinds of cache. The shell cache holds the page and its assets and is
   filled here as they are fetched. A database cache holds whole database
   chunks and is filled only by the page, when the visitor asks for the
   offline dictionary (src/offline); this worker just reads from it. A chunk
   is never cached piecemeal from the Range requests that read it: stored
   under the chunk's URL, a partial response would answer every later range
   with the wrong bytes. */
const CACHE = "yomidachi-shell-v1";
/* Followed by the database's version directory, so each build has its own cache.
   This name and the marker are spelled the same in src/offline/storage.ts. */
const DB_CACHE_PREFIX = "yomidachi-db-";
/* The page stores this beside the chunks once every one of them is in. */
const COMPLETE_MARKER = "complete";
const BASE = new URL(self.registration.scope).pathname;
const DB_BASE = `${BASE}db/`;
const DB_CONFIG = `${DB_BASE}config.json`;

/* db/<version>/db.sqlite3.007 lives in the cache named after <version>. */
function dbCacheName(pathname) {
	const version = pathname.slice(DB_BASE.length).split("/")[0];
	return DB_CACHE_PREFIX + version;
}

/* sql.js-httpvfs opens the database with a HEAD on the first chunk, to learn
   that the server takes Range requests; offline this is the server. */
function headOf(size) {
	return new Response(null, {
		status: 200,
		headers: { "Accept-Ranges": "bytes", "Content-Length": String(size), "Content-Type": "application/octet-stream" },
	});
}

/* The slice of a stored chunk that a Range header asks for, as the server would send it. */
async function rangeOf(stored, rangeHeader) {
	const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader ?? "");
	if (!match) return stored;
	const whole = await stored.blob();
	const start = Number(match[1]);
	const end = match[2] === "" ? whole.size - 1 : Math.min(Number(match[2]), whole.size - 1);
	if (start > end) {
		return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${whole.size}` } });
	}
	return new Response(whole.slice(start, end + 1), {
		status: 206,
		headers: {
			"Accept-Ranges": "bytes",
			"Content-Length": String(end - start + 1),
			"Content-Range": `bytes ${start}-${end}/${whole.size}`,
			"Content-Type": "application/octet-stream",
		},
	});
}

/* A stored chunk answers without the network; anything else, including any
   failure in here, is fetched as if this worker were not installed. */
async function databaseChunk(request) {
	try {
		const { pathname } = new URL(request.url);
		// Matching by name does not create the cache, unlike caches.open.
		const stored = await caches.match(request.url, { cacheName: dbCacheName(pathname) });
		if (stored && request.method === "HEAD") return headOf((await stored.blob()).size);
		if (stored) return await rangeOf(stored, request.headers.get("Range"));
	} catch (err) {
		console.error("offline dictionary read failed, using the network", err);
	}
	return fetch(request);
}

/* The stored config, if the dictionary it names is fully stored too. */
async function pinnedConfig(cache) {
	const stored = await cache.match(DB_CONFIG);
	if (!stored) return null;
	const version = (await stored.clone().json()).urlPrefix.split("/")[0];
	const marker = await caches.match(`${location.origin}${DB_BASE}${version}/${COMPLETE_MARKER}`, { cacheName: DB_CACHE_PREFIX + version });
	return marker ? stored : null;
}

/* The config names the database version the app opens. With a complete
   offline copy it stays pinned to that copy, so a newer dictionary on the
   server does not send every read back to the network; the page asks with
   ?newest to learn there is one, and removing the copy unpins it. Without a
   copy: fresh when online, the last one seen when not. */
async function databaseConfig(request) {
	if (new URL(request.url).search) return fetch(request);
	const cache = await caches.open(CACHE);
	const pinned = await pinnedConfig(cache);
	if (pinned) return pinned;
	try {
		const response = await fetch(request);
		if (response.ok) await cache.put(DB_CONFIG, response.clone());
		return response;
	} catch (err) {
		const stored = await cache.match(DB_CONFIG);
		if (stored) return stored;
		throw err;
	}
}

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.add(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches.keys()
			// Database caches belong to the page: it decides when an offline copy is replaced.
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith(DB_CACHE_PREFIX)).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (url.origin !== location.origin) return;
	const isChunk = url.pathname.startsWith(DB_BASE) && url.pathname !== DB_CONFIG;
	if (isChunk && (event.request.method === "GET" || event.request.method === "HEAD")) {
		event.respondWith(databaseChunk(event.request));
		return;
	}
	if (event.request.method !== "GET") return;
	if (url.pathname === DB_CONFIG) {
		event.respondWith(databaseConfig(event.request));
		return;
	}

	if (event.request.mode === "navigate") {
		event.respondWith(
			fetch(event.request)
				.then((response) => {
					const copy = response.clone();
					caches.open(CACHE).then((cache) => cache.put(BASE, copy));
					return response;
				})
				.catch(() => caches.match(BASE)),
		);
		return;
	}

	// Hashed build assets never change under the same URL, so the cache wins.
	// Icons, the manifest and the worker files are not hashed: serve the cached
	// copy for speed but refresh it, so a new icon set reaches installed apps.
	const immutable = url.pathname.startsWith(`${BASE}assets/`);
	// ignoreVary: a file stored from a plain fetch must also answer a <script crossorigin>
	// or stylesheet request, which differ only in headers a server may list under Vary.
	event.respondWith(
		caches.match(event.request, { ignoreVary: true }).then((cached) => {
			const network = fetch(event.request).then((response) => {
				if (response.ok) {
					const copy = response.clone();
					caches.open(CACHE).then((cache) => cache.put(event.request, copy));
				}
				return response;
			});
			if (cached && immutable) return cached;
			if (cached) {
				network.catch(() => {});
				return cached;
			}
			return network;
		}),
	);
});
