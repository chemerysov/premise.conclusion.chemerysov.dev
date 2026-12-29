// Long walks of the pointer through the chart, from box to box without leaving it, begun at a few places of a work. Each
// step goes to one of the boxes close to the last one, the entries that have just come in among them. Where a box stands
// depends only on what is selected and on where the pointer found its box, so a few places are enough: every place with
// every box is laid out by test/layout.mjs, which needs no browser. Fails when boxes touch or leave the window, when a
// statement has moved away from what it rests on, when boxes of anything but the one thing selected are open, when the
// box that the pointer came to has moved, or when the chart does not return once the pointer has left.
// Usage: node ./test/hover.mjs [chromium|webkit|firefox] [crito|apology|euthyphro|phaedo|limitations] [width] [height]

import { chromium, firefox, webkit } from "playwright";
import { pageOf, serve } from "./serve.mjs";

const [name = "chromium", work = "crito", width = 1440, height = 900] = process.argv.slice(2);
const pages = 2;
const starts = 8;
const steps = 30;
const { server, origin } = await serve();
const browser = await { chromium, firefox, webkit }[name].launch();
const problems = [];
let visits = 0;
const reached = new Set();

// In the page: what is wrong with the chart as it stands, and what is open in it.
const look = () => {
	const cells = [...document.querySelectorAll(".scene .n")];
	const shown = cells.map((cell) => !cell.classList.contains("gone"));
	const rects = cells.map((cell, i) => shown[i] && cell.querySelector("rect").getBoundingClientRect());
	const wrong = [];
	const bar = document.querySelector(".top").getBoundingClientRect().bottom;
	const kids = new Map();
	const columns = new Map();
	rects.forEach((rect, i) => {
		if (!rect) return;
		if (rect.top < bar || rect.bottom > innerHeight || rect.right > innerWidth) wrong.push("a box stands outside the window");
		const parent = +cells[i].dataset.p;
		if (parent >= 0) kids.set(parent, [...(kids.get(parent) ?? []), rect]);
		const middle = Math.round((rect.left + rect.width / 2) / 4);
		columns.set(middle, [...(columns.get(middle) ?? []), rect]);
	});
	for (const list of columns.values()) {
		list.sort((a, b) => a.top - b.top);
		if (list.some((rect, i) => i && rect.top < list[i - 1].bottom + 1)) wrong.push("two boxes touch");
	}
	const middle = (rect) => rect.top + rect.height / 2;
	for (const [parent, list] of kids) {
		const at = middle(rects[parent]);
		if (at < Math.min(...list.map(middle)) - 1.5 || at > Math.max(...list.map(middle)) + 1.5) wrong.push("a statement stands above or below everything it rests on");
	}
	const open = [...new Set(cells.filter((cell, i) => shown[i] && (cell.classList.contains("leaf") || cell.classList.contains("other"))).map((cell) => cell.dataset.own.split("~")[0]))];
	return { wrong: [...new Set(wrong)], open, boxes: rects.map((rect) => rect && [Math.round(rect.left), Math.round(rect.top)]) };
};

async function read(part) {
	const page = await (await browser.newContext({ viewport: { width: +width, height: +height } })).newPage();
	page.on("pageerror", (error) => problems.push(`${error}`));
	await page.goto(`${origin}${pageOf(work)}`);
	await page.addStyleTag({ content: ".scene, .scene *, .peek { transition: none !important; }" });
	await page.waitForTimeout(500);
	const frames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
	const check = async (where, most = 1) => {
		const state = await page.evaluate(look);
		for (const line of state.wrong) problems.push(`${where}: ${line}`);
		if (state.open.length > most) problems.push(`${where}: ${state.open.join(" and ")} stand open at once`);
		return state;
	};
	const forms = await page.evaluate(() => [...document.querySelectorAll("[data-reads]")].map((entry) => entry.dataset.reads));
	for (let start = part; start < starts; start += pages) {
		const i = Math.floor(((start + 0.5) * forms.length) / starts);
		await page.mouse.move(300, 500);
		await page.evaluate((i) => {
			const entry = document.querySelectorAll("[data-reads]")[i];
			// Scrolling closes what the pointer has opened, and a busy browser reports it late: the pointer waits for the report.
			const told = new Promise((resolve) => (addEventListener("scroll", resolve, { once: true }), setTimeout(resolve, 2000)));
			scrollTo(0, scrollY + entry.getBoundingClientRect().top - innerHeight * (entry.classList.contains("side") ? 0.5 : 0.66) + 6);
			return told;
		}, i);
		await frames();
		const before = await check(`reading ${forms[i]}`);
		// The same walks in every run.
		let seed = start + 1;
		const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
		let spot = null;
		for (let step = 0; step < steps; step++) {
			const boxes = await page.evaluate(() =>
				[...document.querySelectorAll(".scene .n")].flatMap((cell, i) => {
					if (cell.classList.contains("gone")) return [];
					const rect = cell.querySelector("rect").getBoundingClientRect();
					return { i, show: cell.dataset.show, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
				}),
			);
			// Every fifth step goes anywhere in the chart, the others to one of the eight nearest boxes of something else.
			const from = spot;
			const next = boxes.filter((box) => box.show !== from?.show);
			if (from && step % 5) next.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y)).splice(8);
			spot = next[Math.floor(random() * next.length)];
			const where = `reading ${forms[i]}, step ${step + 1}, from ${from?.show ?? "the text"} to ${spot.show}`;
			// In one step: on a busy machine a stop on the way is long enough to open the box that it falls on.
			await page.mouse.move(spot.x, spot.y);
			// The box is selected after a moment on it, later on a busy machine.
			await page.waitForFunction((show) => [...document.querySelectorAll(".scene .here")].some((cell) => cell.dataset.show === show) && document.querySelector(".peek.shown")?.dataset.key === show, spot.show, { timeout: 10000 }).catch(() => problems.push(`${where}: nothing was selected`));
			await frames();
			visits++;
			reached.add(spot.show);
			const state = await check(where);
			if (state.open.some((owner) => owner !== spot.show.split("~")[0])) problems.push(`${where}: ${state.open.join()} stands open`);
			const under = await page.evaluate(({ x, y }) => [...document.querySelectorAll(".scene .n")].indexOf(document.elementFromPoint(x, y)?.closest(".n")), spot);
			if (under !== spot.i) problems.push(`${where}: the box moved from under the pointer`);
		}
		await page.mouse.move(300, 500);
		await frames();
		const after = await check(`reading ${forms[i]}, after the walk`);
		if (JSON.stringify(after.boxes) !== JSON.stringify(before.boxes)) problems.push(`reading ${forms[i]}: the chart did not return after the pointer had left`);
	}
	await page.close();
}
await Promise.all(Array.from({ length: pages }, (_, part) => read(part)));

await browser.close();
server.close();
console.log(`${name}, ${work}, ${width} by ${height}: ${starts} walks, ${visits} steps of the pointer, ${reached.size} arguments and entries`);
console.log(problems.length ? `${problems.length} problems\n${problems.slice(0, 20).join("\n")}` : "no problems");
process.exit(problems.length ? 1 : 0);
