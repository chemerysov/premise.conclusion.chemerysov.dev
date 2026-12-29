// Reads the arguments written under ./plato/arguments/, and those of the survey
// under ./survey/arguments/, and checks them. The
// build stops on the first mistake: a link or source that does not exist, a
// conclusion that names no steps, a premise that no conclusion uses, a
// premise that does not say where it comes from, an added premise that names a
// source, or a work read that is named without the exact place.
//
// Running text may hold [[a:id|words]], a link to an argument, [[t:id|words]],
// a link to the place where a name or word is explained, [[d:id|words]], the
// words at that place itself, [[a:crito/id|words]], a link to an argument of
// another work, and [^work:reference], the number of a reference
// beside the statement it supports. Names and words are linked by themselves
// wherever they stand after their explanation: linkTerms() below. A blank line
// in a transition, a lead or an introduction begins a new paragraph.

import { parse } from "yaml";

export type Kind = "text" | "text-scholars" | "scholars" | "unstated";

// A small remark beside the argument. The page shows only its label; the
// text opens when the label is hovered, focused or tapped.
export interface Note {
	label: string;
	text: string;
}

export interface Step {
	p?: string;
	so?: string;
	kind?: Kind;
	from?: number[];
	at?: string;
	refs?: string[];
	why?: string;
	also?: string[];
	notes?: Note[];
}

// An argument that stands beside the main one: another version of it, an
// objection to it, or an answer to a question about it. It has steps of its
// own, or points at an argument that has a page of its own.
export interface Side {
	label: string;
	by?: string;
	refs?: string[];
	against?: number;
	steps?: Step[];
	arg?: string;
	notes?: Note[];
	// What leads into the entry (transitions.yaml).
	lead: string;
}

export interface Question {
	q: string;
	answers: Side[];
	// What leads into the question (transitions.yaml).
	lead: string;
}

export interface Argument {
	id: string;
	title: string;
	passage: string;
	speaker: string;
	aim: string;
	// What leads into the argument and out of it (transitions.yaml).
	before: string;
	after: string;
	lead?: string;
	steps?: Step[];
	notes?: Note[];
	versions?: Side[];
	objections?: Side[];
	questions?: Question[];
	// What leads into the versions and into the objections (transitions.yaml).
	toVersions?: string;
	toObjections?: string;
}

// A name or word that a newcomer needs. It is explained in the running text where it first comes up, at [[d:id|words]].
export interface Term {
	id: string;
	// The words that stand for the name in running text, and whether only the
	// first of them in a whole argument is linked.
	match?: string;
	once?: boolean;
}

// What stands at one place in one work: the place, and what the work says
// there in new words, or for Plato the words of the translation.
export interface Reference {
	at: string;
	says?: string;
	quote?: string;
}

export interface Source {
	id: string;
	kind: "primary" | "read" | "reported";
	// Only the abstract was read.
	abstract?: boolean;
	author: string;
	title: string;
	year?: number;
	detail?: string;
	url?: string;
	basis?: string;
	licence?: string;
	// No licence is stated where the work is published. The work was read under
	// the exceptions for research, and "terms" says what the site does state.
	silent?: boolean;
	terms?: string;
	licenceUrl?: string;
	licenceNote?: string;
	read?: string;
	checked?: string;
	via?: string[];
	short?: string;
}

export interface Use {
	// "crito/id" where the premise stands in another work.
	parent: string;
	step: number;
	how: "why" | "also";
}

export interface Topic {
	slug: string;
	// Nobody in a survey, which sets out what scholars say about a question and has no text of its own.
	philosopher?: string;
	philosopherName?: string;
	// "Plato’s Crito", made of the name of the philosopher and the short name, or the short name alone.
	title: string;
	short: string;
	// When the work takes place, or what the survey is about, in a few words: the line under its name everywhere.
	when: string;
	passage: string;
	summary: string;
	primary?: string;
	done: string;
	intro: string;
	key: string[];
	// The arguments for what the whole work sets out to show, which have a colour of their own in the chart. A survey has
	// none: no single work stands behind it from which they could be taken.
	central: string[];
	disputes: string[];
	replies: string[];
	// The order of the page, where the questions stand among the arguments and not after them.
	flow?: string[];
	// What is missing or weak in the works the arguments rest on.
	gaps: string[];
	// The headings of the page: each section ends with the argument it names.
	// "intro" leads into the part; a survey, which has no work to lead into it, has one for every part.
	parts: { title: string; intro?: string; sections: { title: string; until: string }[] }[];
	arguments: Argument[];
	terms: Term[];
	sources: Source[];
	// By work, then by the name that "refs" uses after the colon.
	references: Record<string, Record<string, Reference>>;
	base: string;
	// Every argument once, each after the arguments its steps rest on.
	order: string[];
	uses: Map<string, Use[]>;
}

// Imported rather than read from the disk, so that the dev server sees a
// change to these files. Read from the disk, a mistake once found stayed on
// every page until a restart.
const files = import.meta.glob<string>(["/plato/arguments/*/*.yaml", "/survey/arguments/*/*.yaml"], { query: "?raw", import: "default", eager: true });

function load(dir: string): Topic {
	const read = (name: string) => {
		const file = files[`${dir}/${name}`];
		if (file === undefined) throw new Error(`${dir}: ${name} is missing`);
		return parse(file);
	};
	const topic = read("topic.yaml") as Topic;
	if (!topic.when) throw new Error(`${dir}: topic.yaml does not say when the work takes place, or what the survey is about ("when")`);
	topic.title = topic.philosopher ? `${topic.philosopherName}’s ${topic.short}` : topic.short;
	topic.arguments = read("arguments.yaml");
	topic.terms = read("terms.yaml");
	topic.sources = read("sources.yaml");
	topic.references = read("references.yaml");
	join(topic, read("transitions.yaml"), dir);
	topic.central ??= [];
	topic.base = topic.philosopher ? `/${topic.philosopher}/${topic.slug}/` : `/${topic.slug}/`;
	check(topic, dir);
	linkTerms(topic);
	arrange(topic, dir);
	explained(topic, dir);
	return topic;
}

// Running text leads into every argument and out of it, and
// so it does for every version, objection, question and answer inside it.
interface Inside {
	versions?: (string | null)[];
	objections?: string[];
	questions?: string[][];
}
interface Transitions {
	arguments: Record<string, { before: string; after: string }>;
	inside: Record<string, Inside>;
}
function join(topic: Topic, transitions: Transitions, dir: string) {
	const fail = (message: string): never => {
		throw new Error(`${dir}, transitions.yaml: ${message}`);
	};
	for (const a of topic.arguments) {
		const own = transitions.arguments[a.id];
		if (!own?.before || !own.after) fail(`"${a.id}" needs both before and after`);
		a.before = own.before;
		a.after = own.after;
		const inside = transitions.inside[a.id] ?? {};
		// The first entry leads into the group, the others into its entries in order.
		const group = (list: Side[] | undefined, leads: (string | null)[] | undefined, where: string) => {
			if (!list && !leads) return undefined;
			if (!list || leads?.length !== list.length + 1) fail(`${a.id}, ${where}: ${leads?.length ?? 0} transitions for ${list?.length ?? 0} entries and their heading`);
			list!.forEach((side, i) => {
				if (!leads![i + 1]) fail(`${a.id}, ${where}: no transition before "${side.label}"`);
				side.lead = leads![i + 1]!;
			});
			return leads![0] ?? undefined;
		};
		a.toVersions = group(a.versions, inside.versions, "versions");
		if (a.versions && !a.toVersions && !(a.lead && !a.steps)) fail(`${a.id}: nothing leads into the versions`);
		a.toObjections = group(a.objections, inside.objections, "objections");
		if ((inside.questions?.length ?? 0) !== (a.questions?.length ?? 0)) fail(`${a.id}: ${inside.questions?.length ?? 0} transitions for ${a.questions?.length ?? 0} questions`);
		a.questions?.forEach((question, i) => {
			question.lead = group(question.answers, inside.questions![i], `question "${question.q}"`) ?? fail(`${a.id}: nothing leads into "${question.q}"`);
		});
	}
	for (const id of Object.keys(transitions.inside)) if (!topic.arguments.some((a) => a.id === id)) fail(`unknown argument "${id}"`);
	for (const id of Object.keys(transitions.arguments)) if (!topic.arguments.some((a) => a.id === id)) fail(`unknown argument "${id}"`);
}

export const sides = (a: Argument): Side[] => [...(a.versions ?? []), ...(a.objections ?? []), ...(a.questions ?? []).flatMap((q) => q.answers)];
// "work:reference", or "work" alone for a work named as a whole.
export const split = (ref: string) => ref.split(":") as [string, string?];
// The references that stand inside a piece of running text.
export const marks = (value: string | undefined) => [...(value ?? "").matchAll(/\[\^([^\]]+)\]/g)].map((m) => m[1]);
// "crito/id" names an argument of another work: a premise may rest on it, and a link may lead to it.
export const abroad = (id: string) => id.includes("/");
// The arguments of the same work that the steps of an argument name as their reasons.
export const below = (steps: Step[] | undefined) => (steps ?? []).flatMap((s) => [...(s.why ? [s.why] : []), ...(s.also ?? [])]).filter((id) => !abroad(id));
const links = (value: string | undefined, kind: "a" | "t" | "d") =>
	[...(value ?? "").matchAll(/\[\[([atd]):([^|\]]+)\|[^\]]+\]\]/g)].filter((m) => m[1] === kind).map((m) => m[2]);

// The paragraphs of a piece of running text.
export const paragraphs = (value: string | undefined) => (value ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
// What stands between two arguments: the way out of the first and the way into the second. Two short halves are one
// paragraph, in which a name is linked once.
export function bridge(after: string | undefined, before: string): string[] {
	const [out, on] = [paragraphs(after), paragraphs(before)];
	if (out.length !== 1 || on.length !== 1 || plain(out[0]).length + plain(on[0]).length > 420) return [...out, ...on];
	const said = out[0];
	return [`${said} ${on[0].replace(/\[\[t:([^|]+)\|([^\]]+)\]\]/g, (link, id, words) => (/\[\[[td]:/.test(said) && (said.includes(`[[t:${id}|`) || said.includes(`[[d:${id}|`)) ? words : link))}`];
}

// Everything that one argument says, in the order in which the page shows it: running text, and the references of the steps.
type Said = { text: string } | { refs: string[] };
function says(a: Argument): Said[] {
	const out: Said[] = [];
	const text = (value: string | undefined) => value && out.push({ text: value });
	const notes = (list: Note[] | undefined) => (list ?? []).forEach((n) => text(n.text));
	const steps = (list: Step[] | undefined, inherited: string[] = []) => {
		for (const s of list ?? []) {
			text(s.p ?? s.so);
			out.push({ refs: refsOfStep(s, inherited) });
			notes(s.notes);
		}
	};
	// Of a version or objection that is set out elsewhere the page shows only the name and the notes.
	const group = (list: Side[] | undefined, named: boolean) => {
		for (const side of list ?? []) {
			if (side.steps || named) text(side.lead);
			steps(side.steps, side.refs);
			notes(side.notes);
		}
	};
	text(a.aim);
	text(a.lead);
	steps(a.steps);
	notes(a.notes);
	text(a.toVersions);
	group(a.versions, false);
	text(a.toObjections);
	group(a.objections, false);
	for (const question of a.questions ?? []) {
		text(question.lead);
		group(question.answers, true);
	}
	return out;
}
// The same for the whole page of a work, from its introduction to its last argument.
function saysAll(topic: Topic): Said[] {
	const out: Said[] = [{ text: topic.intro }];
	let from = 0;
	for (const part of topic.parts) {
		if (part.intro) out.push({ text: part.intro });
		const to = topic.order.indexOf(part.sections.at(-1)!.until) + 1;
		for (const id of topic.order.slice(from, to)) {
			const a = argument(topic, id);
			out.push({ text: a.before }, ...says(a), { text: a.after });
		}
		from = to;
	}
	return out;
}

// Every name and word is explained once, in the running text, and nowhere used before.
function explained(topic: Topic, dir: string) {
	const known = new Set<string>();
	const problems: string[] = [];
	const short = (value: string) => `"${plain(value).slice(0, 110)}"`;
	for (const said of saysAll(topic)) {
		if (!("text" in said)) continue;
		for (const [, kind, id] of said.text.matchAll(/\[\[([td]):([^|\]]+)\|/g)) {
			if (kind === "d" && known.has(id)) problems.push(`"${id}" is explained twice, the second time in ${short(said.text)}`);
			if (kind === "d") known.add(id);
			else if (!known.has(id)) {
				problems.push(`"${id}" is used before its explanation, in ${short(said.text)}`);
				known.add(id);
			}
		}
	}
	for (const term of topic.terms) if (!known.has(term.id)) problems.push(`"${term.id}" is explained nowhere`);
	if (problems.length) throw new Error(`${dir}, terms:\n${problems.join("\n")}`);
}

// Makes every name and word that is explained somewhere a link to the explanation,
// at its first use in each step, note, description and transition.
function linkTerms(topic: Topic) {
	const terms = topic.terms.filter((t) => t.match).map((t) => ({ ...t, find: new RegExp(`(?<!\\p{L})(?:${t.match})(?!\\p{L})`, "u") }));
	const link = (value: string, seen: Set<string>) => {
		let out = value;
		for (const term of terms) {
			if (term.once && seen.has(term.id)) continue;
			// Where the word is explained, no use of it stands before the explanation, and those after it need no link.
			const here = out.indexOf(`[[d:${term.id}|`);
			if (here >= 0) {
				if (term.find.test(out.slice(0, here).replace(/\[\[[atd]:[^|\]]+\|([^\]]+)\]\]/g, "$1"))) throw new Error(`${topic.slug}: "${term.id}" is used before its explanation in "${plain(value).slice(0, 110)}"`);
			} else if (!out.includes(`[[t:${term.id}|`)) {
				// Links and references that are there already stay as they are.
				const pieces = out.split(/(\[\[[^\]]+\]\]|\[\^[^\]]+\])/);
				// The pattern looks at the words before it, so each piece is searched as a whole.
				const i = pieces.findIndex((piece, n) => n % 2 === 0 && term.find.test(piece));
				if (i < 0) continue;
				pieces[i] = pieces[i].replace(term.find, (words) => `[[t:${term.id}|${words}]]`);
				out = pieces.join("");
			}
			seen.add(term.id);
		}
		return out;
	};
	const notes = (list: Note[] | undefined, seen: Set<string>) => {
		for (const n of list ?? []) n.text = link(n.text, seen);
	};
	const steps = (list: Step[] | undefined, seen: Set<string>) => {
		for (const s of list ?? []) {
			if (s.p) s.p = link(s.p, seen);
			if (s.so) s.so = link(s.so, seen);
			notes(s.notes, seen);
		}
	};
	for (const a of topic.arguments) {
		const seen = new Set<string>();
		a.aim = link(a.aim, seen);
		if (a.lead) a.lead = link(a.lead, seen);
		a.before = link(a.before, new Set());
		a.after = link(a.after, new Set());
		steps(a.steps, seen);
		notes(a.notes, seen);
		const group = (list: Side[] | undefined) => {
			for (const side of list ?? []) {
				side.lead = link(side.lead, seen);
				steps(side.steps, seen);
				notes(side.notes, seen);
			}
		};
		if (a.toVersions) a.toVersions = link(a.toVersions, seen);
		group(a.versions);
		if (a.toObjections) a.toObjections = link(a.toObjections, seen);
		group(a.objections);
		for (const question of a.questions ?? []) {
			question.lead = link(question.lead, seen);
			group(question.answers);
		}
	}
	topic.intro = link(topic.intro, new Set());
	for (const part of topic.parts) if (part.intro) part.intro = link(part.intro, new Set());
}

function arrange(topic: Topic, dir: string) {
	const byId = new Map(topic.arguments.map((a) => [a.id, a]));
	const order: string[] = [];
	const open = new Set<string>();
	const visit = (id: string) => {
		if (order.includes(id)) return;
		if (open.has(id)) throw new Error(`${dir}: "${id}" rests on itself`);
		open.add(id);
		for (const child of below(byId.get(id)!.steps)) visit(child);
		open.delete(id);
		order.push(id);
	};
	// Crito's case and the replies to it, then Socrates' two arguments, then
	// the questions about the whole work; in a survey, the order that "flow" names.
	const [first, ...rest] = topic.key;
	for (const id of topic.flow ?? [first, ...topic.replies, ...rest, ...topic.disputes]) visit(id);
	for (const a of topic.arguments) {
		if (!order.includes(a.id)) throw new Error(`${dir}: argument "${a.id}" has no place in the full version; name it under replies in topic.yaml`);
	}
	topic.order = order;
	let from = 0;
	for (const section of topic.parts.flatMap((part) => part.sections)) {
		const to = order.indexOf(section.until) + 1;
		if (to <= from) throw new Error(`${dir}: the section "${section.title}" is empty or out of order`);
		from = to;
	}
	if (from !== order.length) throw new Error(`${dir}: the parts in topic.yaml leave out "${order[from]}"`);
	topic.uses = new Map(topic.arguments.map((a) => [a.id, []]));
	for (const a of topic.arguments) {
		(a.steps ?? []).forEach((step, i) => {
			if (step.why && !abroad(step.why)) topic.uses.get(step.why)!.push({ parent: a.id, step: i + 1, how: "why" });
			for (const id of step.also ?? []) if (!abroad(id)) topic.uses.get(id)!.push({ parent: a.id, step: i + 1, how: "also" });
		});
	}
}

function check(topic: Topic, dir: string) {
	const fail = (message: string): never => {
		throw new Error(`${dir}: ${message}`);
	};
	const args = new Set(topic.arguments.map((a) => a.id));
	const terms = new Set(topic.terms.map((t) => t.id));
	const sources = new Map(topic.sources.map((s) => [s.id, s]));
	const cited = new Set<string>();
	const kinds = ["text", "text-scholars", "scholars", "unstated"];
	const refs = (list: string[] | undefined, where: string) => {
		for (const ref of list ?? []) {
			const [id, key] = split(ref);
			const work = sources.get(id);
			if (!work) return fail(`unknown source "${id}" in ${where}`);
			if (key ? !topic.references[id]?.[key] : work.kind === "read" || work.kind === "primary") fail(`${where} needs a reference to a place in ${id}; "${ref}" names none`);
			cited.add(ref);
		}
	};
	const text = (value: string | undefined, where: string) => {
		for (const id of links(value, "a")) if (!abroad(id) && !args.has(id)) fail(`unknown argument "${id}" in ${where}`);
		for (const id of [...links(value, "t"), ...links(value, "d")]) if (!terms.has(id)) fail(`unknown term "${id}" in ${where}`);
		if (/\[\[|\]\]/.test((value ?? "").replace(/\[\[[atd]:[^|\]]+\|[^\]]+\]\]/g, ""))) fail(`broken link in ${where}`);
		refs(marks(value), where);
	};
	const notes = (list: Note[] | undefined, where: string) => {
		(list ?? []).forEach((n, i) => {
			if (!n.label || !n.text) fail(`${where}, note ${i + 1} needs a label and a text`);
			if ("refs" in n) fail(`${where}, note "${n.label}" names its sources apart; each belongs in the text, as [^work:reference]`);
			text(n.text, `${where}, note "${n.label}"`);
		});
	};
	const steps = (list: Step[] | undefined, where: string, main: boolean, inherited: string[]) => {
		if (!list) return;
		const used = new Set<number>();
		list.forEach((step, i) => {
			const at = `${where}, step ${i + 1}`;
			for (const key of Object.keys(step)) {
				if (!["p", "so", "kind", "from", "at", "refs", "why", "also", "notes"].includes(key)) fail(`${at} has an unknown part "${key}"`);
			}
			if (!step.p === !step.so) fail(`${at} needs exactly one of p and so`);
			text(step.p ?? step.so, at);
			refs(step.refs, at);
			notes(step.notes, at);
			if (step.so) {
				if (!step.from?.length) fail(`${at} is a conclusion that names no steps`);
				for (const n of step.from!) {
					if (n < 1 || n > i) fail(`${at} is drawn from step ${n}, which does not come before it`);
					used.add(n);
				}
				if (step.why || step.also) fail(`${at} is a conclusion; the steps it names are its justification`);
			} else {
				if (step.from) fail(`${at} is a premise and is drawn from nothing`);
				if (step.kind && !kinds.includes(step.kind)) fail(`${at} has an unknown kind`);
				if (step.kind === "unstated" && step.refs) fail(`${at} is stated by nobody and cannot name a source; a note can say why the step is added`);
				if (main && !step.kind) fail(`${at} does not say where the premise comes from`);
				if (step.kind !== "unstated" && ![...(step.refs ?? []), ...inherited].length) fail(`${at} has no source`);
				// The premise is the link to the argument for it, so it cannot lead to a second argument.
				if (step.why && /\[\[a:/.test(step.p!)) fail(`${at} is a link to its argument and cannot hold a link to another`);
			}
			for (const id of [step.why, ...(step.also ?? [])]) if (id && !abroad(id) && !args.has(id)) fail(`unknown argument "${id}" in ${at}`);
		});
		if (!list[list.length - 1].so) fail(`${where} does not end in a conclusion`);
		list.slice(0, -1).forEach((_, i) => {
			if (!used.has(i + 1)) fail(`${where}, step ${i + 1} is used by no conclusion`);
		});
	};

	if (/\[\[a:/.test(topic.intro)) fail("the intro names an argument");
	text(topic.intro, "the intro");
	for (const part of topic.parts) {
		if (!part.intro && !topic.philosopher) fail(`the part "${part.title}" of the survey has no "intro"`);
		text(part.intro, `the intro of "${part.title}"`);
	}
	for (const id of [...topic.key, ...topic.disputes, ...topic.replies, ...topic.central, ...(topic.flow ?? [])]) if (!args.has(id)) fail(`unknown argument "${id}" in topic.yaml`);
	if (topic.philosopher && !topic.central.length) fail(`"central" is missing in topic.yaml`);
	if (!topic.philosopher && topic.central.length) fail(`a survey has no "central" in topic.yaml`);
	for (const id of topic.central) if (!topic.key.includes(id) || !topic.arguments.find((x) => x.id === id)?.steps) fail(`"central" in topic.yaml must name key arguments that have steps, not "${id}"`);
	for (const a of topic.arguments) {
		if (!a.steps && !a.versions) fail(`${a.id} has neither steps nor versions`);
		for (const key of Object.keys(a)) {
			if (!["id", "title", "passage", "speaker", "aim", "before", "after", "lead", "steps", "notes", "versions", "objections", "questions", "toVersions", "toObjections"].includes(key)) fail(`${a.id} has an unknown part "${key}"`);
		}
		text(a.lead, a.id);
		text(a.before, a.id);
		text(a.after, a.id);
		text(a.toVersions, a.id);
		text(a.toObjections, a.id);
		for (const question of a.questions ?? []) text(question.lead, a.id);
		steps(a.steps, a.id, true, []);
		notes(a.notes, a.id);
		const side = (s: Side, where: string) => {
			for (const key of Object.keys(s)) {
				if (!["label", "by", "refs", "against", "steps", "arg", "notes", "lead"].includes(key)) fail(`${where} has an unknown part "${key}"`);
			}
			refs(s.refs, where);
			notes(s.notes, where);
			text(s.lead, where);
			// Nothing else on the page says whose argument it is or which step it attacks.
			for (const name of (s.by ?? "").replace(/, whom .*/, "").match(/\p{Lu}\p{L}+/gu) ?? []) if (!["The", "Plato", "Answers", "Most", "Athens"].includes(name) && !s.lead.includes(name)) fail(`${where}: the transition does not name ${name}`);
			if (s.against && !s.lead.includes(`step ${s.against}`) && !s.lead.includes(`Step ${s.against}`)) fail(`${where}: the transition does not say that step ${s.against} is attacked`);
			const shown = new Set([...marks(s.lead), ...(s.steps ?? []).flatMap((step) => step.refs ?? s.refs ?? [])]);
			for (const ref of s.refs ?? []) if (!shown.has(ref)) fail(`${where}: the page would not show the reference ${ref}`);
			if (!s.steps === !s.arg) fail(`${where} needs either steps or an argument to point at`);
			if (s.arg && !abroad(s.arg) && !args.has(s.arg)) fail(`unknown argument "${s.arg}" in ${where}`);
			if (s.steps && !(s.refs ?? []).length) fail(`${where} names no source`);
			if (s.against && (!a.steps || s.against > a.steps.length)) fail(`${where} is against a step that is not there`);
			steps(s.steps, where, false, s.refs ?? []);
		};
		(a.versions ?? []).forEach((v) => side(v, `${a.id}, version "${v.label}"`));
		(a.objections ?? []).forEach((o) => side(o, `${a.id}, objection "${o.label}"`));
		(a.questions ?? []).forEach((q) => {
			if (!q.answers?.length) fail(`${a.id}, question "${q.q}" has no answer`);
			q.answers.forEach((s) => side(s, `${a.id}, question "${q.q}", answer "${s.label}"`));
		});
	}
	for (const t of topic.terms) for (const key of Object.keys(t)) if (!["id", "match", "once"].includes(key)) fail(`term ${t.id} has an unknown part "${key}"; it is explained in the running text, at [[d:${t.id}|words]]`);
	for (const s of topic.sources) {
		for (const id of s.via ?? []) if (!sources.has(id)) fail(`unknown source "${id}" in source ${s.id}`);
		if (s.kind === "read" && [s.licence, s.silent, s.basis].filter(Boolean).length !== 1) fail(`the source ${s.id} needs either a licence, "silent: true" or, out of copyright, a "basis"`);
		if (s.silent && !s.terms) fail(`the source ${s.id} states no licence and does not say what was looked at ("terms")`);
	}
	for (const [id, notes] of Object.entries(topic.references)) {
		for (const [key, note] of Object.entries(notes)) {
			if (!cited.has(`${id}:${key}`)) fail(`nothing names the reference ${id}:${key}`);
			if (!note.says === !note.quote) fail(`the reference ${id}:${key} needs either says or quote`);
			if (!note.at) fail(`the reference ${id}:${key} names no place in the work`);
		}
	}
}

// The works in the order of the story that they tell: the days before the trial of Socrates, the trial, the prison and
// the last day. Every list of the works follows it.
const story = ["euthyphro", "apology", "crito", "phaedo"];

const all = Object.keys(files)
	.filter((file) => file.endsWith("/topic.yaml"))
	.map((file) => load(file.slice(0, -"/topic.yaml".length)));
export const surveys: Topic[] = all.filter((topic) => !topic.philosopher);
export const topics: Topic[] = all
	.filter((topic) => topic.philosopher)
	.sort((a, b) => story.indexOf(a.slug) - story.indexOf(b.slug));
for (const topic of topics) if (!story.includes(topic.slug)) throw new Error(`${topic.slug} has no place in the order of the works ("story")`);

// An argument by its id, with its work: "id" in the same work, "crito/id" in another.
export function find(topic: Topic, id: string): { topic: Topic; arg: Argument } {
	const [slug, name] = abroad(id) ? id.split("/") : [topic.slug, id];
	const work = all.find((t) => t.slug === slug);
	const arg = work?.arguments.find((a) => a.id === name);
	if (!work || !arg) throw new Error(`${topic.slug}: unknown argument "${id}"`);
	return { topic: work, arg };
}

// The links from one work to another, once every work has been read. An
// argument says which premises of other works rest on it, as it does for the
// premises of its own work.
for (const topic of all) {
	const said = saysAll(topic).map((item) => ("text" in item ? item.text : ""));
	for (const id of said.flatMap((value) => links(value, "a")).filter(abroad)) find(topic, id);
	for (const a of topic.arguments) {
		for (const side of sides(a)) if (side.arg && abroad(side.arg)) find(topic, side.arg);
		const lists: [string, Step[]][] = [[a.id, a.steps ?? []], ...sides(a).map((side): [string, Step[]] => [a.id, side.steps ?? []])];
		for (const [id, steps] of lists)
			steps.forEach((step, i) => {
				for (const [other, how] of [...(step.why ? [[step.why, "why"] as const] : []), ...(step.also ?? []).map((name) => [name, "also"] as const)]) {
					if (!abroad(other)) continue;
					const there = find(topic, other);
					if (there.topic === topic) throw new Error(`${topic.slug}: "${other}" is an argument of the same work and needs no name of the work`);
					// Named once, however many entries of the argument rest on it.
					const uses = there.topic.uses.get(there.arg.id)!;
					const parent = `${topic.slug}/${id}`;
					if (!uses.some((use) => use.parent === parent)) uses.push({ parent, step: i + 1, how });
				}
			});
	}
}

const escape = (value: string) =>
	value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Where a link leads: to a place on the page of the work, which holds every
// argument, name and reference. On that page the link stays "here"; from
// another page, such as the landing page, it leads "away" to it.
export type Mode = "here" | "away";
export function toArgument(topic: Topic, id: string, mode: Mode): string {
	if (!abroad(id)) return `${mode === "away" ? topic.base : ""}#${id}`;
	const there = find(topic, id);
	return `${there.topic.base}#${there.arg.id}`;
}
export const toTerm = (topic: Topic, id: string, mode: Mode) => `${mode === "away" ? topic.base : ""}#term-${id}`;

// The number of a reference, as a link to the reference at the bottom of its page.
export function cite(ref: string, numbers: Numbers, next = false): string {
	const n = numbers.get(ref);
	if (!n) throw new Error(`the page has no number for the reference "${ref}"`);
	return `<a class="cite${next ? " next" : ""}" href="${numbers.page ?? ""}#${anchor(ref)}" data-ref="${ref}" aria-label="Reference ${n}">[${n}]</a>`;
}
export const cites = (refs: string[], numbers: Numbers) => [...new Set(refs)].sort((a, b) => numbers.get(a)! - numbers.get(b)!).map((ref, i) => cite(ref, numbers, i > 0)).join("");

// Running text in pieces: links, groups of references, and the words between them.
// A reference stays on the line of the word before it.
export const cut = (value: string) => value.replace(/ (?=\[\^)/g, "\u00a0").split(/(\[\[[atd]:[^|\]]+\|[^\]]+\]\]|(?:\[\^[^\]]+\])+)/).filter(Boolean);
export function linked(piece: string): { kind: "a" | "t" | "d"; id: string; words: string } | undefined {
	const [, kind, id, words] = piece.match(/^\[\[([atd]):([^|\]]+)\|([^\]]+)\]\]$/) ?? [];
	return kind ? { kind: kind as "a" | "t" | "d", id, words } : undefined;
}

// Running text as HTML. Everything that is not a link or a reference is text.
// With "to", the words between the links lead to that address: a premise that
// has an argument of its own. A paragraph that explains a name or word ends in a button that leads back to where the reader came from.
export function inline(topic: Topic, value: string, mode: Mode, numbers: Numbers = new Map(), to?: string): string {
	const explains = mode === "here" && links(value, "d").length > 0;
	const html = cut(value)
		.map((piece) => {
			const link = linked(piece);
			if (link) {
				const { kind, id, words } = link;
				if (kind === "d") return mode === "here" ? `<dfn id="term-${id}">${escape(words)}</dfn>` : escape(words);
				return kind === "a" ? `<a href="${toArgument(topic, id, mode)}">${escape(words)}</a>` : `<a class="term" href="${toTerm(topic, id, mode)}">${escape(words)}</a>`;
			}
			if (piece.startsWith("[^")) return cites(marks(piece), numbers);
			const words = to && piece.match(/^(\s*)(.*\p{L}.*?)(\s*)$/su);
			return words ? `${words[1]}<a class="go" href="${to}">${escape(words[2])}</a>${words[3]}` : escape(piece);
		})
		.join("");
	return explains ? `${html} <button type="button" class="back" hidden>Back</button>` : html;
}

// The same, as plain words.
export function plain(value: string): string {
	return value.replace(/\[\[[atd]:[^|\]]+\|([^\]]+)\]\]/g, "$1").replace(/\s*\[\^[^\]]+\]/g, "");
}

export function argument(topic: Topic, id: string): Argument {
	return topic.arguments.find((a) => a.id === id)!;
}
export const source = (topic: Topic, id: string) => topic.sources.find((s) => s.id === id)!;

// "1", "1 and 2", "1, 2 and 3".
export function list(numbers: (number | string)[]): string {
	if (numbers.length < 2) return numbers.join("");
	return `${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;
}

export const kindLabel: Record<Kind, string> = {
	text: "Plato’s text",
	"text-scholars": "Plato’s text and scholars",
	scholars: "Scholars",
	unstated: "Unstated: added so that the conclusion follows",
};

// The references of a step. A premise that names none takes the references of
// the scholar whose argument it is in. A premise that nobody states has none.
export function refsOfStep(step: Step, inherited: string[]): string[] {
	return step.refs ?? (step.p && step.kind !== "unstated" ? inherited : []);
}

// What an argument is for, in sentences of one paragraph: the further arguments for its steps, and the arguments whose premises
// it supports. One sentence holds all that is said in the same words, and names another work once, at its end.
export function bearings(topic: Topic, arg: Argument) {
	const central = topic.central.includes(arg.id) ? [{ links: [], end: `${topic.central.length > 1 ? "A" : "The"} central argument of the ${topic.short}.`, central: true }] : [];
	const said = [
		...(arg.steps ?? []).flatMap((step, i) => (step.also ?? []).map((id) => ({ id, how: `step ${i + 1}: `, again: "" }))),
		...topic.uses.get(arg.id)!.map((use) => ({ id: use.parent, how: use.how === "why" ? "One of the premises for " : "Further support for one of the premises for ", again: "for " })),
	];
	const sentences = new Map<string, { how: string; again: string; work: string; to: Map<string, string> }>();
	for (const { id, how, again } of said) {
		const there = find(topic, id);
		const work = there.topic === topic ? "" : `in ${there.topic.title}`;
		const key = `${how}|${work}`;
		if (!sentences.has(key)) sentences.set(key, { how, again, work, to: new Map() });
		sentences.get(key)!.to.set(id, there.arg.title);
	}
	const rest = [...sentences.values()].map(({ how, again, work, to }) => {
		const count = to.size;
		const opens = again ? how : `${count > 1 ? "Further arguments" : "A further argument"} for ${how}`;
		const links = [...to].map(([id, title], i) => ({ id, title, before: i === 0 ? opens : `${i === count - 1 ? " and " : ", "}${again}` }));
		const where = work && `, ${count > 2 ? "all " : count > 1 ? "both " : ""}${work}`;
		return { links, end: where ? `${where}.` : /[?!]$/.test(links.at(-1)!.title) ? "" : ".", central: false };
	});
	return [...central, ...rest];
}

// Numbers the references of the page of a work from 1, in the order the page
// first names them. With "page", the numbers lead to the references on that
// page: an example shown elsewhere keeps the numbers of the page of its work.
export type Numbers = Map<string, number> & { page?: string };
export const number = (refs: string[], page?: string): Numbers => Object.assign(new Map([...new Set(refs)].map((ref, i) => [ref, i + 1])), { page });
export const numbersOf = (topic: Topic, page?: string): Numbers => number(saysAll(topic).flatMap((item) => ("text" in item ? marks(item.text) : item.refs)), page);

// The works behind the references of one page, by author. A work that was not
// read brings the works through which it is known.
export function worksOf(topic: Topic, numbers: Numbers): Source[] {
	const ids = new Set([...numbers.keys()].map((ref) => split(ref)[0]));
	for (const id of [...ids]) for (const via of source(topic, id).via ?? []) ids.add(via);
	return [...ids].map((id) => source(topic, id)).sort((a, b) => shortName(a).localeCompare(shortName(b)));
}
export const shortName = (work: Source) => work.short ?? work.author;
// The place on the page of a reference.
export const anchor = (ref: string) => `ref-${ref.replace(":", "-")}`;

// What a Creative Commons licence allows: the words on kinds of copy that did
// not exist when the licence was written, and the clause on changed versions,
// if the licence allows changed versions to be shared without conditions on
// the licence of the result. Up to version 3.0 the words end in "devised".
// The version of a country has words of its own.
export function terms(licence: string) {
	if (licence === "CC BY-NC-SA 2.5 AR")
		return {
			words: "en todos los medios y formatos ahora conocidos o a inventarse",
			section: "section 3",
			changes: "",
			url: "https://creativecommons.org/licenses/by-nc-sa/2.5/ar/legalcode",
			versions: "of the version for Argentina; in English “in all media and formats now known or to be invented”",
		};
	const [, code, version] = licence.match(/^CC ([A-Z-]+)(?: (\d\.\d))?$/) ?? [];
	if (!code || (version && version !== "3.0" && version !== "4.0")) throw new Error(`the words of the licence "${licence}" are not known`);
	const four = version === "4.0";
	return {
		words: `in all media and formats whether now known or hereafter ${four ? "created" : "devised"}`,
		section: four ? "section 2(a)(4)" : "section 3",
		changes: /ND|SA/.test(code) ? "" : four ? "section 2(a)(1)(B)" : "section 3(b)",
		url: `https://creativecommons.org/licenses/${code.toLowerCase()}/${version ?? "3.0"}/legalcode.en`,
		versions: version ? "" : "in the versions up to 3.0; in version 4.0 the last word is “created”",
	};
}

export function date(iso: string): string {
	const months = "January February March April May June July August September October November December".split(" ");
	const [y, m, d] = iso.split("-").map(Number);
	return `${d} ${months[m - 1]} ${y}`;
}
