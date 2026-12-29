// Every set of numbered steps of a work: the arguments, and their versions,
// objections and answers. A unit is named by the id of its argument, and an
// entry by the id and its label: "waits-for-ship", "crito-case > The label".

import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

// Each holds the written arguments in arguments/<work>/ and their translations in logic/<work>/.
const collections = ["plato", "survey"];
const works = collections.flatMap((collection) =>
	fs
		.readdirSync(path.resolve(collection, "arguments"))
		.filter((dir) => fs.existsSync(path.resolve(collection, "arguments", dir, "arguments.yaml")))
		.map((dir) => ({ dir, collection })),
);
export const dirs = works.map(({ dir }) => dir);
const inside = (kind) => (dir) => path.resolve(works.find((work) => work.dir === dir).collection, kind, dir);
export const written = inside("arguments");
export const logic = inside("logic");

export const plain = (text) =>
	text
		.replace(/\[\[[atd]:[^|\]]+\|([^\]]+)\]\]/g, "$1")
		.replace(/\s*\[\^[^\]]+\]/g, "")
		.replace(/\s+/g, " ")
		.trim();

export const read = (...parts) => {
	const file = path.join(...parts);
	return fs.existsSync(file) ? parse(fs.readFileSync(file, "utf8")) : undefined;
};

export const folder = (name) => dirs.find((dir) => dir === name || dir.replace(/^\d+-/, "") === name);

export function unitsOf(dir) {
	const units = new Map();
	const add = (name, of, more = {}) => {
		if (!of.steps) return;
		const steps = of.steps.map((step) => ({ ...step, text: plain(step.p ?? step.so), from: step.from ?? [] }));
		let key = name;
		for (let n = 2; units.has(key); n += 1) key = `${name} (${n})`;
		units.set(key, { ...more, steps });
	};
	for (const a of read(written(dir), "arguments.yaml")) {
		add(a.id, a, { speaker: a.speaker, title: a.title });
		const side = (kind, title) => (entry) => add(`${a.id} > ${plain(entry.label)}`, entry, { speaker: entry.by && plain(entry.by), title, kind });
		(a.versions ?? []).forEach(side("version", a.title));
		(a.objections ?? []).forEach(side("objection", a.title));
		for (const q of a.questions ?? []) q.answers.forEach(side("answer", plain(q.q)));
	}
	return units;
}
