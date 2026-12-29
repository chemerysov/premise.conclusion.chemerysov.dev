// Writes out every faulted argument with its steps, so that it can be repaired.
//
//   node ./tools/logic.mjs crito > report.txt
//   node ./tools/logic/show.mjs crito report.txt [--formulas]
//
// Lines of the report that belong to no argument, such as the links, come last.

import fs from "node:fs";
import { folder, logic, read, unitsOf } from "./units.mjs";

const [work, report, formulas] = process.argv.slice(2);
const dir = folder(work);
const translations = { first: read(logic(dir), "first.yaml"), second: read(logic(dir), "second.yaml") };
const units = unitsOf(dir);
const faults = new Map([...units.keys()].map((key) => [key, []]));
const others = [];

for (const line of fs.readFileSync(report, "utf8").split("\n")) {
	const [, which, key, step, fault] = line.match(new RegExp(`^${dir} (first|second): (.*?)(?:, step (\\d+))?: ([a-z ]+ \\(.*\\))$`)) ?? [];
	if (units.has(key)) faults.get(key).push({ which, step, fault });
	else if (line.trim()) others.push(line);
}

for (const [key, found] of faults) {
	if (!found.length) continue;
	console.log(`\n## ${key}`);
	const from = [...new Set(found.map((f) => f.which))];
	for (const [i, step] of units.get(key).steps.entries()) {
		console.log(`  ${i + 1}. ${step.so ? `=> [${step.from}] ` : ""}${step.text}`);
		if (formulas) for (const which of from) console.log(`       ${which}: ${String(translations[which][key].steps[i].means).replace(/\s+/g, " ")}`);
	}
	if (formulas) for (const which of from) for (const { says } of translations[which][key].truths ?? []) console.log(`       ${which} adds: ${says}`);
	for (const { which, step, fault } of found) console.log(`  !! ${which}: ${step ? `step ${step} ` : ""}${fault}`);
}
console.log(`\n${others.join("\n")}`);
