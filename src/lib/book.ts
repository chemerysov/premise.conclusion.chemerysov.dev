// The page of a work as the content of a file to download. It is the content of
// the page (./content.ts) with nothing left out: the words in the order of the
// page, and the charts as boxes and lines. Nothing here is laid out: ./pdf.ts
// sets the content in sheets, and ./markdown.ts writes it as Markdown.

import { execFileSync } from "node:child_process";
import {
	argument, bearings, bridge, cut, date, find, kindLabel, linked, list, marks, numbersOf, paragraphs, refsOfStep, shortName, source, split, terms, toArgument, worksOf,
	type Argument, type Note, type Numbers, type Side, type Source, type Step, type Topic,
} from "./content";
import { notice } from "./notice";
import { rails, shift } from "./rails";
import { from, named, rests, shape, tree, type Cell, type Entry, type Tree } from "./tree";

// A piece of running text: plain words, a link to a place in the PDF ("to"), to the explanation of
// a name ("term") or to an address ("url"), the words at such an explanation ("place"), or the numbers of references.
export type Piece = string | { to: string; words: string } | { term: string; words: string } | { place: string; words: string } | { url: string; words: string } | { cites: number[] };
export type Text = Piece[];

const link = (topic: Topic, site: string, id: string, words: string): Piece => {
	const there = find(topic, id);
	return there.topic === topic ? { to: there.arg.id, words } : { url: site + toArgument(topic, id, "away"), words };
};
const numbered = (refs: string[], numbers: Numbers) => [...new Set(refs.map((ref) => numbers.get(ref)!))].sort((a, b) => a - b);

function text(topic: Topic, site: string, value: string | undefined, numbers: Numbers): Text {
	return cut(value ?? "").map((piece): Piece => {
		const to = linked(piece);
		if (to) return to.kind === "a" ? link(topic, site, to.id, to.words) : to.kind === "d" ? { place: to.id, words: to.words } : { term: to.id, words: to.words };
		return piece.startsWith("[^") ? { cites: numbered(marks(piece), numbers) } : piece;
	});
}

// What one work puts into a file. `address` is the address of the site.
export type Book = ReturnType<typeof content>;
export function content(topic: Topic, address: string) {
	const site = address.replace(/\/$/, "");
	const numbers = numbersOf(topic);
	const say = (value?: string) => text(topic, site, value, numbers);
	// The same in paragraphs.
	const flow = (value?: string | string[]) => [value ?? []].flat().flatMap(paragraphs).map(say);
	// The remarks are numbered through a part, and those of one argument stand together beside it.
	let count = 0;
	let place = 0;
	let margin: { n: number; id: string; label: string; text: Text }[] = [];
	const notes = (items?: Note[]) =>
		(items ?? []).map((note) => {
			const remark = { n: ++count, id: `n-${place}-${count}`, label: note.label, text: say(note.text) };
			margin.push(remark);
			return remark;
		});
	const steps = (items: Step[], inherited: string[] = []) => {
		const beside = rails(items);
		return {
			cols: beside.cols,
			rows: items.map((step, i) => {
				const where = step.at ? (/^\d/.test(step.at) ? `${topic.short} ${step.at}` : step.at) : "";
				const kind = step.p && step.kind ? kindLabel[step.kind] : "";
				return {
					so: step.so ? list(step.from!) : "",
					text: say(step.p ?? step.so),
					to: step.why ? [link(topic, site, step.why, find(topic, step.why).arg.title)] : [],
					added: step.kind === "unstated",
					from: step.kind === "unstated" ? kind : [kind, where].filter(Boolean).join(", "),
					cites: numbered(refsOfStep(step, inherited), numbers),
					notes: notes(step.notes),
					rails: beside.rows[i].map((rail) => [rail, shift(beside.rows[i], rail)]),
				};
			}),
		};
	};
	const card = (side: Side, kind: Entry, before = "") => ({
		lead: flow(`${before}${side.lead}`),
		name: `${named(kind, side.by)}: ${side.label}`,
		steps: side.steps ? [steps(side.steps, side.refs)] : [],
		// An answer that is set out elsewhere as an argument of its own.
		to: side.arg ? [link(topic, site, side.arg, side.label)] : [],
		notes: notes(side.notes),
	});
	const group = (items: Side[] | undefined, lead: string | undefined, sign: string, kind: Entry) => {
		if (!items) return [];
		const apart = items.filter((side) => !side.steps);
		const own = items.filter((side) => side.steps);
		return [
			{
				sign,
				lead: apart.length ? say(lead) : [],
				apart: apart.map((side) => ({ whose: from(side.by).replace(/^./, (letter) => letter.toUpperCase()), to: link(topic, site, side.arg!, side.label) })),
				cards: own.map((side, i) => ({ ...card(side, kind, !apart.length && i === 0 && lead ? `${lead} ` : ""), sign: !apart.length && i === 0 ? sign : "" })),
			},
		];
	};
	const charts = drawings(topic);
	const set = (arg: Argument, last: Argument | undefined) => {
		margin = [];
		return { ...pieces(arg, last), margin };
	};
	const pieces = (arg: Argument, last: Argument | undefined) => ({
		id: arg.id,
		title: arg.title,
		bridge: flow(bridge(last?.after, arg.before)),
		aim: say(arg.aim),
		lead: flow(arg.lead),
		steps: arg.steps ? [steps(arg.steps)] : [],
		notes: notes(arg.notes),
		uses: bearings(topic, arg).flatMap((sentence, i): Text => [
			...sentence.links.flatMap((to, j) => [`${i && !j ? " " : ""}${to.before}`, link(topic, site, to.id, to.title)]),
			sentence.end,
		]),
		groups: [...group(arg.versions, arg.toVersions, arg.steps ? "Other versions" : "Answers", "Version"), ...group(arg.objections, arg.toObjections, "Objections", "Objection")],
		questions: (arg.questions ?? []).map((question) => ({ lead: flow(question.lead), ask: question.q, answers: question.answers.map((side) => card(side, "Answer")) })),
		chart: charts.of(arg.id),
	});

	let start = 0;
	const parts = topic.parts.map((part) => {
		const first = start;
		const intro = flow(part.intro);
		count = 0;
		place++;
		const sections = part.sections.map((section) => {
			const end = topic.order.indexOf(section.until) + 1;
			const args = topic.order.slice(start, end).map((id) => argument(topic, id));
			start = end;
			return { title: section.title, args: args.map((arg, i) => set(arg, args[i - 1])), close: flow(args.at(-1)!.after) };
		});
		return { title: part.title, intro, sections, chart: charts.part(topic.order.slice(first, start)) };
	});

	const works = worksOf(topic, numbers);
	const work = (item: Source) => {
		const licence = item.licence ? terms(item.licence) : undefined;
		const label: Text = [];
		if (item.abstract) label.push("Only the abstract was read. ");
		if (item.basis) label.push(`Legal basis: ${item.basis}. Checked on ${date(item.checked!)}.`);
		if (item.silent)
			label.push(`No open licence is stated. ${item.terms} Read for non-commercial research under `, { url: `${site}/legal/#research`, words: "section 29(1) of the United Kingdom’s Copyright, Designs and Patents Act 1988" }, `; no court is known to the project to have decided whether the section allows a work to be given to an AI. Checked on ${date(item.checked!)}. `, { url: `${site}/legal/#removal`, words: "Request removal" });
		if (licence)
			label.push("Legal basis: licence ", { url: item.licenceUrl!, words: item.licence! }, `, which gives every person the right to copy the work “${licence.words}” (`, { url: licence.url, words: licence.section }, `${licence.versions && ` ${licence.versions}`}).${item.licenceNote ? ` ${item.licenceNote}` : ""} Checked on ${date(item.checked!)}.`);
		if (item.kind === "reported") {
			label.push("Known through ");
			item.via!.forEach((id, i) => label.push(i === 0 ? "" : i === item.via!.length - 1 ? " and " : ", ", { to: `src-${id}`, words: shortName(source(topic, id)) }));
			label.push(".");
		}
		return {
			id: item.id,
			author: item.author ?? "",
			title: item.title,
			url: item.url ?? "",
			rest: `${item.year && item.kind !== "reported" ? ` (${item.year})` : ""}${item.detail ? `, ${item.detail}` : ""}.`,
			label: label.filter((piece) => piece !== ""),
		};
	};
	const reference = ([ref, n]: [string, number]) => {
		const [id, key] = split(ref);
		const item = source(topic, id);
		const place = key ? topic.references[id][key] : undefined;
		const licence = item.licence ? terms(item.licence) : undefined;
		const ideas = { url: `${site}/legal/#restating`, words: "ideas are not protected by copyright" };
		const label: Text = [];
		if (item.abstract) label.push("Only the abstract was read. ");
		if (item.kind !== "reported") {
			if (licence) label.push(`Legal basis for reading: ${item.licence}, `, { url: licence.url, words: licence.section }, ". Legal basis for restating: ", ...(licence.changes ? [{ url: licence.url, words: licence.changes }, " of the licence, and "] : []), ideas, ".");
			else if (item.silent) label.push("Legal basis for reading: no open licence is stated; ", { url: `${site}/legal/#research`, words: "non-commercial research" }, ". Legal basis for restating: ", ideas, ".");
			else label.push(`Legal basis for reading and ${item.kind === "primary" ? "quoting" : "restating"}: `, { url: `${site}/legal/#copyright-term`, words: "out of copyright" }, ".");
		}
		return {
			n,
			work: id,
			name: shortName(item),
			text: `${place?.at ? (item.kind === "primary" ? ` ${place.at}` : `, ${place.at}`) : ""}${place?.quote ? `: “${place.quote}” (Jowett’s translation)` : place?.says ? `. ${place.says}` : place ? "" : ". Not read by AI."}`,
			label,
		};
	};

	return {
		title: topic.title,
		when: topic.when,
		summary: topic.summary,
		site,
		address: site + topic.base,
		version: date(written()),
		intro: flow(topic.intro),
		notice: notice("text", site),
		shape: [small.w, small.h],
		frame: charts.frame,
		cover: charts.cover,
		whole: charts.whole,
		parts,
		gaps: topic.gaps,
		works: [
			{ title: "Read by AI", items: works.filter((item) => item.kind !== "reported" && !item.silent).map(work) },
			{ title: "Read by AI; no open licence is stated", items: works.filter((item) => item.silent).map(work) },
			{ title: "Not read; cited through the works above", items: works.filter((item) => item.kind === "reported").map(work) },
		].filter((entry) => entry.items.length),
		references: [...numbers].map(reference),
	};
}

// The chart of the work, drawn for paper: the places of the chart on the page,
// with smaller boxes and longer lines between them. The large ones show a
// premise as an outlined box and a conclusion that no other argument rests on
// as a black one, like the lists of steps, and the central arguments in their own colour. Beside an argument everything is
// grey but the argument, in red, what it rests on, in a lighter red, and the
// way from the argument to the conclusion that it serves, in black.
//
// A box is its middle, its colour, whether it is drawn as an outline or with a
// dashed edge, and the argument it leads to; a line is its colour and corners.
type Tone = "quiet" | "copy" | "rests" | "here" | "leads" | "premise" | "end" | "core" | "crown" | "faint";
interface Drawing {
	boxes: { x: number; y: number; tone: Tone; leaf: boolean; added: boolean; to: string }[];
	lines: { tone: Tone; at: [number, number][] }[];
	// What the chart shows, in words, for a reader who does not see it.
	says: string;
}
const small = { w: 2.5, h: 0.62 };
// What is drawn later lies over what is drawn earlier.
const layers: Tone[] = ["faint", "quiet", "premise", "rests", "leads", "copy", "here", "end", "core", "crown"];
// The trees of a column stand closer on paper than on the page, where the chart
// has the height of the window.
function close(drawn: Tree, selected?: string): Tree {
	const top = new Map<string, string>();
	for (const cell of drawn.cells) top.set(cell.key, cell.parent === undefined ? cell.key : top.get(cell.parent)!);
	const seen = drawn.cells.filter((cell) => !cell.leaf || cell.own === selected);
	const move = new Map<string, number>();
	let height = 0;
	for (const { part } of drawn.columns) {
		let y = 0;
		for (const root of drawn.cells.filter((cell) => cell.part === part && cell.parent === undefined)) {
			const rows = seen.filter((cell) => top.get(cell.key) === root.key).map((cell) => cell.y);
			move.set(root.key, y - Math.min(...rows));
			y += Math.max(...rows) - Math.min(...rows) + shape.h + 1.35;
		}
		height = Math.max(height, y - 1.35);
	}
	return { ...drawn, height, cells: drawn.cells.map((cell) => ({ ...cell, y: cell.y + move.get(top.get(cell.key)!)! })) };
}
function drawings(topic: Topic) {
	const whole = topic.philosopher ? "work" : "survey";
	const below = rests(topic);
	const own = topic.arguments.map((arg) => close(tree(topic, undefined, false, arg.id), arg.id));
	// Every drawing has the same columns, each as wide as the widest it gets with
	// any argument selected, so that an argument is found at the same place.
	const widths = own[0].columns.map((_, i) => Math.max(...own.map((drawn) => drawn.columns[i].width)));
	const right = widths.map((_, i) => widths.slice(0, i + 1).reduce((sum, width) => sum + width, 0) + i * shape.column * 0.6);
	const draw = (drawn: Tree, tone: (cell: Cell) => Tone, selected: string | undefined, says: string): Drawing => {
		const move = new Map(drawn.columns.map((column, i) => [column.part, right[i] - column.x - column.width]));
		const round = (value: number) => +value.toFixed(2);
		const cells = drawn.cells
			.filter((cell) => !cell.leaf || cell.own === selected)
			.map((cell) => ({ ...cell, tone: tone(cell), x: round(cell.x + move.get(cell.part)! + small.w / 2), y: round(cell.y + small.h / 2) }));
		const byKey = new Map(cells.map((cell) => [cell.key, cell]));
		// The way from the argument to the conclusion that it serves in the end.
		if (selected) {
			const top = cells.find((cell) => cell.tone === "here" && (cell.parent === undefined || byKey.get(cell.parent)!.tone !== "here"));
			for (let up = top?.parent; up !== undefined; up = byKey.get(up)!.parent) if (byKey.get(up)!.tone === "quiet") byKey.get(up)!.tone = "leads";
		}
		const order = (tone: Tone) => layers.indexOf(tone);
		const lines = cells
			.filter((cell) => cell.parent !== undefined)
			.map((cell) => {
				const parent = byKey.get(cell.parent!)!;
				const turn = round(cell.x + (parent.x - cell.x) / 2);
				const plain = (tone: Tone): Tone => (tone === "core" || tone === "crown" ? "premise" : tone);
				const tone: Tone = parent.tone === "leads" ? (["here", "leads"].includes(cell.tone) ? "leads" : "quiet") : parent.tone === "end" || parent.tone === "crown" ? plain(cell.tone) : parent.tone === "here" && cell.tone !== "copy" ? "here" : parent.tone === "rests" ? "rests" : parent.tone === "copy" ? "quiet" : plain(parent.tone);
				return { tone, at: [[round(cell.x + small.w / 2), cell.y], [turn, cell.y], [turn, parent.y], [round(parent.x - small.w / 2), parent.y]] as [number, number][] };
			})
			.sort((a, b) => order(a.tone) - order(b.tone));
		return {
			boxes: cells.map((cell) => ({ x: cell.x, y: cell.y, tone: cell.tone, leaf: cell.leaf, added: cell.added, to: cell.arg })),
			lines,
			says,
		};
	};
	const plainly = close(tree(topic, undefined, false));
	const kind = (cell: Cell): Tone => (cell.central ? (cell.parent === undefined ? "crown" : "core") : cell.parent === undefined ? "end" : "premise");
	return {
		frame: [right.at(-1)! - shape.w + small.w, Math.max(...own.map((drawn) => drawn.height)) - shape.h + small.h],
		cover: draw(plainly, kind, undefined, `The chart of the arguments of ${topic.title}.`),
		whole: draw(plainly, kind, undefined, `The chart of ${topic.title}: every argument, joined to the arguments for its premises, with the number of its page.`),
		part: (ids: string[]) => draw(plainly, (cell) => (ids.includes(cell.arg) ? kind(cell) : "faint"), undefined, `The chart of the ${whole} with the arguments of this part marked.`),
		of: (id: string) => {
			const under = new Set(below[id]);
			// The rule of paint() in ../components/Chart.astro.
			const tone = (cell: Cell): Tone => {
				const here = cell.own === id || cell.show === id;
				if (!here && !cell.of.some((other) => under.has(other))) return "quiet";
				if (cell.copy && cell.own !== id && !under.has(cell.own)) return "copy";
				return here ? "here" : "rests";
			};
			return draw(own[topic.arguments.findIndex((arg) => arg.id === id)], tone, id, `The chart of the ${whole} with this argument marked: ${argument(topic, id).title}.`);
		},
	};
}

// The day of the last change to the site, so that the same content always gives the same file.
let day: string | undefined;
export function written(): string {
	if (!day) {
		try {
			day = execFileSync("git", ["log", "-1", "--format=%cs"], { encoding: "utf8" }).trim();
		} catch {
			day = new Date().toISOString().slice(0, 10);
		}
	}
	return day;
}
