// Checks the rules of length and wording for the written arguments that a
// program can check: every step short, no argument with more than
// four premises, no note longer than a note should be, no dash used as
// punctuation, no sentence that opens with a word pointing back at something
// unnamed, and no "those countries" in place of the countries. Links, sources
// and whether every conclusion names its steps are checked by the build.

import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { dirs, written } from "./logic/units.mjs";

const plain = (text) => text.replace(/\[\[[atd]:[^|\]]+\|([^\]]+)\]\]/g, "$1").replace(/\s*\[\^[^\]]+\]/g, "").replace(/\s+/g, " ").trim();
const words = (text) => plain(text).split(" ").length;
const vague = /(^|[.:;?!] )(This|These|Those|It|They|That|He|She|Its|Their|His|Her) /;
// "those countries", "these arguments": the thing is spelled out instead.
const pointing = /\b(this|these|those|such) (argument|case|claim|country|countries|passage|person|persons|point|principle|principles|question|reading|reason|reasons|rule|scholar|scholars|step|steps|view|views|work|works|word|words)\b/i;
let problems = 0;
const say = (line) => {
	problems += 1;
	console.log(line);
};

for (const dir of dirs) {
	const parts = (name) => parse(fs.readFileSync(path.join(written(dir), name), "utf8"));
	const list = parts("arguments.yaml");
	let steps = 0;
	let notes = 0;
	const note = (items, where) => {
		for (const item of items ?? []) {
			notes += 1;
			if (words(item.label) > 8) say(`${dir} ${where}: the label "${item.label}" has more than eight words`);
			if (words(item.text) > 90) say(`${dir} ${where}, note "${item.label}": ${words(item.text)} words`);
		}
	};
	const look = (items, where) => {
		if (!items) return;
		if (items.filter((s) => s.p).length > 4) say(`${dir} ${where}: more than four premises`);
		for (const [i, step] of items.entries()) {
			steps += 1;
			const text = step.p ?? step.so;
			if (words(text) >= 25) say(`${dir} ${where}, step ${i + 1}: ${words(text)} words`);
			note(step.notes, `${where}, step ${i + 1}`);
		}
	};
	for (const a of list) {
		look(a.steps, a.id);
		note(a.notes, a.id);
		const sides = [...(a.versions ?? []), ...(a.objections ?? []), ...(a.questions ?? []).flatMap((q) => q.answers)];
		for (const side of sides) {
			look(side.steps, `${a.id} "${side.label}"`);
			note(side.notes, `${a.id} "${side.label}"`);
		}
	}
	const prose = (value, where) => {
		if (typeof value === "string") {
			const text = plain(value);
			if (/—| – | - /.test(text)) say(`${dir}/${where}: dash used as punctuation in "${text.slice(0, 60)}"`);
			const found = text.match(vague);
			if (found) say(`${dir}/${where}: a sentence opens with "${found[2]}", which names nothing, in "${text.slice(0, 70)}"`);
			const points = text.match(pointing);
			if (points) say(`${dir}/${where}: "${points[0]}" points back instead of naming the thing, in "${text.slice(Math.max(0, points.index - 40), points.index + 40)}"`);
		} else if (value && typeof value === "object") {
			for (const [key, inner] of Object.entries(value)) if (key !== "quote" && key !== "match") prose(inner, where);
		}
	};
	// A section named like one of its arguments would say nothing new.
	const titles = parts("topic.yaml").parts.flatMap((part) => [part.title, ...part.sections.map((section) => section.title)]);
	for (const a of list) if (titles.includes(a.title)) say(`${dir} ${a.id}: a section has the same title`);
	for (const name of ["topic.yaml", "transitions.yaml", "arguments.yaml", "terms.yaml", "references.yaml"]) {
		prose(parts(name), name);
	}
	const references = Object.entries(parts("references.yaml")).flatMap(([work, items]) => Object.entries(items).map(([key, item]) => [`${work}:${key}`, item]));
	for (const [name, item] of references) if (words(item.says ?? item.quote) > 90) say(`${dir} reference ${name}: more than 90 words`);
	console.log(`${dir}: ${list.length} arguments, ${steps} steps, ${notes} notes, ${references.length} references`);
}
console.log(problems ? `${problems} problems` : "no problems");
process.exit(problems ? 1 : 0);
