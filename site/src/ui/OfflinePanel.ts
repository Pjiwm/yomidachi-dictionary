import type { OfflineDictionary, OfflineStatus } from "../offline/dictionary.ts";
import { button, el } from "./dom.ts";
import { icon } from "./icons.ts";
import { isInstalledApp } from "./install.ts";

const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

function action(label: string, onClick: () => void): HTMLButtonElement {
	return button({ class: "btn px-3 h-9 text-sm shrink-0" }, [label], onClick);
}

function progressBar(storedBytes: number, totalBytes: number): HTMLElement {
	const percent = Math.floor((storedBytes / totalBytes) * 100);
	return el(
		"div",
		{ class: "h-1.5 rounded-full bg-primary/10 overflow-hidden", role: "progressbar", "aria-label": "Dictionary download", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(percent) },
		[el("div", { class: "h-full bg-accent transition-[width] duration-300", style: `width: ${percent}%` })],
	);
}

function body(status: Exclude<OfflineStatus, { kind: "unsupported" }>, offline: OfflineDictionary): { text: (Node | string)[]; controls: HTMLElement[]; bar?: HTMLElement } {
	switch (status.kind) {
		case "absent":
			return status.storedBytes === 0
				? {
						text: [`Store the whole dictionary on this device (${megabytes(status.totalBytes)}) and searches become instant and work without a connection. Best done on Wi-Fi.`],
						controls: [action("Download", () => void offline.download())],
					}
				: {
						text: [`${megabytes(status.storedBytes)} of ${megabytes(status.totalBytes)} stored. The download picks up where it stopped.`],
						controls: [action("Resume", () => void offline.download()), action("Remove", () => void offline.remove())],
					};
		case "downloading":
			return {
				text: [`Downloading: ${megabytes(status.storedBytes)} of ${megabytes(status.totalBytes)}. You can keep searching.`],
				controls: [action("Cancel", () => offline.cancel())],
				bar: progressBar(status.storedBytes, status.totalBytes),
			};
		case "ready":
			return status.newerBytes === null
				? {
						text: [el("span", { class: "inline-flex items-center gap-1.5 text-common" }, [icon("check", 14), "Stored on this device."]), " Searches work without a connection."],
						controls: [action("Remove", () => void offline.remove())],
					}
				: {
						text: [`A newer dictionary is available (${megabytes(status.newerBytes)}). The stored one keeps working until you update.`],
						controls: [action("Update", () => void offline.download()), action("Remove", () => void offline.remove())],
					};
		case "failed":
			return status.reason === "space"
				? {
						text: [`Not enough free space on this device for the dictionary (${megabytes(status.totalBytes)}).`],
						controls: [action("Try again", () => void offline.download())],
					}
				: {
						text: ["The download stopped. What was fetched is kept."],
						controls: [action("Resume", () => void offline.download())],
					};
	}
}

/* A browser tab shares its storage with the installed app, so a tab still needs
   the controls for a copy that exists: without them it stays pinned to an old
   dictionary with no way to update or remove it. */
function offeredHere(status: OfflineStatus): boolean {
	const nothingStored = status.kind === "absent" && status.storedBytes === 0;
	return isInstalledApp() || !nothingStored;
}

/* The offline dictionary's one control, on the home page of the installed app. Nothing at all where it cannot work. */
export function renderOfflinePanel(status: OfflineStatus, offline: OfflineDictionary): HTMLElement | null {
	if (status.kind === "unsupported" || !offeredHere(status)) return null;
	const { text, controls, bar } = body(status, offline);
	return el("section", { class: "mt-6 pt-4 border-t border-border-subtle", "aria-label": "Offline dictionary" }, [
		el("h2", { class: "section-label mb-2" }, ["Offline dictionary"]),
		el("div", { class: "flex flex-wrap items-center gap-x-4 gap-y-2" }, [
			el("p", { class: "flex-1 basis-64 text-secondary text-sm leading-relaxed", role: "status" }, text),
			el("div", { class: "flex gap-2" }, controls),
		]),
		bar ? el("div", { class: "mt-3" }, [bar]) : null,
	]);
}
