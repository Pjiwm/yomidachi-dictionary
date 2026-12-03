import type { Actions } from "../state/actions.ts";
import type { AppState } from "../state/state.ts";
import { el } from "./dom.ts";
import { installButton } from "./install.ts";

const REPOSITORY = "https://github.com/Pjiwm/yomidachi-dictionary";

const SOURCES: [string, string, string][] = [
	["JMdict, KANJIDIC2 and RADKFILE", "https://www.edrdg.org/", "EDRDG, CC BY-SA 3.0"],
	["JLPT lists", "https://www.tanos.co.uk/jlpt/", "Jonathan Waller, CC BY"],
	["Pitch accent", "https://clrd.ninjal.ac.jp/unidic/", "UniDic, NINJAL, BSD 3-Clause"],
	["Word frequency", "https://jiten.moe/frequency-dictionaries", "Jiten, CC BY-SA 4.0"],
];

function link(text: string, href: string): HTMLElement {
	return el("a", { href, class: "underline hover:text-accent", rel: "noopener", target: "_blank" }, [text]);
}

export function renderFooter(_state: AppState, _actions: Actions | null): HTMLElement {
	const install = installButton("icon-button hidden sm:inline-flex shrink-0");
	return el("footer", { class: "border-t border-border-subtle px-4 py-6 text-muted text-xs leading-relaxed flex items-start gap-4" }, [
		// Balances the button on the right so the credits stay centred.
		install ? el("div", { class: "hidden sm:block w-11 shrink-0" }) : null,
		el("div", { class: "max-w-2xl mx-auto space-y-2" }, [
			el("p", {}, [
				"Dictionary data: ",
				...SOURCES.flatMap(([name, href, credit], i) => [
					link(name, href),
					` (${credit})`,
					i < SOURCES.length - 1 ? " · " : ".",
				]),
			]),
			el("p", {}, [
				"The database is a derivative work under CC BY-SA. Site source on ",
				link("GitHub", REPOSITORY),
				", MIT licensed. The Yomidachi name is not covered by that license.",
			]),
		]),
		install,
	]);
}

/* The search and entry pages fill the viewport, so their credits get one line
   and only on screens with room to spare; the full text lives on the home page. */
export function renderCompactFooter(): HTMLElement {
	return el("footer", { class: "hidden md:flex items-center gap-4 border-t border-border-subtle px-4 text-muted text-xs" }, [
		el("p", { class: "flex-1 min-w-0 truncate py-2" }, [
			"Dictionary data: ",
			...SOURCES.flatMap(([name, href]) => [link(name, href), " · "]),
			"Source on ",
			link("GitHub", REPOSITORY),
			" · ",
			el("a", { href: "#/", class: "underline hover:text-accent" }, ["Licenses"]),
		]),
		installButton("inline-flex items-center justify-center w-8 h-8 shrink-0 hover:text-accent transition-colors"),
	]);
}
