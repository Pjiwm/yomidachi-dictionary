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
	// Three columns from sm up, so the credits stay centred whatever the button's width.
	return el("footer", { class: "border-t border-border-subtle px-4 py-6 text-muted text-xs leading-relaxed grid sm:grid-cols-[1fr_minmax(0,42rem)_1fr] items-center gap-4" }, [
		el("div", { class: "hidden sm:block" }),
		el("div", { class: "space-y-2" }, [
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
		installButton("always", "hidden sm:inline-flex justify-self-end"),
	]);
}

/* The search and entry pages fill the viewport, so their credits get one line
   and only on screens with room to spare; the full text lives on the home page. */
export function renderCompactFooter(): HTMLElement {
	return el("footer", { class: "hidden md:block border-t border-border-subtle px-4 text-muted text-xs" }, [
		el("p", { class: "truncate py-2" }, [
			"Dictionary data: ",
			...SOURCES.flatMap(([name, href]) => [link(name, href), " · "]),
			"Source on ",
			link("GitHub", REPOSITORY),
			" · ",
			el("a", { href: "#/", class: "underline hover:text-accent" }, ["Licenses"]),
		]),
	]);
}
