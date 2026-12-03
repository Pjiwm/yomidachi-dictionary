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

/* iOS home-screen apps predate the display-mode query and report through navigator.standalone instead. */
export function isInstalledApp(): boolean {
	return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function canInstall(): boolean {
	return pending !== null && !isInstalledApp();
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

/* Where the words "Download web app" show next to the icon. */
type InstallLabel = "from-sm" | "never";

const LABEL_CLASSES: Record<InstallLabel, string | null> = { "from-sm": "hidden sm:inline", never: null };
/* Square while it shows only the icon, padded once the label appears. */
const SHAPE: Record<InstallLabel, string> = { "from-sm": "w-11 sm:w-auto sm:px-3", never: "w-11 sm:w-9" };

/* Null where the browser offers no prompt, so callers place it without checking. */
export function installButton(label: InstallLabel, placement: string): HTMLButtonElement | null {
	if (!canInstall()) return null;
	const glyph = icon("download", 18);
	glyph.setAttribute("stroke-width", "2");
	const labelClasses = LABEL_CLASSES[label];
	return button(
		{
			class: `btn h-11 sm:h-9 ${SHAPE[label]} text-sm shrink-0 ${placement}`,
			"aria-label": "Download Yomidachi as a web app",
			title: "Download web app",
		},
		[glyph, labelClasses === null ? null : el("span", { class: labelClasses }, ["Download web app"])].filter((n): n is SVGSVGElement | HTMLSpanElement => n !== null),
		() => void promptInstall(),
	);
}
