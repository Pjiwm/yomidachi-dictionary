import { button, el } from "./dom.ts";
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

/* Where the words "Install app" show next to the icon. */
type InstallLabel = "always" | "from-sm" | "never";

const LABEL_CLASSES: Record<InstallLabel, string | null> = { always: "", "from-sm": "hidden sm:inline", never: null };

/* Null where the browser offers no prompt, so callers place it without checking. */
export function installButton(label: InstallLabel, placement: string): HTMLButtonElement | null {
	if (!canInstall()) return null;
	const glyph = icon("download", 18);
	glyph.setAttribute("stroke-width", "2");
	const labelClasses = LABEL_CLASSES[label];
	return button(
		{
			class: `items-center justify-center gap-2 min-w-11 h-11 sm:min-w-9 sm:h-9 px-3 rounded-md border border-border-default text-secondary text-sm font-medium hover:border-accent hover:text-accent transition-colors shrink-0 ${placement}`,
			"aria-label": "Install Yomidachi as an app",
			title: "Install app",
		},
		[glyph, labelClasses === null ? null : el("span", { class: labelClasses }, ["Install app"])].filter((n): n is SVGSVGElement | HTMLSpanElement => n !== null),
		() => void promptInstall(),
	);
}
