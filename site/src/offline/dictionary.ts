import type { DatabaseLayout } from "../db/chunks.ts";
import type { Store } from "../state/state.ts";
import * as storage from "./storage.ts";

export type OfflineStatus =
	/* No service worker to serve a stored copy: dev server, or a browser without one. */
	| { kind: "unsupported" }
	| { kind: "absent"; storedBytes: number; totalBytes: number }
	| { kind: "downloading"; storedBytes: number; totalBytes: number }
	/* `newerBytes` is the size of a newer dictionary on the server, when there is one. */
	| { kind: "ready"; newerBytes: number | null }
	| { kind: "failed"; reason: "space" | "network"; totalBytes: number };

/* Owns the visitor's offline copy of the dictionary: reports what is stored,
   downloads, resumes, updates and removes it. Searching does not go through
   here; the service worker answers the database's reads from whatever this
   has stored. */
export class OfflineDictionary {
	/* The dictionary the open database reads from. */
	private current: DatabaseLayout | null = null;
	/* A newer one on the server, while the stored copy still serves `current`. */
	private newer: DatabaseLayout | null = null;
	private running: AbortController | null = null;

	constructor(
		private readonly store: Store,
		/* The database engine and config, which the library fetches, not the page. */
		private readonly databaseFiles: string[],
	) {}

	/* `newest` resolves to what the server serves now, or rejects when offline. */
	async start(current: DatabaseLayout, newest: Promise<DatabaseLayout>): Promise<void> {
		if (!storage.isSupported()) return;
		this.current = current;
		await this.report();
		const latest = await newest.catch(() => null);
		if (!latest) return;
		const stored = await storage.inspect(current);
		if (latest.version !== current.version && stored.complete) {
			this.newer = latest;
			await this.report();
		}
		await storage.removeAllExcept([current, latest]);
	}

	readsUseNetwork(): boolean {
		return this.store.current.offline.kind !== "ready";
	}

	/* Fetches what is missing of the newer dictionary if there is one, else of the current one. */
	async download(): Promise<void> {
		const target = this.newer ?? this.current;
		if (!target || this.running) return;
		const { storedBytes } = await storage.inspect(target);
		if (!(await storage.hasRoomFor(target.totalBytes - storedBytes))) {
			this.set({ kind: "failed", reason: "space", totalBytes: target.totalBytes });
			return;
		}
		this.running = new AbortController();
		let shownPercent = -1;
		const showProgress = (bytes: number) => {
			// Every update redraws the page, so only whole percents get through.
			const percent = Math.floor((bytes / target.totalBytes) * 100);
			if (percent === shownPercent) return;
			shownPercent = percent;
			this.set({ kind: "downloading", storedBytes: bytes, totalBytes: target.totalBytes });
		};
		showProgress(storedBytes);
		try {
			await storage.downloadMissing(target, showProgress, this.running.signal);
			await storage.cacheAppShell(this.databaseFiles);
		} catch (err) {
			const cancelled = this.running.signal.aborted;
			this.running = null;
			if (cancelled) await this.report();
			else {
				console.error(err);
				this.set({ kind: "failed", reason: "network", totalBytes: target.totalBytes });
			}
			return;
		}
		this.running = null;
		if (target === this.newer && this.current) {
			// The open database still reads the old version; removing its copy
			// unpins it in the service worker, and the reload opens the new one.
			await storage.remove(this.current);
			location.reload();
			return;
		}
		await this.report();
	}

	cancel(): void {
		this.running?.abort();
	}

	async remove(): Promise<void> {
		this.cancel();
		const servedVersionIsGone = this.newer !== null;
		for (const layout of [this.current, this.newer]) if (layout) await storage.remove(layout);
		this.newer = null;
		// The open database was reading a version the server no longer has; only the stored copy kept it alive.
		if (servedVersionIsGone) location.reload();
		else await this.report();
	}

	/* Derives the status from what is actually stored. */
	private async report(): Promise<void> {
		if (!this.current) return;
		const stored = await storage.inspect(this.current);
		if (stored.complete) this.set({ kind: "ready", newerBytes: this.newer?.totalBytes ?? null });
		else this.set({ kind: "absent", storedBytes: stored.storedBytes, totalBytes: this.current.totalBytes });
	}

	private set(offline: OfflineStatus): void {
		this.store.update({ offline });
	}
}
