import { createDbWorker, type WorkerHttpvfs } from "sql.js-httpvfs";
import workerUrl from "sql.js-httpvfs/dist/sqlite.worker.js?url";
import wasmUrl from "sql.js-httpvfs/dist/sql-wasm.wasm?url";

export type DbWorker = WorkerHttpvfs;

export const DATABASE_CONFIG_PATH = `${import.meta.env.BASE_URL}db/config.json`;

export function openDatabase(): Promise<DbWorker> {
	return createDbWorker([{ from: "jsonconfig", configUrl: DATABASE_CONFIG_PATH }], workerUrl, wasmUrl);
}
