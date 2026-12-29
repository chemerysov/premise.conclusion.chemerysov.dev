// Asks Z3, a program that decides whether a conclusion follows from premises
// (https://github.com/Z3Prover/z3), about one translated argument.

import { init } from "z3-solver";

const { Z3, em } = await init();

// A limit on the work, not on the time, gives the same answer on every computer.
const limits = "(set-option :rlimit 4000000)\n";

// The library lays the text of a question on a piece of memory that is free
// again before the solver, which runs in a thread of its own, has read it all:
// on a busy computer a question arrived damaged now and then. So the text
// stands in a place of its own, which only the next question writes to.
const room = 2 ** 20;
const place = em._malloc(room);
const memory = em.HEAPU8.subarray(place, place + room);

function ask(script) {
	const text = new TextEncoder().encode(`${limits}${script}\0`);
	if (text.length > room) throw new Error("a translated argument is too long for the solver");
	memory.set(text);
	const config = Z3.mk_config();
	const context = Z3.mk_context(config);
	Z3.del_config(config);
	return em
		.async_call(em._async_Z3_eval_smtlib2_string, context, place)
		.then((answer) => answer.trim())
		.catch((error) => `(error "${error.message}")`)
		.finally(() => Z3.del_context(context));
}

export const close = () => em.PThread.terminateAllThreads();

const assert = (formula) => `(assert ${formula})\n`;
const not = (formula) => `(not ${formula})`;

// What can be wrong with a translated argument, as { step, fault, detail }.
export async function examine({ declare, steps, truths = [] }, onlyRead) {
	const found = [];
	const words = truths.map((truth) => truth.means);

	// The formulas can be read at all.
	const parts = [["the words", ""], ...steps.map((step, i) => [`step ${i + 1}`, assert(step.means)]), ...words.map((means, i) => [`truth ${i + 1}`, assert(means)])];
	for (const [name, formula] of parts) {
		const answer = await ask(`${declare}\n${formula}`);
		if (answer.includes("error")) found.push({ fault: "unreadable", detail: `${name}: ${answer.split("\n")[0]}` });
	}
	if (found.length || onlyRead) return found;

	const sat = async (formulas) => (await ask(`${declare}\n${formulas.map(assert).join("")}(check-sat)`)).split("\n").at(-1);
	const follows = async (premises, conclusion) => (await sat([...words, ...premises, not(conclusion)])) === "unsat";
	const means = (n) => steps[n - 1].means;

	const useful = new Set();
	for (const [i, step] of steps.entries()) {
		if (!step.from.length) continue;
		const n = i + 1;
		const from = step.from;
		const add = (fault, detail) => found.push({ step: n, fault, detail });
		if ((await sat([...words, ...from.map(means)])) === "unsat") {
			add("contradictory", "the steps it is drawn from cannot all be true");
			continue;
		}
		const verdict = await sat([...words, ...from.map(means), not(step.means)]);
		if (verdict !== "unsat") {
			add("does not follow", verdict === "sat" ? "all steps it is drawn from can be true and it can be false" : "Z3 finds no proof");
			continue;
		}
		if (await follows([], step.means)) {
			add("empty", "true whatever the premises say");
			continue;
		}
		// The smallest sets of steps that are enough.
		const enough = [];
		const sets = Array.from({ length: 2 ** from.length - 1 }, (_, bits) => from.filter((_, k) => (bits + 1) & (1 << k))).sort((a, b) => a.length - b.length);
		for (const set of sets) {
			if (enough.some((smaller) => smaller.every((k) => set.includes(k)))) continue;
			if (await follows(set.map(means), step.means)) enough.push(set);
		}
		const unused = from.filter((k) => !enough.some((set) => set.includes(k)));
		for (const k of unused) add("not needed", `step ${k}`);
		if (!unused.length && enough.length > 1) add("either is enough", enough.map((set) => set.join(" and ")).join(", or "));
		for (const [k] of enough.filter((set) => set.length === 1)) {
			if (await follows([step.means], means(k))) add("says the same", `as step ${k}`);
		}
		for (const [t] of words.entries()) {
			const rest = words.filter((_, k) => k !== t);
			if ((await sat([...rest, ...from.map(means), not(step.means)])) !== "unsat") useful.add(t);
		}
	}
	const proved = steps.every((_, i) => !found.some((f) => f.step === i + 1 && ["does not follow", "contradictory"].includes(f.fault)));
	if (proved) for (const [t, truth] of truths.entries()) if (!useful.has(t)) found.push({ fault: "truth not needed", detail: truth.says });
	return found;
}
