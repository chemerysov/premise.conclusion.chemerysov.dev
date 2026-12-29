// Gives arguments out to be translated into logic, and takes them back.
//
//   node ./tools/logic/translations.mjs ask crito first ./folder 6
//       writes the arguments that "first" has no current translation of into
//       at most six files in the folder, ready to be filled in (translate.md)
//   node ./tools/logic/translations.mjs take crito first ./folder/*.yaml
//       puts the translations into logic/<work>/first.yaml
//
// The order "all" in place of "ask" gives out every argument again. Which
// sentence is the conclusion is left out, so that nobody is led to make it follow.

import fs from "node:fs";
import path from "node:path";
import { stringify } from "yaml";
import { folder, logic, plain, read, unitsOf } from "./units.mjs";

const [order, work, which, ...rest] = process.argv.slice(2);
const dir = folder(work);
if (!dir || !["first", "second"].includes(which)) throw new Error("name a work, and first or second");
const units = unitsOf(dir);
const file = path.join(logic(dir), `${which}.yaml`);
const stored = read(file) ?? {};
const current = (key, translation) => {
	const steps = units.get(key)?.steps;
	return steps?.length === translation?.steps?.length && steps.every((step, i) => plain(translation.steps[i].says) === step.text);
};
const write = (to, value) => fs.writeFileSync(to, stringify(value, { lineWidth: 0 }));

if (order === "take") {
	for (const from of rest) {
		for (const [key, { declare, steps, truths }] of Object.entries(read(from))) {
			if (current(key, { steps })) stored[key] = { declare, steps, ...(truths?.length ? { truths } : {}) };
			else console.log(`${key} is left out: its words are not those of the site`);
		}
	}
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const kept = [...units.keys()].filter((key) => current(key, stored[key]));
	write(file, Object.fromEntries(kept.map((key) => [key, stored[key]])));
	console.log(`${which}: ${kept.length} of ${units.size} arguments translated`);
} else {
	const [to, parts = 1] = rest;
	const open = [...units].filter(([key]) => order === "all" || !current(key, stored[key]));
	const size = Math.ceil(open.length / parts);
	fs.mkdirSync(to, { recursive: true });
	for (let n = 0; n * size < open.length; n += 1) {
		const list = open.slice(n * size, (n + 1) * size).map(([key, unit]) => {
			const about = `${unit.title}${unit.speaker ? `. Speaker: ${unit.speaker}` : ""}`;
			return [key, { about, declare: "", steps: unit.steps.map((step) => ({ says: step.text, means: "" })), truths: [] }];
		});
		write(path.join(to, `${which}-${n + 1}.yaml`), Object.fromEntries(list));
	}
	console.log(`${open.length} arguments to translate`);
}
