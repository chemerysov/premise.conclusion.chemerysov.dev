// Opens pages at a place while the page arrives in pieces, as over a real connection, and watches every frame from the
// first: the text may not show before the place stands where it will stay, and the chart may not show before its script
// has laid it out. The same when a link on another page leads to the place, and for the first load of each page.
// Then a phone is turned on its side and back, which may not lose what was being read.
// Usage: node ./test/arrive.mjs [chromium|webkit|firefox]

import { chromium, firefox, webkit } from "playwright";
import { serve } from "./serve.mjs";

const kinds = { chromium, firefox, webkit };
const name = process.argv[2] ?? "chromium";
const { server, origin } = await serve(undefined, { wait: 40, drip: 25 });
const browser = await kinds[name].launch();
const problems = [];

// Runs in every page before anything else: notes, frame by frame, what is in view.
const watch = () => {
	window.__frames = [];
	const id = decodeURIComponent(location.hash.slice(1));
	const note = () => {
		const main = document.querySelector("main");
		const place = id ? document.getElementById(id) : null;
		const scene = document.querySelector(".scene");
		const boxes = scene?.querySelector(".boxes");
		const title = scene?.querySelector(".scene-title");
		const seen = (element) => Boolean(element) && getComputedStyle(element).visibility === "visible" && getComputedStyle(element).opacity !== "0" && element.getClientRects().length > 0;
		window.__frames.push({
			at: Math.round(performance.now()),
			text: seen(main) && main.textContent.trim().length > 0,
			top: place ? Math.round(place.getBoundingClientRect().top) : null,
			y: Math.round(window.scrollY),
			chart: seen(boxes) || seen(title),
			ready: Boolean(scene?.classList.contains("ready")),
			// The boxes are set by the script: before that the drawing has its own frame of reference.
			set: Boolean(scene?.querySelector(".view")?.getAttribute("style")),
		});
		if (performance.now() < 6000) requestAnimationFrame(note);
	};
	requestAnimationFrame(note);
};

const judge = (label, frames, place) => {
	if (!frames?.length) return void problems.push(`${label}: no frame was noted`);
	const last = frames.at(-1);
	const early = frames.filter((frame) => frame.chart && !(frame.ready && frame.set));
	if (early.length) problems.push(`${label}: the chart shows in ${early.length} frames before its script has laid it out, first at ${early[0].at} ms`);
	if (!place) return;
	if (last.top === null) return void problems.push(`${label}: the place ${place} is not on the page`);
	const wrong = frames.filter((frame) => frame.text && (frame.top === null || Math.abs(frame.top - last.top) > 3));
	if (wrong.length) problems.push(`${label}: the text shows in ${wrong.length} frames before the place stands where it stays (${last.top}px), first at ${wrong[0].at} ms with the place at ${wrong[0].top}px and the page scrolled to ${wrong[0].y}px`);
	if (last.top < 60 || last.top > 400) problems.push(`${label}: the place ends ${last.top}px from the top of the window`);
};

for (const [size, viewport] of [
	["computer", { width: 1440, height: 900 }],
	["phone", { width: 390, height: 844 }],
]) {
	const context = await browser.newContext({ viewport });
	await context.addInitScript(watch);
	const page = await context.newPage();
	page.on("pageerror", (error) => problems.push(`${size}: ${error}`));
	// The first load of each page with a chart.
	for (const path of ["/", "/plato/crito/"]) {
		await page.goto(origin + path, { waitUntil: "load" });
		await page.waitForTimeout(700);
		// The very first page of a browser can pass without a frame of its own: it is opened once more.
		if (!(await page.evaluate(() => window.__frames?.length))) {
			await page.goto("about:blank");
			await page.goto(origin + path, { waitUntil: "load" });
			await page.waitForTimeout(700);
		}
		judge(`${size}, ${path} opened`, await page.evaluate(() => window.__frames));
	}
	// Opened at a place: an argument, an answer, a question, a reference and a name.
	const places = ["injustice-harms-doer", "injustice-harms-doer~q0.1", "stayed-by-choice~q0", await pick(page, ".sources li[id]"), await pick(page, "dfn[id]")];
	for (const place of places) {
		await page.goto("about:blank");
		await page.goto(`${origin}/plato/crito/#${place}`, { waitUntil: "load" });
		await page.waitForTimeout(700);
		judge(`${size}, opened at #${place}`, await page.evaluate(() => window.__frames), place);
	}
	// Reached from the landing page by the link of an answer, and by the link of the first example.
	for (const [selector, n, place] of [
		[".example .side > .aim a", 1, "injustice-harms-doer~q0.1"],
		[".example .card-title a", 0, "no-wrong-worth-it"],
	]) {
		await page.goto(origin + "/", { waitUntil: "load" });
		await page.waitForTimeout(500);
		const link = page.locator(selector).nth(n);
		await link.scrollIntoViewIfNeeded();
		await Promise.all([page.waitForURL(/crito/), link.click()]);
		await page.waitForLoadState("load");
		await page.waitForTimeout(900);
		judge(`${size}, from the landing page to #${place}`, await page.evaluate(() => window.__frames), place);
	}
	// A place on the same page: the page moves there without a jump and ends at the place, which the address then names.
	await page.goto(origin + "/plato/crito/", { waitUntil: "load" });
	await page.waitForTimeout(600);
	const inside = page.locator('.full-arg .steps a[href^="#"]:not(.cite):not(.term)').first();
	await inside.scrollIntoViewIfNeeded();
	const to = (await inside.getAttribute("href")).slice(1);
	const steps = await page.evaluate(
		async ([selector]) => {
			const link = document.querySelector(selector);
			const seen = [window.scrollY];
			link.click();
			const began = performance.now();
			while (performance.now() - began < 1500) {
				await new Promise((resolve) => requestAnimationFrame(resolve));
				seen.push(window.scrollY);
			}
			const place = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
			return { seen, top: Math.round(place.getBoundingClientRect().top), hash: location.hash, lit: document.querySelector(".arrival") !== null };
		},
		['.full-arg .steps a[href^="#"]:not(.cite):not(.term)'],
	);
	const leap = Math.max(...steps.seen.slice(1).map((y, i) => Math.abs(y - steps.seen[i])));
	const way = Math.abs(steps.seen.at(-1) - steps.seen[0]);
	if (steps.hash !== `#${to}` || steps.top < 60 || steps.top > 400) problems.push(`${size}, a link in the text to #${to}: ends at ${steps.hash} with the place ${steps.top}px from the top`);
	if (way > 300 && way < viewport.height * 2.5 && leap > way * 0.5) problems.push(`${size}, a link in the text to #${to}: the page jumps ${Math.round(leap)}px of ${Math.round(way)}px in one frame`);
	if (!steps.lit) problems.push(`${size}, a link in the text to #${to}: no line marks the place`);
	// Back and forward keep the position that the browser restores.
	await page.goto(`${origin}/plato/crito/#injustice-harms-doer`, { waitUntil: "load" });
	await page.waitForTimeout(500);
	// By the wheel: Safari keeps the position of a page for the way back only after a scroll by hand.
	await page.mouse.move(viewport.width / 3, viewport.height / 2);
	await page.mouse.wheel(0, 2400);
	await page.waitForTimeout(500);
	const left = await page.evaluate(() => Math.round(window.scrollY));
	await page.goto(origin + "/limitations/", { waitUntil: "load" });
	await page.goBack({ waitUntil: "load" });
	await page.waitForTimeout(900);
	const back = await page.evaluate(() => Math.round(window.scrollY));
	if (Math.abs(back - left) > 40) problems.push(`${size}: back to the page of the work, the page stands at ${back}px and was left at ${left}px`);
	// Turned on its side and back, a phone still shows what was being read, on a page of a work and on the landing page.
	if (size === "phone") {
		for (const path of ["/plato/crito/", "/limitations/", "/"]) {
			await page.goto(origin + path, { waitUntil: "load" });
			await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight * 0.55, behavior: "instant" }));
			await page.waitForTimeout(700);
			const words = () =>
				page.evaluate(() => {
					const seen = [...document.querySelectorAll("main p, main li, main h2, main h3")].filter((element) => {
						const { top, bottom, height } = element.getBoundingClientRect();
						return height && bottom > 120 && top < window.innerHeight;
					});
					return seen.map((element) => element.textContent.trim());
				});
			const before = await words();
			for (const turned of [{ width: viewport.height, height: viewport.width }, viewport]) {
				await page.setViewportSize(turned);
				await page.waitForTimeout(700);
				const after = await words();
				if (!after.some((text) => before.includes(text))) problems.push(`${path} turned to ${turned.width} by ${turned.height}: nothing that was being read is in view`);
			}
		}
	}
	await context.close();
}

async function pick(page, selector) {
	return page.evaluate((selector) => [...document.querySelectorAll(selector)].at(Math.floor(document.querySelectorAll(selector).length / 2))?.id, selector);
}

await browser.close();
server.close();
console.log(`${name}: ${problems.length ? problems.join("\n") : "no problems"}`);
process.exit(problems.length ? 1 : 0);
