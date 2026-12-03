export type Theme = "light" | "dark";

export function currentTheme(): Theme {
	return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/* The page cross-fades as one picture where the browser supports view
   transitions and snaps elsewhere. Either way the elements' own color
   transitions are held off: fading at their separate speeds reads as flicker.
   `afterApply` runs once the new theme is set, which is later than this call
   returns when a transition is used. */
function switchTheme(next: Theme, afterApply: () => void = () => {}): void {
	const root = document.documentElement;
	const apply = () => {
		root.classList.add("theme-switching");
		root.dataset.theme = next;
		afterApply();
		requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
	};
	const animated = "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (animated) document.startViewTransition(apply);
	else apply();
}

export function toggleTheme(afterApply?: () => void): void {
	const next: Theme = currentTheme() === "dark" ? "light" : "dark";
	switchTheme(next, afterApply);
	try {
		localStorage.setItem("theme", next);
	} catch {
		// Private mode or blocked storage: the choice just doesn't persist.
	}
}

/* Follow the OS while the visitor hasn't picked a theme themselves. */
export function followSystemTheme(): void {
	matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
		let stored: string | null = null;
		try {
			stored = localStorage.getItem("theme");
		} catch {
			// Storage blocked: behave as if nothing was stored.
		}
		if (!stored) switchTheme(e.matches ? "dark" : "light");
	});
}
