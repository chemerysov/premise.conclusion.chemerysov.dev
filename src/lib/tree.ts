// The chart of a whole work: every argument, with each conclusion joined to
// the steps it follows from that are argued for, and each such premise to the
// argument for it. The other versions of an argument,
// the objections to it and the answers to the questions about it stand beside
// its main form. A premise for which no argument is given has no room of its
// own: the script of the chart shows it when its argument is selected, so an
// entry whose premises all stand without an argument is one box by default,
// its conclusion. The statement a tree ends in is on the right,
// and what the statement rests on to its left. An argument that two
// statements rest on is drawn once, under the first of them.
//
// The trees stand in the order of the text, from the top left down each of
// three columns to the bottom right. The last column holds the questions about
// the work as a whole, and the others are shared between the first two so that
// both are as nearly of one height as the order allows. The central arguments of the work
// ("central" in topic.yaml) stand where their turn comes and have a colour of
// their own. The chart can be drawn without the other arguments of the work,
// without the questions about it and without the other versions, which is how
// the landing page lets it grow. A box keeps its key and its column in every
// such drawing. The script of the chart draws the lines between
// them by the same rule as joins() below.
//
// Places are counted in units of the height of one box, so that the page
// needs no script to draw the chart.

import { abroad, argument, below as reasons, plain, type Argument, type Side, type Step, type Topic } from "./content";

// The size of a box, the room between two boxes across and down, between two
// trees, and between two columns of trees. In the browser
// layout.js sets the boxes by the same rule as place() and put() below.
export const shape = { w: 3.6, h: 1, across: 1.9, down: 0.5, apart: 3, column: 6 };

// The three columns, and what a tree is to the work: a central argument, another argument or a question about the whole.
export type Part = "left" | "middle" | "right";
const parts: Part[] = ["left", "middle", "right"];
export type Kind = "central" | "other" | "question";
const kinds: Kind[] = ["central", "other", "question"];
const kind = (topic: Topic, id: string): Kind => (topic.central.includes(id) ? "central" : topic.disputes.includes(id) ? "question" : "other");

export interface Cell {
	key: string;
	// The column of the chart that the box stands in.
	part: Part;
	// The box it supports.
	parent?: string;
	// A premise for which no argument is given.
	leaf: boolean;
	// A step of an argument that stands beside the main form: another version, an
	// objection or an answer to a question. "whose" says which and by whom.
	version: boolean;
	whose: string;
	// The conclusion of an entry beside the main form with nothing drawn behind it.
	alone: boolean;
	// The statement has an argument that is drawn in another place of the chart.
	copy: boolean;
	// A premise that nobody states, added so that a conclusion follows.
	added: boolean;
	// A step of a central argument of the work.
	central: boolean;
	text: string;
	// The argument the box leads to, and every argument the box is a step of.
	arg: string;
	of: string[];
	// The form of that argument which holds the statement of the box, as
	// "argument" or "argument~name", and the number of the step in it from 0
	// (-1 where the argument has no steps of its own).
	show: string;
	step: number;
	// The form that the box is a step of, and its number there, where the box
	// is a premise of one argument and the conclusion of another.
	own: string;
	index: number;
	x: number;
	y: number;
	// Whether anything stands to its left.
	open: boolean;
	// The line from the box runs across and then up or down by so much, to
	// the next box that supports the same statement or to the level of the
	// statement. The line is grey where it carries other versions only.
	run: number;
	grey: boolean;
}
export interface Column {
	part: Part;
	x: number;
	width: number;
}
export interface Tree {
	cells: Cell[];
	columns: Column[];
	width: number;
	height: number;
}

interface Node extends Omit<Cell, "x" | "y" | "open" | "run" | "grey" | "parent" | "part"> {
	kids: Node[];
	// Has no room of its own in this drawing.
	waits: boolean;
	// By depth below the node, how far the tree reaches above and below the middle of the node.
	reach: [number, number][];
	// The middle of the node, counted from the middle of the node it supports.
	shift: number;
}

const drawn = new Map<string, Tree>();

// With "selected", the premises of that argument have room of their own in the
// chart, those without an argument included, as they do on the page while the
// argument is read.
export function tree(topic: Topic, shown: Kind[] = kinds, versions = true, selected?: string): Tree {
	const name = [topic.slug, shown.join(), versions, selected].join(" ");
	if (!drawn.has(name)) drawn.set(name, draw(topic, shown, versions, selected));
	return drawn.get(name)!;
}

// The trees of a drawing, each set within itself, in the order of the text.
function grow(topic: Topic, shown: Kind[], versions: boolean, selected?: string): Map<string, Node> {
	const done = new Set<string>();
	// A step that two conclusions of one argument rest on is drawn under each, so a key that is taken gets a mark.
	const keys = new Set<string>();
	const node = (key: string, arg: string, text: string, version: boolean): Node => {
		while (keys.has(key)) key += "'";
		keys.add(key);
		return { key, leaf: false, version, whose: "", alone: false, copy: false, added: false, central: false, text, arg, of: [arg], show: arg, step: last(arg), own: "", index: -1, waits: false, kids: [], reach: [], shift: 0 };
	};
	const last = (id: string) => (argument(topic, id).steps?.length ?? 0) - 1;

	// What an argument rests on: the steps behind its conclusion, then the arguments that stand beside it.
	const below = (id: string): Node[] => {
		done.add(id);
		const a = argument(topic, id);
		const kids = a.steps ? a.steps.at(-1)!.from!.map((n) => step(a.steps!, n - 1, id, `${id}:`, false)) : [];
		if (versions)
			for (const entry of beside(a)) {
				const made = step(entry.side.steps!, entry.side.steps!.length - 1, id, `${entry.form}:`, true, entry.whose);
				made.alone = !made.kids.some(argued);
				kids.push(made);
			}
		return kids;
	};
	// The conclusion of an argument, with what the argument rests on.
	const end = (key: string, id: string): Node => {
		const a = argument(topic, id);
		const made = node(key, id, plain(a.steps?.at(-1)?.so ?? a.title), false);
		if (!done.has(id)) made.kids = below(id);
		else made.copy = true;
		made.central = topic.central.includes(id) && !made.copy;
		return made;
	};
	const step = (steps: Step[], i: number, owner: string, key: string, version: boolean, by = ""): Node => {
		const made = node(key + i, owner, plain((steps[i].p ?? steps[i].so)!), version);
		made.whose = by;
		made.show = made.own = key.slice(0, -1);
		made.step = made.index = i;
		made.added = steps[i].kind === "unstated";
		if (steps[i].so) made.kids = steps[i].from!.map((n) => step(steps, n - 1, owner, key, version, by));
		else {
			// An argument of another work is not drawn: the premise that rests on it stands like one without an argument.
			const why = steps[i].why && !abroad(steps[i].why!) ? steps[i].why : undefined;
			if (why) {
				made.arg = why;
				made.of.push(why);
				made.show = why;
				made.step = last(why);
				if (!done.has(why)) made.kids = below(why);
				else made.copy = true;
			}
			for (const id of (steps[i].also ?? []).filter((id) => !abroad(id))) made.kids.push(end(`${key}${i}+${id}`, id));
			made.leaf = !why && !made.kids.length;
			made.waits = made.leaf && made.own !== selected;
		}
		made.central = topic.central.includes(made.own) || (topic.central.includes(made.show) && !made.copy);
		return made;
	};

	// The arguments that no other argument rests on, and every central argument
	// that no other central argument rests on. The central arguments are drawn
	// first, so that an argument that one of them shares with another tree
	// always stands in their own.
	const rested = new Set(topic.arguments.flatMap((a) => reasons(a.steps)));
	const support = rests(topic);
	const within = new Set(topic.central.flatMap((id) => support[id]));
	const tops = topic.order.filter((id) => !(kind(topic, id) === "central" ? within : rested).has(id) && shown.includes(kind(topic, id)));
	const made = new Map<string, Node>();
	for (const id of [...tops].sort((a, b) => Number(kind(topic, b) === "central") - Number(kind(topic, a) === "central"))) made.set(id, end(`=${id}`, id));
	for (const top of made.values()) place(top);
	return new Map(tops.map((id) => [id, made.get(id)!]));
}

// How far a tree reaches from its highest box to its lowest.
const ends = (top: Node): [number, number] => [Math.min(...top.reach.map((r) => r[0])), Math.max(...top.reach.map((r) => r[1]))];

// The column of every tree. The questions about the work as a whole have the last column to themselves. The other trees fill
// the first two in the order of the text, divided where the taller of the two columns is the lowest. Measured on the chart as
// it stands beside the text, so that a tree stands in the same column in every drawing.
const divided = new Map<string, Map<string, Part>>();
function divide(topic: Topic): Map<string, Part> {
	const known = divided.get(topic.slug);
	if (known) return known;
	const trees = [...grow(topic, ["central", "other"], false)].map(([id, top]) => ({ id, tall: ends(top)[1] - ends(top)[0] }));
	const height = (from: number, to: number) => trees.slice(from, to).reduce((sum, one) => sum + one.tall + shape.apart, 0);
	const taller = (cut: number) => Math.max(height(0, cut), height(cut, trees.length));
	let cut = 1;
	for (let i = 2; i < trees.length; i++) if (taller(i) < taller(cut)) cut = i;
	const made = new Map<string, Part>([...trees.map(({ id }, i): [string, Part] => [id, i < cut ? "left" : "middle"]), ...topic.disputes.map((id): [string, Part] => [id, "right"])]);
	divided.set(topic.slug, made);
	return made;
}

function draw(topic: Topic, shown: Kind[], versions: boolean, selected?: string): Tree {
	const made = grow(topic, shown, versions, selected);
	const part = divide(topic);
	const cells: Cell[] = [];
	const columns: Column[] = [];
	const n = (value: number) => +value.toFixed(2);
	let left = 0;
	let height = 0;
	for (const name of parts) {
		const trees = [...made].filter(([id]) => part.get(id) === name).map(([, top]) => top);
		if (!trees.length) continue;
		const width = Math.max(...trees.map((top) => top.reach.length)) * (shape.w + shape.across) - shape.across;
		let y = 0;
		for (const top of trees) {
			const [above, under] = ends(top);
			put(top, left + width - shape.w, y - above, name);
			y += under - above + shape.apart;
		}
		columns.push({ part: name, x: n(left), width: n(width) });
		height = Math.max(height, y - shape.apart);
		left += width + shape.column;
	}

	function put(at: Node, x: number, middle: number, part: Part, parent?: Cell): Cell {
		const cell: Cell = { key: at.key, part, parent: parent?.key, leaf: at.leaf, version: at.version, whose: at.whose, alone: at.alone, copy: at.copy, added: at.added, central: at.central, text: at.text, arg: at.arg, of: at.of, show: at.show, step: at.step, own: at.own, index: at.index, x: n(x), y: n(middle - shape.h / 2), open: at.kids.some(argued), run: 0, grey: at.version };
		cells.push(cell);
		// A premise without an argument has no place of its own: it waits inside the box it supports.
		const kids = at.kids.map((kid) => (kid.waits ? put(kid, x, middle, part, cell) : put(kid, x - shape.w - shape.across, middle + kid.shift, part, cell)));
		joins(
			kids.filter((_, i) => !at.kids[i].waits),
			cell.y,
			at.version,
		);
		return cell;
	}

	return { cells, columns, width: n(left - shape.column), height: n(height) };
}

// How the boxes that support one statement are joined to it: each line runs
// to the next box on the way to the level of the statement, and is grey
// unless it carries the line of a step of the main form.
function joins(kids: Cell[], level: number, grey: boolean) {
	const order = [...kids].sort((a, b) => a.y - b.y);
	order.forEach((kid, i) => {
		const above = kid.y < level;
		const next = kid.y === level ? level : above ? Math.min(order[i + 1]?.y ?? level, level) : Math.max(order[i - 1]?.y ?? level, level);
		kid.run = +(next - kid.y).toFixed(2);
		const beyond = kid.y === level ? [kid] : above ? order.slice(0, i + 1) : order.slice(i);
		kid.grey = grey || beyond.every((other) => other.version);
	});
}

// A premise for which no argument is given gets no room in the chart unless
// its argument is selected: the script of the chart lets it appear then.
const argued = (made: { waits: boolean }) => !made.waits;

// Sets the kids of a node one under the other, each as high as the trees
// above it allow at every depth, and the node level with the middle of the
// first and last kid of its own form.
function place(at: Node) {
	const kids = at.kids.filter(argued);
	kids.forEach(place);
	const lowest: number[] = [];
	const tops: number[] = [];
	kids.forEach((kid, j) => {
		let y = 0;
		if (j > 0) {
			y = -Infinity;
			kid.reach.forEach((r, depth) => {
				if (lowest[depth] !== undefined) y = Math.max(y, lowest[depth] + shape.down - r[0]);
			});
		}
		tops.push(y);
		kid.reach.forEach((r, depth) => (lowest[depth] = Math.max(lowest[depth] ?? -Infinity, y + r[1])));
	});
	// A box of a main form stands level with the middle of the steps of its own form; the entries beside the argument
	// hang under them, so that the box keeps its place when entries or premises come in below.
	const own = kids.map((kid, j) => (kid.version && !at.version ? -1 : j)).filter((j) => j >= 0);
	const core = own.length ? own : kids.map((_, j) => j);
	const middle = kids.length ? (tops[core[0]] + tops[core[core.length - 1]]) / 2 : 0;
	at.reach = [[-shape.h / 2, shape.h / 2]];
	kids.forEach((kid, j) => {
		kid.shift = tops[j] - middle;
		kid.reach.forEach((r, depth) => {
			const have = at.reach[depth + 1];
			const [top, bottom] = [r[0] + kid.shift, r[1] + kid.shift];
			at.reach[depth + 1] = have ? [Math.min(have[0], top), Math.max(have[1], bottom)] : [top, bottom];
		});
	});
}

// The arguments that stand beside the main form of an argument and have steps
// of their own: its other versions, the objections to it and the answers to
// the questions about it. Each has a form, "argument~name", and says what it
// is and whose: "Answer by the scholar Liebersohn".
export interface Beside {
	form: string;
	side: Side;
	whose: string;
	// The question that an answer answers.
	question?: string;
}
export function beside(arg: Argument): Beside[] {
	const entry = (side: Side, name: string, kind: Entry, question?: string): Beside => ({ form: `${arg.id}~${name}`, side, whose: named(kind, side.by), question });
	return [
		...(arg.versions ?? []).map((side, i) => entry(side, `${i}`, "Version")),
		...(arg.objections ?? []).map((side, i) => entry(side, `o${i}`, "Objection")),
		...(arg.questions ?? []).flatMap((question, i) => question.answers.map((side, j) => entry(side, `q${i}.${j}`, "Answer", question.q))),
	].filter((item) => item.side.steps);
}
// By whom an entry is, as the argument names it, without the full stop and
// with a small first letter where the name opens with an article.
const whose = (by?: string) => (by ?? "").replace(/\.$/, "").replace(/^(The|Most|Answers) /, (word) => word.toLowerCase());
// What an entry beside an argument is and whose it is, said outright: a speaker within the text of the work
// ("Objection within the text, by the laws of Athens") or a reader outside it ("Objection by the scholar Kuniński").
export type Entry = "Version" | "Objection" | "Answer";
export const named = (kind: Entry, by?: string) => `${kind} ${from(by)}`;
// Whose an entry is: "within the text, by the laws of Athens", "by the scholar Kuniński".
export function from(by?: string): string {
	const who = whose(by);
	if (/Plato’s text|^the laws of Athens/i.test(who)) {
		// The speaker, without the words that say where the speaker speaks; what follows a semicolon is kept.
		const rest = who.includes(";") ? who.slice(who.indexOf(";")) : "";
		const speaker = who.split(/[,;]/)[0].replace(/^The /, "the ");
		return `within the text, by ${speaker}${rest}`;
	}
	// Readers named as a group ("most readers") are not called scholars one by one.
	if (/^[a-z]/.test(who)) return `by ${who}`;
	// The names alone, without what follows on them (", as Jedan reports him").
	const names = who.replace(/, (?!van |von |de )\p{Ll}.*/u, "");
	return `by the ${/,| and /.test(names) ? "scholars" : "scholar"} ${who}`;
}

// For every argument, the arguments it rests on, at any depth: those that the
// steps of its main form and of its other versions name as their reasons.
export function rests(topic: Topic): Record<string, string[]> {
	const direct = (id: string) => {
		const a = argument(topic, id);
		return reasons([...(a.steps ?? []), ...(a.versions ?? []).flatMap((version) => version.steps ?? [])]);
	};
	return Object.fromEntries(
		topic.arguments.map((a) => {
			const found = new Set<string>();
			const open = direct(a.id);
			while (open.length) {
				const id = open.pop()!;
				if (found.has(id) || id === a.id) continue;
				found.add(id);
				open.push(...direct(id));
			}
			return [a.id, [...found]];
		}),
	);
}
