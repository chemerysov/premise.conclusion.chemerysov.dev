// Checks whether the conclusions follow, and whether every premise is needed.
//
//   node ./tools/logic.mjs                    every work that has translations
//   node ./tools/logic.mjs crito              one work
//   node ./tools/logic.mjs crito waits        the arguments whose name begins so
//   node ./tools/logic.mjs crito --file x.yaml   translations that are not stored yet
//
// Every argument is translated into logic twice, by two translators who do not
// see each other's work: logic/<work>/first.yaml and second.yaml, in ./plato/
// and ./survey/. Z3
// decides from each. A translation repeats the words of every step, so that a
// step reworded on the site has to be translated again. exceptions.yaml names
// the faults that stay on purpose, each with its reason, and links.yaml the
// premises worded differently from the conclusion they rest on. How a
// translation is written stands in ./tools/logic/translate.md.

import fs from "node:fs";
import path from "node:path";
import { dirs as works, folder, logic, plain, read, unitsOf } from "./logic/units.mjs";
import { close, examine } from "./logic/solver.mjs";

const args = process.argv.slice(2);
const onlyRead = args.includes("--only-read") && args.splice(args.indexOf("--only-read"), 1);
const at = args.indexOf("--file");
const file = at < 0 ? undefined : args.splice(at, 2)[1];
const [work, begins = ""] = args;
const dirs = work ? [folder(work)] : works.filter((dir) => fs.existsSync(logic(dir)));
if (dirs.includes(undefined)) throw new Error(`there is no work "${work}"`);

let problems = 0;
const say = (line) => {
	problems += 1;
	console.log(line);
};

// Why a translation is not one of the argument as it stands, or nothing.
function stale(unit, translation) {
	if (!translation) return "is not translated";
	const steps = translation.steps ?? [];
	if (steps.length !== unit.steps.length) return `has ${unit.steps.length} steps and its translation ${steps.length}`;
	const changed = unit.steps.findIndex((step, i) => plain(steps[i].says ?? "") !== step.text);
	if (changed >= 0) return `is translated from an older wording of step ${changed + 1}`;
	const bare = (translation.declare ?? "").split("\n").find((line) => line.trim().startsWith("(") && !line.includes(";"));
	if (bare) return `has a translation that does not explain "${bare.trim()}"`;
}

for (const dir of dirs) {
	const units = unitsOf(dir);
	const exceptions = read(logic(dir), "exceptions.yaml") ?? {};
	const names = file ? [file] : ["first.yaml", "second.yaml"].map((name) => path.join(logic(dir), name));
	const used = new Set();
	let checked = 0;
	for (const name of names) {
		const which = path.basename(name, ".yaml");
		const translations = read(name) ?? {};
		for (const key of Object.keys(translations)) if (!units.has(key)) say(`${dir} ${which}: "${key}" is no argument of the work`);
		for (const [key, unit] of units) {
			if (!key.startsWith(begins) || (file && !translations[key])) continue;
			const old = stale(unit, translations[key]);
			if (old) {
				say(`${dir} ${which}: ${key} ${old}`);
				continue;
			}
			checked += 1;
			const steps = unit.steps.map((step, i) => ({ from: step.from, means: String(translations[key].steps[i].means) }));
			for (const { step, fault, detail } of await examine({ ...translations[key], steps }, onlyRead)) {
				const allowed = (exceptions[key] ?? []).findIndex((e) => e.step === step && e.fault === fault && (!e.detail || e.detail === detail));
				if (allowed >= 0) used.add(`${key} ${allowed}`);
				else say(`${dir} ${which}: ${key}${step ? `, step ${step}` : ""}: ${fault} (${detail})`);
			}
		}
	}
	if (!file && !begins) {
		for (const [key, list] of Object.entries(exceptions)) {
			for (const [i, e] of list.entries()) {
				if (!e.because) say(`${dir} exceptions: ${key} gives no reason`);
				if (!used.has(`${key} ${i}`)) say(`${dir} exceptions: "${e.fault}" of ${key}, step ${e.step}, is no longer found`);
			}
		}
		links(dir, units);
	}
	console.log(`${dir}: ${checked} translations checked`);
}

// A premise that rests on another argument says what that argument concludes,
// at its end or on the way there.
function links(dir, units) {
	const approved = read(logic(dir), "links.yaml") ?? [];
	const seen = new Set();
	for (const [key, unit] of units) {
		for (const [i, step] of unit.steps.entries()) {
			if (!step.why) continue;
			const [other, id] = step.why.includes("/") ? step.why.split("/") : [dir, step.why];
			const concludes = unitsOf(folder(other)).get(id)?.steps.filter((s) => s.so).map((s) => s.text) ?? [];
			const conclusion = concludes.at(-1);
			if (!conclusion || concludes.includes(step.text)) continue;
			const known = approved.findIndex((l) => l.premise === step.text && l.conclusion === conclusion);
			if (known >= 0) seen.add(known);
			else say(`${dir} links: ${key}, step ${i + 1}, says "${step.text}", and ${step.why} concludes "${conclusion}"`);
		}
	}
	approved.forEach((l, i) => seen.has(i) || say(`${dir} links: "${l.premise}" is no longer a premise that differs from its conclusion`));
}

console.log(problems ? `${problems} problems` : "no problems");
close();
process.exit(problems ? 1 : 0);
