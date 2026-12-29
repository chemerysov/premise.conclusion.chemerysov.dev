// Lays the chart out for everything that can be read together with every box that the pointer can come to from there, in
// every state of the chart, and then for long walks of the pointer from box to box. Fails when boxes touch or leave the
// room, when the lines of two statements lie over each other, when a statement stands above or below everything it rests
// on or all the steps of its own form, when the box that the pointer came to does not stay where it was or is gone, or when
// the trees do not follow the text down the left column, then down the middle one and the last.
// It needs a build and no browser, and takes some seconds.
// Usage: node ./test/layout.mjs [crito|apology|euthyphro|phaedo|limitations]

import fs from "node:fs";
import vm from "node:vm";
import { pageOf } from "./serve.mjs";

const chartLayout = vm.runInThisContext(`${fs.readFileSync("./src/lib/layout.js", "utf8")};chartLayout`);
const problems = new Map();
const note = (kind, where) => problems.set(kind, [...(problems.get(kind) ?? []), where]);

// The boxes and the states of the chart of a built page.
function chart(file) {
	const page = fs.readFileSync(file, "utf8");
	const svg = page.slice(page.indexOf('<svg class="boxes"'), page.indexOf('class="scene-data"'));
	const cells = svg.split('<g class="n').slice(1).map((text) => {
		const tag = text.slice(0, text.indexOf(">"));
		const names = tag.slice(0, tag.indexOf('"')).split(" ");
		const value = (name) => tag.match(new RegExp(`data-${name}="([^"]*)"`))?.[1];
		return { parent: +value("p"), part: value("part") ?? null, show: value("show"), own: value("own") ?? "", leaf: names.includes("leaf"), other: names.includes("other") };
	});
	const data = JSON.parse(page.match(/class="scene-data">(.*?)<\/script>/s)[1]);
	data.steps[3].at = cells.map((cell) => (cell.leaf ? 0 : 1));
	// Every argument once, in the order of the text: the place where the section of its own begins.
	const text = page.slice(page.indexOf('class="split"'));
	return { cells, data, place: (id) => text.indexOf(`<div class="arg-body" data-arg="${id}"`) };
}

for (const work of process.argv[2] ? [process.argv[2]] : ["crito", "apology", "euthyphro", "phaedo", "limitations"]) {
	const { cells, data, place } = chart(`./dist${pageOf(work)}index.html`);
	const [W, H, across] = data.shape;
	const layout = chartLayout(cells, data, true);
	const near = 0.02;
	const states = [[3, true], ...(work === "crito" ? [0, 1, 2, 3].map((state) => [state, false]) : [])];
	let tried = 0;
	let furthest = 0;
	const rest = layout.still(3, true);
	const tops = cells.map((cell, i) => ({ ...cell, at: rest[i] })).filter((cell) => cell.parent < 0).sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
	tops.forEach((top, i) => {
		if (place(top.show) < 0) note("a tree of the chart is not found in the text", `${work} ${top.show}`);
		// The questions of a survey stand among its arguments in the text and have the last column to themselves.
		if (i && !(work === "limitations" && top.part !== tops[i - 1].part && top.part === "right") && place(top.show) < place(tops[i - 1].show)) note("a tree stands before one that comes earlier in the text", `${work} ${top.show}`);
	});

	const look = (at, state, bare, where) => {
		tried++;
		const [top, foot] = layout.span(state, bare);
		const columns = new Map();
		const lines = new Map();
		const steps = new Map();
		at.forEach((place, i) => {
			if (!place) return;
			columns.set(place[0], [...(columns.get(place[0]) ?? []), place[1]]);
			if (place[1] < top - near || place[1] + H > foot + near) note("a box stands outside the room of the chart", where);
			const up = layout.above(state, i);
			if (up >= 0) lines.set(up, [...(lines.get(up) ?? []), place[1]]);
			if (up >= 0 && (cells[up].other || !cells[i].other)) steps.set(up, [...(steps.get(up) ?? []), place[1]]);
		});
		// A box that has come in with nothing under it stands directly below the one before it under the same statement.
		const rest = layout.still(state, bare);
		const before = new Map();
		at.forEach((place, i) => {
			const up = place ? layout.above(state, i) : -1;
			if (up < 0) return;
			const last = before.get(up);
			before.set(up, i);
			if (last === undefined || rest[i] || lines.has(i)) return;
			if (place[1] - at[last][1] > H + 0.55) note("a premise that has come in stands apart from the one before it", `${where} (by ${(place[1] - at[last][1]).toFixed(1)})`);
		});
		for (const list of columns.values()) {
			list.sort((a, b) => a - b);
			if (list.some((y, i) => i && y - list[i - 1] < H + 0.45)) note("two boxes touch", where);
		}
		const runs = new Map();
		for (const [up, list] of lines) {
			const [x, y] = at[up];
			const [first, last] = [Math.min(...list), Math.max(...list)];
			if (y < first - near || y > last + near) note("a statement stands above or below everything it rests on", where);
			const own = steps.get(up) ?? list;
			if (y < Math.min(...own) - near || y > Math.max(...own) + near) note("a statement stands above or below all the steps of its own form", where);
			runs.set(x, [...(runs.get(x) ?? []), [Math.min(first, y), Math.max(last, y)]]);
		}
		for (const list of runs.values()) {
			list.sort((a, b) => a[0] - b[0]);
			if (list.some((run, i) => i && run[0] < list[i - 1][1] + 0.5)) note("the lines of two statements lie over each other", where);
		}
	};
	// The pointer comes to a box where the box stands in one layout, and the next layout is made around it.
	const come = (at, i, state, bare, where) => {
		const next = layout.lay(state, bare, cells[i].show, { i, y: at[i][1] });
		look(next, state, bare, where);
		if (!next[i]) {
			note("the box that the pointer came to is gone", where);
			return next;
		}
		const by = Math.abs(next[i][1] - at[i][1]);
		furthest = Math.max(furthest, by);
		if (by > 0.1) note("the box that the pointer came to moved from under it", `${where} (by ${by.toFixed(1)})`);
		return next;
	};

	for (const [state, bare] of states) {
		const name = `${work}, ${bare ? "beside the text" : `screen ${state + 1}`}`;
		// On the screens nothing is read, so the pointer comes from the chart at rest. Beside the text, from every argument and entry.
		for (const read of bare ? ["", ...layout.forms] : [""]) {
			const at = layout.lay(state, bare, read, null);
			look(at, state, bare, `${name}, reading ${read || "nothing"}`);
			at.forEach((place, i) => place && come(at, i, state, bare, `${name}, reading ${read || "nothing"}, pointer on ${cells[i].show}`));
		}
		// Walks of forty boxes, each time to a box close to the last one, as a pointer goes. The same walks in every run.
		let seed = 1;
		const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
		for (let walk = 0; walk < 60; walk++) {
			let at = layout.still(state, bare);
			let i = -1;
			for (let step = 0; step < 40; step++) {
				const open = at.map((place, n) => (place && n !== i ? n : -1)).filter((n) => n >= 0);
				if (i >= 0) open.sort((a, b) => Math.hypot((at[a][0] - at[i][0]) / (W + across), at[a][1] - at[i][1]) - Math.hypot((at[b][0] - at[i][0]) / (W + across), at[b][1] - at[i][1]));
				i = open[Math.floor(random() * (i < 0 ? open.length : Math.min(8, open.length)))];
				at = come(at, i, state, bare, `${name}, walk ${walk + 1}, step ${step + 1}, pointer on ${cells[i].show}`);
			}
		}
	}
	console.log(`${work}: ${tried} layouts; the box under the pointer moved by ${furthest.toFixed(2)} of its height at most`);
}

for (const [kind, where] of problems) console.log(`${kind}: ${where.length} times\n  ${where.slice(0, 5).join("\n  ")}`);
console.log(problems.size ? "" : "no problems");
process.exit(problems.size ? 1 : 0);
