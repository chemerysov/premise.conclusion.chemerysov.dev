// The page of a work as Markdown: the content of ./book.ts in the syntax that
// GitHub, Obsidian, VS Code and Pandoc share. A step is an item of a numbered
// list, with where it comes from and its remarks under it. A reference is a
// footnote. A link to an argument leads to its heading, by the address
// that GitHub and VS Code give a heading, and a link to a name to the place in the text that explains it.

import { content, type Book, type Piece, type Text } from "./book";
import type { Topic } from "./content";

type Steps = Book["parts"][number]["sections"][number]["args"][number]["steps"][number];
type Notes = Steps["rows"][number]["notes"];

// The signs that Markdown would read as its own.
const safe = (words: string) => words.replace(/[\\`*_[\]<>]/g, "\\$&");
const url = (address: string) => (/[()\s]/.test(address) ? `<${address}>` : address);
// Every line of a block after the first set in, so that the block stays inside its item.
const inset = (block: string, by: string) => block.replace(/\n(?!\n|$)/g, `\n${by}`);
const quote = (block: string) => block.replace(/^/gm, "> ").replace(/^> $/gm, ">");
const stop = (label: string) => (/[?!.]$/.test(label) ? label : `${label}.`);

// `inside` writes every remark out under the step it belongs to; without it the remarks stand at the end.
export function markdown(topic: Topic, site: string, inside: boolean): string {
	const book = content(topic, site);

	// The headings in the order of the file, each with its address; a second heading of the same words gets a number.
	const taken = new Map<string, number>();
	const places = new Map<string, string>();
	const claim = (words: string, id?: string) => {
		const slug = words.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
		const count = taken.get(slug) ?? 0;
		taken.set(slug, count + 1);
		if (id) places.set(id, `#${slug}${count ? `-${count}` : ""}`);
	};
	claim(book.title);
	for (const part of book.parts) {
		claim(part.title);
		for (const section of part.sections) {
			claim(section.title);
			for (const arg of section.args) claim(arg.title, `a-${arg.id}`);
		}
	}

	// A link that ends a sentence; a question has its mark already.
	const closed = (item: Piece) => piece(item).replace(/([?!]?)(\]\([^)]*\))$/, (_, mark, rest) => `${mark}${rest}${mark ? "" : "."}`);
	const piece = (item: Piece): string => {
		if (typeof item === "string") return safe(item);
		if ("cites" in item) return item.cites.map((n) => `[^${n}]`).join("");
		if ("url" in item) return `[${safe(item.words)}](${url(item.url)})`;
		if ("place" in item) return `<a id="term-${item.place}"></a>${safe(item.words)}`;
		if ("term" in item) return `[${safe(item.words)}](#term-${item.term})`;
		const place = `a-${item.to}`;
		// The works have no headings: the name of a work is enough to find it.
		return places.has(place) ? `[${safe(item.words)}](${places.get(place)})` : safe(item.words);
	};
	// The number of a footnote follows its word without a space.
	const say = (text: Text) => text.map(piece).join("").replace(/[ \u00a0]+(?=\[\^)/g, "").trim();
	const flow = (list: Text[]) => list.map(say).join("\n\n");
	const cites = (numbers: number[]) => piece({ cites: numbers });

	// The remarks that stand at the end, numbered through the file, under the argument they belong to.
	const apart: { arg: { id: string; title: string }; notes: { n: number; words: string }[] }[] = [];
	let count = 0;
	const remark = (note: Notes[number]) => `**${safe(stop(note.label))}** ${say(note.text)}`;
	const remarks = (notes: Notes): string[] => {
		if (!notes.length) return [];
		if (inside) return notes.map((note) => quote(remark(note)));
		return [
			notes
				.map((note) => {
					apart.at(-1)!.notes.push({ n: ++count, words: remark(note) });
					return `${safe(note.label)} ([note ${count}](#note-${count}))`;
				})
				.join(" · "),
		];
	};
	const steps = (list: Steps): string =>
		list.rows
			.map((row, i) => {
				const from = [row.from && `*${safe(row.from)}*${cites(row.cites)}`, ...row.to.map((to) => `argued for in ${piece(to)}`)].filter(Boolean).join(", ");
				const lead = row.so && `**So, from ${row.so}:** `;
				const mark = `${i + 1}. `;
				const blocks = [`${lead}${say(row.text)}${row.from ? "" : cites(row.cites)}`, from, ...remarks(row.notes)].filter(Boolean);
				return mark + inset(blocks.join("\n\n"), " ".repeat(mark.length));
			})
			.join("\n\n");

	const list = (lines: string[]) => lines.map((line) => `- ${safe(line)}`).join("\n");
	const out: string[] = [];
	const add = (...blocks: string[]) => out.push(...blocks.filter(Boolean));
	add(
		`# ${safe(book.title)}`,
		safe(book.when),
		flow(book.intro),
		`*${say(book.notice)}*`,
		`Arguments condensed by AI from the works cited. Site created by [Andrii Chemerysov](https://chemerysov.dev). ${book.version}, <${book.address}>`,
	);
	for (const part of book.parts) {
		add(`## ${safe(part.title)}`, flow(part.intro));
		for (const section of part.sections) {
			add(`### ${safe(section.title)}`);
			for (const arg of section.args) {
				apart.push({ arg, notes: [] });
				add(flow(arg.bridge), `#### ${safe(arg.title)}`, `*${say(arg.aim)}*`, flow(arg.lead), ...arg.steps.map(steps), ...remarks(arg.notes));
				add(say(arg.uses));
				for (const group of arg.groups) {
					if (group.apart.length) add(`**${group.sign}:** ${say(group.lead)} ${group.apart.map((side) => `${safe(side.whose)}: ${closed(side.to)}`).join(" ")}`.replace(/ {2,}/g, " "));
					for (const side of group.cards) card(side);
				}
				for (const question of arg.questions) {
					add(flow(question.lead), `**${safe(question.ask)}**`);
					for (const answer of question.answers) card(answer);
				}
			}
			add(flow(section.close));
		}
	}
	function card(side: { sign?: string; lead: Text[]; name: string; steps: Steps[]; to: Piece[]; notes: Notes }) {
		const lead = `${side.sign ? `**${side.sign}:** ` : ""}${flow(side.lead)}`;
		if (side.steps.length) add(lead, `*${safe(side.name)}*`, ...side.steps.map(steps), ...remarks(side.notes));
		else add(`${lead} ${closed(side.to[0])}`, ...remarks(side.notes));
	}

	const noted = apart.filter((entry) => entry.notes.length);
	if (noted.length) {
		add("## Notes");
		for (const { arg, notes } of noted) add(piece({ to: arg.id, words: arg.title }), notes.map((note) => `${note.n}. <a id="note-${note.n}"></a>${note.words}`).join("\n"));
	}

	add("## Sources", "### Gaps in the sources", list(book.gaps), "### Works used");
	for (const group of book.works)
		add(
			`#### ${safe(group.title)}`,
			group.items.map((item) => `- ${item.author && `${safe(item.author)}, `}${item.url ? `[${safe(item.title)}](${url(item.url)})` : safe(item.title)}${safe(item.rest)} ${say(item.label)}`.trim()).join("\n"),
		);
	add("### References in detail", book.references.map((item) => `[^${item.n}]: ${safe(`${item.name}${item.text}`)} ${say(item.label)}`.trim()).join("\n\n"));
	return `${out.join("\n\n")}\n`;
}
