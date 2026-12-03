import type { Actions } from "../state/actions.ts";
import { formatRoute, navigate } from "../state/router.ts";
import type { AppState, WordDetail } from "../state/state.ts";
import { tokenForCode } from "../search/filters.ts";
import { formatPos, posCodes, posLabel } from "../search/pos.ts";
import type { DictEntry, ExampleSentence, KanjiEntry } from "../types.ts";
import { bone, button, copyButton, copyEntryButton, el, filterChip, ja, link, skeleton } from "./dom.ts";
import { icon } from "./icons.ts";
import { renderKanjiDetail } from "./KanjiDetail.ts";
import { renderPitchDiagram } from "./PitchDiagram.ts";

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
	const seen = new Set<string>();
	return items.filter((item) => {
		const k = key(item);
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	});
}

export function backBar(query: string): HTMLElement {
	return el("div", { class: "md:hidden sticky top-0 z-10 flex items-center border-b border-border-subtle bg-surface" }, [
		link(formatRoute(query ? { kind: "search", query } : { kind: "home" }), { class: "icon-button", "aria-label": "Back to results" }, [icon("back", 24)]),
		el("span", { class: "font-medium" }, ["Results"]),
	]);
}

function section(title: string, children: (Node | string | null)[]): HTMLElement {
	return el("section", { class: "border-t border-border-subtle pt-4 mt-4" }, [
		el("h2", { class: "section-label mb-3" }, [title]),
		...children,
	]);
}

function senseRow(sense: DictEntry, index: number, actions: Actions | null): HTMLElement {
	const references = sense.references.length
		? el("div", { class: "text-muted text-xs mt-1 flex flex-wrap items-center gap-x-1" }, [
				"See also",
				...sense.references.map((ref, i) =>
					el("span", {}, [
						button({ class: "text-accent hover:underline" }, [ref], () => {
							void actions?.followReference(ref).then((route) => route && navigate(route));
						}),
						i < sense.references.length - 1 ? "," : "",
					]),
				),
			])
		: null;
	const posLabels = formatPos(sense.pos).join("、");
	return el("div", { class: "flex gap-2 items-start py-2" }, [
		el("span", { class: "text-accent text-sm font-semibold shrink-0 w-6 text-right mt-0.5" }, [`${index + 1}.`]),
		el("div", { class: "flex-1 min-w-0" }, [
			el("div", { class: "flex items-center gap-1" }, [
				el("span", { class: "text-primary text-sm" }, [sense.translation]),
				copyButton(sense.translation, 14),
			]),
			posLabels ? el("div", { class: "text-muted text-xs mt-0.5" }, [posLabels]) : null,
			references,
		]),
	]);
}

function exampleRow(example: ExampleSentence): HTMLElement {
	return el("li", { class: "py-2" }, [
		el("div", { class: "flex items-center gap-1" }, [ja("span", { class: "text-primary" }, [example.jp]), copyButton(example.jp, 14)]),
		el("div", { class: "text-secondary text-sm mt-0.5" }, [example.en]),
	]);
}

/* Closed until asked for: the sentences are a separate read, made when the section first opens. */
function examplesSection(detail: WordDetail, actions: Actions | null): HTMLElement {
	const loading = detail.examplesOpen && detail.examples === null;
	const sentences = detail.examplesOpen ? detail.examples : null;
	// Three rows shaped like the sentences, so the section does not jump when they arrive.
	const placeholder = (jp: string, en: string) => el("div", { class: "py-3" }, [bone(jp, "1rem", "mb-2.5"), bone(en, "0.75rem")]);
	return el("section", { class: "border-t border-border-subtle mt-4" }, [
		el("h2", {}, [
			button(
				{ class: "section-label w-full flex items-center justify-between gap-2 py-4 cursor-pointer hover:text-secondary", "aria-expanded": String(detail.examplesOpen) },
				["Example sentences", el("span", { class: detail.examplesOpen ? "rotate-180" : "" }, [icon("chevronDown", 14)])],
				() => void actions?.toggleExamples(),
			),
		]),
		loading ? skeleton([placeholder("45%", "38%"), placeholder("60%", "52%"), placeholder("50%", "34%")], "-mt-2") : null,
		sentences ? el("ul", { class: "-mt-2" }, sentences.map(exampleRow)) : null,
	]);
}

function kanjiRow(k: KanjiEntry, query: string): HTMLElement {
	const line = [k.strokeCount && `${k.strokeCount} strokes`, k.jlptLevel && `JLPT N${k.jlptLevel}`, k.grade && `Grade ${k.grade}`]
		.filter(Boolean)
		.join(" · ");
	return el("div", { class: "mb-5 flex gap-4 items-start" }, [
		link(formatRoute({ kind: "kanji", character: k.character, query }), { class: "text-5xl text-primary font-semibold shrink-0 w-16 text-center hover:text-accent transition-colors", lang: "ja", "aria-label": `${k.character}, ${k.meanings}` }, [k.character]),
		el("div", { class: "flex-1 min-w-0" }, [
			el("div", { class: "text-primary text-sm font-medium" }, [k.meanings]),
			line ? el("div", { class: "text-muted text-xs mt-1.5" }, [line]) : null,
			k.readingsKun ? el("div", { class: "text-sm mt-1.5" }, [el("span", { class: "text-muted" }, ["Kun: "]), ja("span", { class: "text-secondary" }, [k.readingsKun.split(" ").join("、 ")])]) : null,
			k.readingsOn ? el("div", { class: "text-sm mt-0.5" }, [el("span", { class: "text-muted" }, ["On: "]), ja("span", { class: "text-secondary" }, [k.readingsOn.split(" ").join("、 ")])]) : null,
		]),
	]);
}

function wordDetail(detail: WordDetail, query: string, actions: Actions | null): HTMLElement {
	const primary = detail.senses[0];
	const senses = uniqueBy(detail.senses, (s) => s.translation);
	const otherForms = uniqueBy(
		detail.senses.filter((s) => s.term !== primary.term || s.reading !== primary.reading),
		(s) => `${s.term}|${s.reading}`,
	);
	const entryText = () => `${primary.term}【${primary.reading}】/ ${senses.map((s) => s.translation).join("; ")}`;

	return el("article", { class: "p-6" }, [
		el("div", { class: "flex justify-between items-start gap-4" }, [
			el("div", { class: "min-w-0 flex-1" }, [
				el("div", { class: "flex items-center gap-2" }, [
					ja("h1", { class: "text-4xl text-primary font-semibold outline-none", tabindex: "-1", "data-detail-heading": "" }, [primary.term]),
					copyButton(primary.term),
				]),
				el("div", { class: "flex items-center gap-2 mt-1 text-lg" }, [
					primary.pitchAccent
						? renderPitchDiagram(primary.reading, primary.pitchAccent)
						: ja("span", { class: "text-muted" }, [primary.reading]),
					copyButton(primary.reading),
				]),
			]),
			copyEntryButton(entryText),
		]),
		el("div", { class: "flex gap-2 mt-3 flex-wrap" }, [
			primary.frequency > 0 ? filterChip("common", "is:common", "common") : null,
			primary.jlptLevel ? filterChip(`JLPT N${primary.jlptLevel}`, `jlpt:n${primary.jlptLevel}`) : null,
			...posCodes(primary.pos).map((code) => {
				const label = posLabel(code);
				const token = tokenForCode(code);
				if (!label) return null;
				return token ? filterChip(label, token, "filled") : el("span", { class: "chip-filled" }, [label]);
			}),
		]),
		section("Meanings", senses.map((s, i) => senseRow(s, i, actions))),
		primary.hasExamples ? examplesSection(detail, actions) : null,
		otherForms.length
			? section("Other forms", otherForms.map((f) => ja("div", { class: "text-primary text-sm mb-1" }, [f.term, " ", el("span", { class: "text-muted" }, [`【${f.reading}】`])])))
			: null,
		detail.kanji.length ? section("Kanji", detail.kanji.map((k) => kanjiRow(k, query))) : null,
	]);
}

export function renderDetail(state: AppState, actions: Actions | null): HTMLElement {
	const centered = (text: string) => el("div", { class: "flex-1 flex items-center justify-center text-muted text-sm p-6" }, [text]);
	let body: HTMLElement;
	if (state.detailLoading) {
		// Mirrors the entry: headword and copy, reading, chips, "Meanings" label, numbered rows with a tag line.
		const meaning = (w: string) =>
			el("div", { class: "flex gap-2 items-start py-2" }, [
				bone("1.5rem", "0.875rem", "mt-0.5 shrink-0"),
				el("div", { class: "flex-1" }, [bone(w, "0.875rem", "mb-2"), bone("28%", "0.625rem")]),
			]);
		body = skeleton(
			[
				el("div", { class: "flex items-center gap-3" }, [bone("7rem", "2.5rem"), bone("1rem", "1rem", "rounded-sm")]),
				el("div", { class: "flex items-center gap-3 mt-2" }, [bone("5rem", "1.25rem"), bone("1rem", "1rem", "rounded-sm")]),
				el("div", { class: "flex gap-2 mt-4 flex-wrap" }, [bone("4.5rem", "1.5rem"), bone("4rem", "1.5rem"), bone("3.5rem", "1.5rem")]),
				el("div", { class: "border-t border-border-subtle mt-6 pt-4" }, [bone("4.5rem", "0.75rem", "mb-3"), meaning("72%"), meaning("48%"), meaning("64%")]),
				el("div", { class: "border-t border-border-subtle mt-4 pt-4" }, [bone("5rem", "0.75rem", "mb-3"), bone("40%", "0.875rem")]),
			],
			"p-6",
		);
	}
	else if (!state.detail) body = centered("Select a word to see its entry.");
	else if (state.detail.kind === "missing") body = centered("Not found.");
	else if (state.detail.kind === "kanji") body = renderKanjiDetail(state.detail.entry);
	else body = wordDetail(state.detail, state.query, actions);

	return el("div", { class: "flex-1 min-h-0 overflow-y-auto flex flex-col", role: "region", "aria-label": "Entry", "data-scroll": "detail" }, [
		state.route.kind !== "search" ? backBar(state.query) : null,
		body,
	]);
}
