import type { DatabaseLayout } from "./chunks.ts";

/* GitHub Pages keeps each database chunk at its edge for ten minutes
   (cache-control: max-age=600). A read that lands on a chunk the edge has let
   go waits 350 to 1000 ms while the edge fetches all 10 MB from the origin,
   against about 30 ms otherwise, and on a quiet site that is most first reads.
   Asking for the first bytes of every chunk makes the edge fetch them all at
   once, in the background, before the visitor has finished typing. */

const EDGE_LIFETIME_MS = 10 * 60_000;
/* Re-warm a little early, so a search never races the expiry. */
const STALE_AFTER_MS = EDGE_LIFETIME_MS - 60_000;

async function warm(layout: DatabaseLayout): Promise<void> {
	// Two bytes, not one: some static servers read an end of 0 as "to the end" and send the whole chunk.
	// no-store: the browser's own cache would answer a repeat and the edge would never hear of it.
	const requests = layout.chunkUrls.map((url) => fetch(url, { headers: { Range: "bytes=0-1" }, cache: "no-store" }));
	await Promise.allSettled(requests);
}

/* Warms now, and again whenever the visitor acts after the edge has had time
   to let go. Tied to activity rather than a timer so an idle tab costs
   nothing. `readsUseNetwork` is asked each time: with the dictionary stored on
   the device, warming would pull it to the edge for nobody. */
export function keepEdgeWarm(layout: DatabaseLayout, readsUseNetwork: () => boolean): void {
	let warmedAt = Number.NEGATIVE_INFINITY;
	const warmIfStale = () => {
		if (!readsUseNetwork() || performance.now() - warmedAt < STALE_AFTER_MS) return;
		warmedAt = performance.now();
		// A failed warm-up only means the old speed; the searches themselves report real errors.
		void warm(layout).catch(() => {});
	};
	warmIfStale();
	for (const activity of ["pointerdown", "keydown"] as const) {
		window.addEventListener(activity, warmIfStale, { passive: true });
	}
}
