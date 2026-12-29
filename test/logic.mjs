// Gives the solver of ./tools/logic/ arguments with planted faults, and
// fails when one is not found, or when a good argument is faulted.

import { close, examine } from "../tools/logic/solver.mjs";

const declare = ["p", "q", "r", "s"].map((name) => `(declare-const ${name} Bool) ; ${name}`).join("\n");
const argue = (premises, conclusion, truths = []) => ({
	declare,
	steps: [...premises.map((means) => ({ means, from: [] })), { means: conclusion, from: premises.map((_, i) => i + 1) }],
	truths: truths.map((means) => ({ says: means, means })),
});
const cases = [
	["a good argument", argue(["p", "(=> p q)"], "q"), []],
	["a good argument that needs a truth", argue(["p"], "q", ["(=> p q)"]), []],
	["a premise is missing", argue(["p", "r"], "q"), ["does not follow"]],
	["a premise too many", argue(["p", "(=> p q)", "r"], "q"), ["not needed"]],
	["two grounds, each enough", argue(["(and p q)", "(and p r)"], "p"), ["either is enough"]],
	["premises that cannot all be true", argue(["p", "(not p)"], "q"), ["contradictory"]],
	["the conclusion repeats a premise", argue(["p"], "p"), ["says the same"]],
	["the conclusion is always true", argue(["p"], "(or q (not q))"), ["empty"]],
	["a truth that does nothing", argue(["p", "(=> p q)"], "q", ["(=> r s)"]), ["truth not needed"]],
	["a formula with a mistake", argue(["(and p", "q"], "q"), ["unreadable"]],
	["a word nobody declared", argue(["p", "unknown"], "q"), ["unreadable"]],
];
let problems = 0;
for (const [name, argument, expected] of cases) {
	const found = (await examine(argument)).map((f) => f.fault);
	if (found.join() === expected.join()) continue;
	problems += 1;
	console.log(`${name}: expected ${expected.join() || "nothing"}, found ${found.join() || "nothing"}`);
}
console.log(problems ? `${problems} problems` : `no problems in ${cases.length} cases`);
close();
process.exit(problems ? 1 : 0);
