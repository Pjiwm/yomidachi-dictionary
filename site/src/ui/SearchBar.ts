import type { Actions } from "../state/actions.ts";
import { navigate } from "../state/router.ts";
import type { AppState } from "../state/state.ts";
import { button, el } from "./dom.ts";
import { icon, spinner } from "./icons.ts";

export function renderSearchBar(state: AppState, actions: Actions | null, size: "large" | "compact"): HTMLElement {
	const input = el("input", {
		type: "text",
		name: "q",
		"data-draft": "q",
		inputmode: "search",
		enterkeyhint: "search",
		value: state.query,
		placeholder: "Japanese or English",
		autocomplete: "off",
		autocapitalize: "off",
		spellcheck: "false",
		"aria-label": "Search the dictionary",
		class: `flex-1 min-w-0 bg-transparent text-primary outline-none placeholder:text-muted pl-3 ${size === "large" ? "text-lg" : "text-base"}`,
	});
	if (size === "large" && !matchMedia("(pointer: coarse)").matches) input.autofocus = true;

	// One square size for all three buttons; with the field's padding it also sets the field's height.
	const side = size === "large" ? "w-11 h-11" : "w-9 h-9";

	const radicals = button(
		{
			class: `btn-quiet ${side} flex items-center justify-center shrink-0 ${state.radicalPicker ? "text-accent" : ""}`,
			"aria-label": "Find kanji by radical",
			title: "Find kanji by radical",
			"aria-expanded": String(Boolean(state.radicalPicker)),
		},
		[el("span", { class: `font-medium leading-none ${size === "large" ? "text-lg" : "text-base"}` }, ["部"])],
		() => (state.radicalPicker ? actions?.closeRadicalPicker() : void actions?.openRadicalPicker()),
	);
	const clear = button(
		{ class: `btn-quiet ${side} flex items-center justify-center shrink-0`, "aria-label": "Clear search" },
		[icon("x", size === "large" ? 18 : 16)],
		() => {
			input.value = "";
			input.focus();
			syncClear();
		},
	);
	const submit = el("button", {
		type: "submit",
		"aria-label": "Search",
		class: `btn-primary ${side} flex items-center justify-center shrink-0 rounded ml-1`,
	}, [state.searching ? spinner(18) : icon("search", 18)]);
	const form = el("form", { role: "search", class: "search-field" }, [input, clear, radicals, submit]);
	const syncClear = () => clear.classList.toggle("hidden", input.value === "");
	input.addEventListener("input", syncClear);
	form.addEventListener("submit", (e) => {
		e.preventDefault();
		const query = input.value.trim();
		// The picker was only there to build this query; left open it covers the results.
		actions?.closeRadicalPicker();
		navigate(query ? { kind: "search", query } : { kind: "home" });
	});
	syncClear();
	return form;
}
