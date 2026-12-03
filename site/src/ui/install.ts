import { button } from "./dom.ts";
import { icon } from "./icons.ts";

/* Chromium fires beforeinstallprompt once the site qualifies as an app. The
   event is kept so a button can replay the prompt later; Safari and Firefox
   never fire it, so there the button simply stays hidden. */
interface BeforeInstallPromptEvent extends Event {
	prompt(): Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pending: BeforeInstallPromptEvent | null = null;
let onChange: () => void = () => {};

export function canInstall(): boolean {
	return pending !== null && !matchMedia("(display-mode: standalone)").matches;
}

export async function promptInstall(): Promise<void> {
	if (!pending) return;
	const event = pending;
	await event.prompt();
	const { outcome } = await event.userChoice;
	if (outcome === "accepted") pending = null;
	onChange();
}

export function watchInstallability(listener: () => void): void {
	onChange = listener;
	window.addEventListener("beforeinstallprompt", (e) => {
		e.preventDefault();
		pending = e as BeforeInstallPromptEvent;
		onChange();
	});
	window.addEventListener("appinstalled", () => {
		pending = null;
		onChange();
	});
}

/* Null where the browser offers no prompt, so callers place it without checking. */
export function installButton(classes: string): HTMLButtonElement | null {
	if (!canInstall()) return null;
	return button({ class: classes, "aria-label": "Install Yomidachi as an app", title: "Install app" }, [icon("download", 18)], () => {
		void promptInstall();
	});
}
