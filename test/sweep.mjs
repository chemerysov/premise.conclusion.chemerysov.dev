// Selects every box of the chart in turn, in the sheet of a narrow screen (a press) and beside the text (reading), and
// lists every selection in which two boxes lie over each other or stand closer than a quarter of a box. Then moves the
// pointer about the chart and checks that the chart holds still, and tries the titles over the columns of the landing page
// at several sizes of window.
// Usage: node ./test/sweep.mjs [chromium|webkit|firefox] [crito|apology|euthyphro|phaedo|limitations]
// The landing page, whose chart is that of the Crito, is tried with the Crito only.

import { chromium, firefox, webkit } from "playwright";
import { pageOf, serve } from "./serve.mjs";

const kinds = { chromium, firefox, webkit };
const name = process.argv[2] ?? "chromium";
const work = process.argv[3] ?? "crito";
// Arguments with many entries beside them, between which the pointer goes to and fro.
const owners = {
	crito: ["stayed-by-choice", "parents", "laws-voice", "persuade-or-obey", "only-justice", "agreed-before"],
	euthyphro: ["some-god-fails", "pious-not-god-dear", "not-pious-because-loved", "last-answer-fails", "euthyphro-case", "hidden-answer"],
	apology: ["atheism-contradiction", "riddle", "sign-silent", "wanted-acquittal", "law-and-obedience", "gadfly"],
	phaedo: ["soul-nearly-indissoluble", "soul-before-birth", "look-in-what-is-said", "practises-dying", "soul-imperishable", "absurd-to-fear"],
	limitations: ["fight", "must-follow", "read-for-arguments", "program-faithful", "shows-weak-point", "misrepresentation"],
}[work];
const { server, origin } = await serve();
const browser = await kinds[name].launch();
const problems = [];

// The boxes that are shown, and the pairs that touch.
const touching = () => {
	// The box as it is filled, without its outline: Firefox counts the outline in, and the outline of a selected box is thicker.
	const filled = (rect) => {
		const box = rect.getBBox();
		const to = rect.getScreenCTM();
		const left = box.x * to.a + to.e;
		const top = box.y * to.d + to.f;
		return { left, top, right: left + box.width * to.a, bottom: top + box.height * to.d, width: box.width * to.a, height: box.height * to.d };
	};
	const boxes = [...document.querySelectorAll(".scene .n:not(.gone)")].map((cell) => ({ own: cell.dataset.own || cell.dataset.show, rect: filled(cell.querySelector("rect")) }));
	const pairs = [];
	for (let a = 0; a < boxes.length; a++)
		for (let b = a + 1; b < boxes.length; b++) {
			const one = boxes[a].rect;
			const two = boxes[b].rect;
			const margin = Math.min(one.height, one.width) / 4;
			if (one.left < two.right + margin && two.left < one.right + margin && one.top < two.bottom + margin && two.top < one.bottom + margin) pairs.push(boxes[a].own + " / " + boxes[b].own);
		}
	return pairs;
};

for (const [size, viewport] of [
	["phone", { width: 390, height: 844 }],
	["computer", { width: 1440, height: 900 }],
]) {
	const page = await (await browser.newContext({ viewport })).newPage();
	page.on("pageerror", (error) => problems.push(`${size}: ${error}`));
	await page.goto(`${origin}${pageOf(work)}`);
	await page.addStyleTag({ content: ".scene, .scene *, .peek { transition: none !important; }" });
	await page.waitForTimeout(600);
	let done = 0;
	if (size === "phone") {
		await page.locator(".tab-chart").click();
		await page.waitForTimeout(300);
		const result = await page.evaluate(async (source) => {
			const touching = new Function("return (" + source + ")()");
			const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
			// A press in the middle of the box; whether the box is then the one selected.
			const press = async (cell) => {
				const rect = cell.querySelector("rect").getBoundingClientRect();
				cell.querySelector("rect").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }));
				await frame();
				if (![...document.querySelectorAll(".scene .here")].some((here) => here.dataset.show === cell.dataset.show)) missed.push(cell.dataset.show);
			};
			const missed = [];
			const bad = [];
			let count = 0;
			const mains = [...document.querySelectorAll(".scene .n:not(.other):not(.leaf)")].filter((cell) => !cell.classList.contains("gone"));
			for (const main of mains) {
				await press(main);
				count++;
				let pairs = touching();
				if (pairs.length) bad.push(main.dataset.show + ": " + pairs.slice(0, 3).join("; "));
				// The entries of the argument, each pressed in turn; the argument stays selected through them.
				const forms = [...new Set([...document.querySelectorAll(".scene .n.other:not(.gone)")].map((cell) => cell.dataset.show))];
				for (const form of forms) {
					const entry = [...document.querySelectorAll(".scene .n.other:not(.gone)")].find((cell) => cell.dataset.show === form);
					if (!entry) continue;
					await press(entry);
					count++;
					pairs = touching();
					if (pairs.length) bad.push(form + ": " + pairs.slice(0, 3).join("; "));
				}
			}
			return { bad, count, missed };
		}, touching.toString());
		done = result.count;
		if (result.missed.length) problems.push(`${size}: ${result.missed.length} presses selected nothing: ${result.missed.slice(0, 5).join(", ")}`);
		for (const line of result.bad) problems.push(`${size}, pressed ${line}`);
	} else {
		const result = await page.evaluate(async (source) => {
			const touching = new Function("return (" + source + ")()");
			const frames = async (n) => {
				for (let i = 0; i < n; i++) await new Promise((resolve) => requestAnimationFrame(() => resolve()));
			};
			const bad = [];
			const seen = new Set();
			for (const part of document.querySelectorAll("[data-reads]")) {
				const line = window.innerHeight * (part.classList.contains("side") ? 0.5 : 0.66);
				window.scrollTo(0, window.scrollY + part.getBoundingClientRect().top - line + 6);
				await frames(3);
				const read = [...new Set([...document.querySelectorAll(".scene .here")].map((cell) => cell.dataset.own))].join();
				if (seen.has(read)) continue;
				seen.add(read);
				const pairs = touching();
				if (pairs.length) bad.push(read + ": " + pairs.slice(0, 3).join("; "));
			}
			return { bad, count: seen.size };
		}, touching.toString());
		done = result.count;
		for (const line of result.bad) problems.push(`${size}, read ${line}`);
	}
	console.log(`${name}, ${size}: ${done} selections`);
	await page.close();
}

// The chart holds still. The pointer goes from box to box, and to and fro between the entries of an argument: the frame
// of the chart never changes, the box under the pointer stays under the pointer, and once the pointer has left, every
// box stands exactly where it stood at first, however many moves were made.
// A browser window on a laptop leaves less height than its screen has, so a lower window is tried as well.
for (const [width, height] of [
	[1440, 900],
	[1440, 760],
]) {
	const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
	page.on("pageerror", (error) => problems.push(`holding still: ${error}`));
	await page.goto(`${origin}${pageOf(work)}`);
	await page.addStyleTag({ content: ".scene, .scene *, .peek { transition: none !important; }" });
	await page.waitForTimeout(700);
	const places = () =>
		page.evaluate(() => ({
			view: document.querySelector(".scene .view").getAttribute("style"),
			boxes: [...document.querySelectorAll(".scene .n:not(.other):not(.leaf):not(.gone)")].map((cell) => {
				const rect = cell.querySelector("rect").getBoundingClientRect();
				return [cell.dataset.show, Math.round(rect.left * 2) / 2, Math.round(rect.top * 2) / 2];
			}),
		}));
	const rest = await places();
	const over = async (selector, n = 0) => {
		const box = await page.locator(selector).nth(n).boundingBox();
		if (!box) return null;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
		await page.waitForTimeout(260);
		// The box that the pointer came to is still the one under the pointer.
		// No box stands under the bar or below the foot of the window.
		outside += await page.evaluate(() => {
			const bar = document.querySelector(".top").getBoundingClientRect().bottom;
			return [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect()).filter((box) => box.top < bar || box.bottom > window.innerHeight).length;
		});
		return page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".n")?.dataset.show ?? null, [box.x + box.width / 2, box.y + box.height / 2]);
	};
	let outside = 0;
	const views = new Set([rest.view]);
	let slips = 0;
	let moves = 0;
	const missed = [];
	for (const owner of owners) {
		const main = `.scene .n[data-show="${owner}"]:not(.other):not(.leaf):not(.gone) rect`;
		const first = await over(main);
		if (first !== owner) slips++, missed.push(`${owner}: ${first}`);
		views.add((await places()).view);
		const entries = await page.evaluate((owner) => [...new Set([...document.querySelectorAll(".scene .n.other:not(.gone)")].filter((cell) => cell.dataset.own.split("~")[0] === owner).map((cell) => cell.dataset.show))], owner);
		// To and fro between neighbouring entries, and back to the argument.
		for (let turn = 0; turn < 5; turn++)
			for (const form of entries.slice(0, 3)) {
				const got = await over(`.scene .n.other[data-show="${form}"]:not(.gone) rect`);
				moves++;
				if (got !== form) slips++, missed.push(`${form}: ${got}`);
			}
		views.add((await places()).view);
	}
	// From box to box without a pause, across the whole chart: only the boxes of the argument under the pointer are in
	// the chart, never those of an argument that the pointer has passed or of the argument being read.
	const hops = await page.evaluate(() => [...document.querySelectorAll(".scene .n:not(.other):not(.leaf):not(.gone)")].map((cell) => cell.dataset.show));
	const standing = () => page.evaluate(() => [...new Set([...document.querySelectorAll(".scene .n.other:not(.gone), .scene .n.leaf:not(.gone)")].map((cell) => cell.dataset.own.split("~")[0]))]);
	await page.mouse.move(300, 500, { steps: 3 });
	await page.waitForTimeout(900);
	let most = 0;
	for (const show of hops.filter((_, i) => i % 3 === 0).slice(0, 18)) {
		await over(`.scene .n[data-show="${show}"]:not(.other):not(.leaf):not(.gone) rect`);
		moves++;
		most = Math.max(most, (await standing()).length);
	}
	if (most > 1) problems.push(`holding still, ${width} by ${height}: the boxes of ${most} arguments stand in the chart at once after the pointer went from box to box`);
	await page.mouse.move(300, 500, { steps: 3 });
	await page.waitForTimeout(900);
	const after = await places();
	views.add(after.view);
	const crept = after.boxes.filter(([show, x, y], i) => rest.boxes[i][0] !== show || Math.abs(rest.boxes[i][1] - x) > 0.5 || Math.abs(rest.boxes[i][2] - y) > 0.5).length;
	if (views.size > 1) problems.push(`holding still, ${width} by ${height}: the frame of the chart changed ${views.size - 1} times while the pointer moved`);
	if (crept || after.boxes.length !== rest.boxes.length) problems.push(`holding still, ${width} by ${height}: after ${moves} moves of the pointer, ${crept} of ${rest.boxes.length} boxes do not stand where they stood`);
	if (slips) problems.push(`holding still, ${width} by ${height}: ${slips} of ${moves + 6} times the box that the pointer came to was not under the pointer afterwards (${missed.slice(0, 4).join("; ")})`);
	if (outside) problems.push(`holding still, ${width} by ${height}: ${outside} times a box stood under the bar or below the foot of the window`);
	console.log(`${name}, holding still at ${width} by ${height}: ${moves} moves of the pointer`);
	if (height !== 900 || work !== "crito") {
		await page.close();
		continue;
	}
	// The large chart of the landing page: under the pointer, the boxes of an argument at the head or the foot of a column
	// keep clear of the titles and stay inside the room of the chart.
	await page.goto(origin + "/");
	await page.addStyleTag({ content: ".scene, .scene *, .peek { transition: none !important; }" });
	for (let screen = 0; screen < 4; screen++) {
		await page.evaluate((screen) => window.scrollTo(0, document.querySelectorAll(".screen")[screen].offsetTop), screen);
		await page.waitForTimeout(400);
		// Every argument of the screen in turn, with the pointer away in between: its boxes keep clear of the titles,
		// stay inside the room of the chart, and none comes in under the argument that is laid over the words.
		const shows = await page.evaluate(() => [...new Set([...document.querySelectorAll(".scene .n:not(.gone):not(.other):not(.leaf)")].map((cell) => cell.dataset.show))]);
		let hidden = 0;
		for (const show of shows) {
			await page.mouse.move(40, 760);
			await page.waitForTimeout(470);
			const spot = await page.evaluate((show) => {
				const rect = document.querySelector(`.scene .n[data-show="${show}"]:not(.gone):not(.other):not(.leaf) rect`);
				if (!rect) return null;
				const box = rect.getBoundingClientRect();
				return [box.left + box.width / 2, box.top + box.height / 2];
			}, show);
			if (!spot) continue;
			const [x, y] = spot;
			await page.mouse.move(x, y, { steps: 3 });
			await page.waitForTimeout(380);
			const out = await page.evaluate(() => {
				const scene = document.querySelector(".scene").getBoundingClientRect();
				const bar = document.querySelector(".top").getBoundingClientRect().bottom;
				const veil = document.querySelector(".peek.shown")?.getBoundingClientRect();
				const titles = [...document.querySelectorAll(".scene-title:not(.gauge):not(.gone)")].filter((title) => title.getClientRects().length).map((title) => {
					const range = document.createRange();
					range.selectNodeContents(title);
					return range.getBoundingClientRect();
				});
				const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
				return {
					titles: boxes.filter((box) => titles.some((title) => box.left < title.right && title.left < box.right && box.top < title.bottom && title.top < box.bottom)).length,
					room: boxes.filter((box) => box.top < bar || box.bottom > Math.min(scene.bottom, window.innerHeight)).length,
					veil: veil ? boxes.filter((box) => box.left < veil.right - 1 && box.right > veil.left).length : 0,
				};
			});
			hidden += out.veil;
			if (out.titles || out.room || out.veil) problems.push(`landing page, screen ${screen + 1}, pointer on ${show}: ${out.titles} boxes lie over a title, ${out.room} stand outside the room of the chart and ${out.veil} under the argument laid over the words`);
		}
		// From argument to argument without leaving the chart: only the premises of the argument under the pointer
		// stand open, those of the arguments passed have closed, and the box that the pointer came to stays under it.
		await page.mouse.move(40, 760);
		await page.waitForTimeout(470);
		let open = 0;
		let away = 0;
		let hops = 0;
		for (const show of shows.filter((_, i) => i % 2 === 0).slice(0, 16)) {
			const spot = await page.evaluate((show) => {
				const rect = document.querySelector(`.scene .n[data-show="${show}"]:not(.gone):not(.other):not(.leaf) rect`);
				if (!rect) return null;
				const box = rect.getBoundingClientRect();
				return [box.left + box.width / 2, box.top + box.height / 2];
			}, show);
			if (!spot) continue;
			// In one step: on a busy machine a stop on the way is long enough to open the box that it falls on, which
			// moves the next box away before the pointer arrives.
			await page.mouse.move(spot[0], spot[1]);
			await page.waitForTimeout(380);
			// A busy machine takes longer to select the box; what is still open after ten seconds stays open.
			await page.waitForFunction((show) => [...document.querySelectorAll(".scene .n.leaf:not(.gone)")].every((cell) => cell.dataset.own.split("~")[0] === show), show, { timeout: 10000 }).catch(() => {});
			hops++;
			const state = await page.evaluate(
				([x, y]) => ({
					under: document.elementFromPoint(x, y)?.closest(".n")?.dataset.show ?? null,
					owners: [...new Set([...document.querySelectorAll(".scene .n.leaf:not(.gone)")].map((cell) => cell.dataset.own.split("~")[0]))],
				}),
				spot,
			);
			if (state.under !== show) away++;
			if (state.owners.some((owner) => owner !== show)) open++;
		}
		if (open) problems.push(`landing page, screen ${screen + 1}: after ${open} of ${hops} moves from argument to argument the premises of an argument passed before still stand open`);
		// Each move down a column can set the next box lower, and after many in a row the room down to the foot of the
		// window is used up: the box then steps back to its own place once. More than once in a run is a fault.
		if (away > 1) problems.push(`landing page, screen ${screen + 1}: after ${away} of ${hops} moves from argument to argument the box that the pointer came to is not under the pointer`);
		console.log(`${name}, landing page, screen ${screen + 1}: ${shows.length} arguments under the pointer`);
		await page.mouse.move(200, 600);
		await page.waitForTimeout(600);
	}
	await page.close();
}

// The titles over the columns of the landing page, on each of its screens and at several sizes of window: no title lies
// over a box, and no two titles over each other.
let tried = 0;
for (const [width, height] of work !== "crito" ? [] : [[1152, 640], [1160, 900], [1200, 1000], [1280, 720], [1366, 768], [1440, 900], [1536, 864], [1680, 1050], [1920, 1080], [2560, 1300]]) {
	const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
	page.on("pageerror", (error) => problems.push(`${width} by ${height}: ${error}`));
	await page.goto(origin + "/");
	await page.addStyleTag({ content: ".scene, .scene *, .peek { transition: none !important; }" });
	await page.waitForTimeout(400);
	const screens = await page.locator(".screen").count();
	for (let screen = 0; screen < screens; screen++) {
		await page.evaluate((screen) => window.scrollTo(0, document.querySelectorAll(".screen")[screen].offsetTop), screen);
		await page.waitForTimeout(250);
		const over = await page.evaluate(() => {
			const titles = [...document.querySelectorAll(".scene-title:not(.gauge):not(.gone)")].filter((title) => title.getClientRects().length).map((title) => {
				// The lines of the title as they are set, not its whole measure.
				const range = document.createRange();
				range.selectNodeContents(title);
				return { text: title.textContent.trim().slice(0, 24), rect: range.getBoundingClientRect() };
			});
			const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
			const meet = (one, two) => one.left < two.right && two.left < one.right && one.top < two.bottom && two.top < one.bottom;
			const out = [];
			for (const title of titles) {
				const lines = Math.round(title.rect.height / parseFloat(getComputedStyle(document.querySelector(".scene-title")).lineHeight));
				if (boxes.some((box) => meet(title.rect, box))) out.push(`"${title.text}" (${lines} lines) lies over a box`);
				if (titles.some((other) => other !== title && meet(title.rect, other.rect))) out.push(`"${title.text}" lies over another title`);
				if (title.rect.top < document.querySelector(".top").getBoundingClientRect().bottom) out.push(`"${title.text}" stands under the bar`);
			}
			return out;
		});
		tried++;
		for (const line of over) problems.push(`landing page, ${width} by ${height}, screen ${screen + 1}: ${line}`);
	}
	await page.close();
}
console.log(`${name}, titles: ${tried} screens`);

await browser.close();
server.close();
console.log(problems.length ? problems.join("\n") : "no problems");
process.exit(problems.length ? 1 : 0);
