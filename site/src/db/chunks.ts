/* The fields of db/config.json, written by scripts/prepare_site_db.py. */
interface ChunkedDatabaseConfig {
	urlPrefix: string;
	databaseLengthBytes: number;
	serverChunkSize: number;
	suffixLength: number;
}

/* Where one build of the database lives: a version directory of equal-sized
   chunk files, the last one shorter. */
export interface DatabaseLayout {
	/* The version directory, a hash of the database, so it changes with every new dictionary. */
	version: string;
	chunkUrls: string[];
	chunkBytes: number;
	totalBytes: number;
}

export function layoutOf(config: ChunkedDatabaseConfig, configUrl: URL): DatabaseLayout {
	const count = Math.ceil(config.databaseLengthBytes / config.serverChunkSize);
	return {
		version: config.urlPrefix.split("/")[0],
		chunkUrls: Array.from({ length: count }, (_, i) => {
			const suffix = String(i).padStart(config.suffixLength, "0");
			return new URL(config.urlPrefix + suffix, configUrl).href;
		}),
		chunkBytes: config.serverChunkSize,
		totalBytes: config.databaseLengthBytes,
	};
}

export function bytesOfChunk(layout: DatabaseLayout, index: number): number {
	const isLast = index === layout.chunkUrls.length - 1;
	return isLast ? layout.totalBytes - index * layout.chunkBytes : layout.chunkBytes;
}

/* `newest` skips the service worker's pinned copy (see databaseConfig in
   public/sw.js) and asks the server which dictionary is current. */
export async function fetchLayout(configPath: string, newest = false): Promise<DatabaseLayout> {
	const configUrl = new URL(configPath, location.href);
	const response = newest ? await fetch(`${configUrl.href}?newest`, { cache: "no-store" }) : await fetch(configUrl);
	if (!response.ok) throw new Error(`database config: HTTP ${response.status}`);
	return layoutOf((await response.json()) as ChunkedDatabaseConfig, configUrl);
}
