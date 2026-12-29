// The band under the bar that names the part, the section and the argument being read. At the size of a computer and
// of a phone: the band is out of sight above the first heading and on the screens of the landing page; inside every
// argument of a work it names the headings that the argument stands under, spans the window, and keeps to one line
// where the window is wide; between two arguments it drops the title of the argument; a link of the contents and a
// link of the band set a heading right under the band; and a page opened at a place shows the band from the start.
// Usage: node ./test/band.mjs [chromium|webkit|firefox] [crito|apology|euthyphro|phaedo|limitations]

import { chromium, firefox, webkit } from "playwright";
import { pageOf, serve } from "./serve.mjs";

const kinds = { chromium, firefox, webkit };
const name = process.argv[2] ?? "chromium";
const work = process.argv[3] ?? "crito";
const { server, origin } = await serve();
const browser = await kinds[name].launch();
const problems = [];

const band = (page) =>
	page.evaluate(() => {
		const run = document.querySelector(".run");
		const line = run.querySelector(".run-line").getBoundingClientRect();
		const bar = document.querySelector(".top").getBoundingClientRect();
		return {
			shown: run.classList.contains("shown") && getComputedStyle(run.querySelector(".run-line")).visibility === "visible",
			words: [...run.querySelectorAll(".run-in a")].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim()),
			left: Math.round(line.left),
			right: Math.round(window.innerWidth - line.right),
			under: Math.round(line.top - bar.bottom),
			height: Math.round(line.height),
			bottom: line.bottom,
			one: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--run")) * parseFloat(getComputedStyle(document.documentElement).fontSize),
			sideways: document.documentElement.scrollWidth - window.innerWidth,
		};
	});

for (const [size, viewport] of Object.entries({ computer: { width: 1440, height: 800 }, laptop: { width: 1280, height: 720 }, phone: { width: 390, height: 780 } })) {
	const page = await (await browser.newContext({ viewport })).newPage();
	const where = `${name} ${size}`;
	page.on("pageerror", (error) => problems.push(`${where}: ${error.message}`));
	await page.goto(`${origin}${pageOf(work)}`);
	await page.waitForTimeout(500);
	if ((await band(page)).shown) problems.push(`${where}: the band shows at the top of the page of a work`);
	// Every argument with the headings it stands under, in the order of the page.
	const trail = await page.evaluate(() => {
		const out = [];
		let part = "";
		let section = "";
		for (const heading of document.querySelectorAll(".column h2, .column h3, .column h4")) {
			const text = heading.textContent.replace(/\s+/g, " ").trim();
			if (heading.tagName === "H2") (part = text), (section = "");
			else if (heading.tagName === "H3") section = text;
			else if (heading.matches(".card-title") && heading.closest(".full-arg")) out.push({ id: heading.id, part, section, title: text });
		}
		return out;
	});
	let lines = 0;
	for (const item of trail) {
		// The head of the argument has just gone out of sight under the band.
		const state = await page.evaluate((id) => {
			window.scrollTo(0, document.getElementById(id).getBoundingClientRect().bottom + window.pageYOffset - document.querySelector(".top").getBoundingClientRect().bottom - 5);
			window.running();
			return true;
		}, item.id);
		const now = await band(page);
		const want = size === "phone" ? [item.section, item.title] : [item.part, item.section, item.title];
		if (!state || !now.shown) problems.push(`${where}: no band inside the argument ${item.id}`);
		else if (JSON.stringify(now.words) !== JSON.stringify(want)) problems.push(`${where}: inside ${item.id} the band reads ${JSON.stringify(now.words)}, not ${JSON.stringify(want)}`);
		if (now.left !== 0 || now.right !== 0 || now.under !== 0) problems.push(`${where}: inside ${item.id} the band stands ${now.left} from the left, ${now.right} from the right and ${now.under} under the bar`);
		if (now.height > now.one + 1.5) lines++;
		if (now.sideways > 0) problems.push(`${where}: the page scrolls sideways by ${now.sideways} with the band`);
	}
	// A heading that still shows below the band is not named in the band: no title stands twice on the screen.
	const twice = await page.evaluate((ids) => {
		let count = 0;
		for (const id of ids) {
			const head = document.getElementById(id);
			window.scrollTo(0, head.getBoundingClientRect().top + window.pageYOffset - document.querySelector(".top").getBoundingClientRect().bottom - 10);
			window.running();
			const line = document.querySelector(".run-line").getBoundingClientRect();
			const named = [...document.querySelectorAll(".run-in a")].filter((a) => a.getClientRects().length).some((a) => a.getAttribute("href") === "#" + id);
			if (named && head.getBoundingClientRect().bottom > line.bottom + 1) count++;
		}
		return count;
	}, trail.map((item) => item.id));
	if (twice) problems.push(`${where}: ${twice} headings are named in the band while they still show below it`);
	if (size !== "phone" && lines) problems.push(`${where}: in ${lines} of ${trail.length} arguments the band takes more than one line`);
	console.log(`${where}: ${trail.length} arguments${size === "phone" ? `, the band on more than one line in ${lines}` : ""}`);
	// Below an argument, before the next one, the title of the argument has left the band.
	const between = await page.evaluate(() => {
		const whole = document.querySelector(".full-arg");
		window.scrollTo(0, whole.getBoundingClientRect().bottom + window.pageYOffset - document.querySelector(".top").getBoundingClientRect().bottom - 20);
		window.running();
		return whole.querySelector(".card-title").textContent.replace(/\s+/g, " ").trim();
	});
	const after = await band(page);
	if (after.words.includes(between)) problems.push(`${where}: below the first argument the band still names it`);
	if (!after.shown) problems.push(`${where}: below the first argument the band is gone`);
	// With the head of a section right under the band, as after a link to it, the band names neither the section
	// before it nor an argument of that section.
	const stale = await page.evaluate(() => {
		let count = 0;
		const heads = [...document.querySelectorAll(".column h3.section")];
		for (const [i, heading] of heads.entries()) {
			if (!i) continue;
			const margin = parseFloat(getComputedStyle(heading).scrollMarginTop);
			window.scrollTo(0, heading.getBoundingClientRect().top + window.pageYOffset - margin);
			window.running();
			const hrefs = [...document.querySelectorAll(".run-in a")].filter((a) => a.getClientRects().length).map((a) => a.getAttribute("href"));
			const before = heads[i - 1].id;
			if (hrefs.includes("#" + before) || hrefs.some((href) => document.getElementById(decodeURIComponent(href.slice(1)))?.matches(".card-title"))) count++;
		}
		return count;
	});
	if (stale) problems.push(`${where}: at the head of ${stale} sections the band still names what stands before the section`);
	// A link of the contents sets its heading right under the band, and a link of the band does the same.
	const landed = async (id, what) => {
		await page.waitForTimeout(1300);
		const got = await page.evaluate((id) => ({ top: document.getElementById(id).getBoundingClientRect().top, bottom: document.querySelector(".run-line").getBoundingClientRect().bottom, shown: document.querySelector(".run").classList.contains("shown") }), id);
		if (got.top < got.bottom - 0.5 || got.top > got.bottom + 60) problems.push(`${where}: after ${what}, the heading ${id} stands ${Math.round(got.top - got.bottom)} pixels under the band`);
	};
	const target = trail[Math.min(30, trail.length - 1)].id;
	await page.click(".toc summary");
	await page.click(`.toc .panel a[href="#${target}"]`);
	await landed(target, "a link of the contents");
	await page.evaluate((id) => {
		window.scrollTo(0, document.getElementById(id).getBoundingClientRect().top + window.pageYOffset + 200);
		window.running();
	}, target);
	await page.waitForTimeout(200);
	const crumb = await page.evaluate(() => {
		const link = [...document.querySelectorAll(".run-in a")].filter((a) => a.getClientRects().length).pop();
		return link ? link.getAttribute("href").slice(1) : "";
	});
	if (crumb !== target) problems.push(`${where}: the last link of the band leads to ${crumb}, not to ${target}`);
	else {
		// Pressed at its place: before a press on an element, WebKit and Firefox move the page to bring the element
		// into view, although the band is in view already, and the band then names another argument.
		// On the first of its lines: the middle of a link that runs over two lines can lie beside its words.
		const spot = await page.locator(".run-in a:not(.led):not([hidden])").evaluate((link) => {
			const line = link.getClientRects()[0];
			return { x: line.left, y: line.top, width: line.width, height: line.height };
		});
		await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
		await landed(target, "a link of the band");
	}
	// A page opened at a place shows the band at once, without a move.
	await page.goto(origin + "/works/");
	await page.goto(`${origin}${pageOf(work)}#${target}`);
	await page.waitForTimeout(400);
	const opened = await page.evaluate(() => ({ shown: document.querySelector(".run").classList.contains("shown"), still: document.querySelector(".run").classList.contains("at-once") }));
	if (!opened.shown || !opened.still) problems.push(`${where}: a page opened at a place ${opened.shown ? "moves the band in" : "shows no band"}`);
	await landed(target, "opening the page at a place");
	// The landing page: no band on the screens beside the chart, a band in the text below.
	await page.goto(origin + "/");
	await page.waitForTimeout(500);
	const screens = await page.evaluate(() => document.querySelectorAll(".screen").length);
	for (let screen = 0; screen < screens; screen++) {
		await page.evaluate((screen) => {
			window.scrollTo(0, document.querySelectorAll(".screen")[screen].offsetTop + (screen ? 40 : 0));
			window.running();
		}, screen);
		if ((await band(page)).shown) problems.push(`${where}: the band shows on screen ${screen + 1} of the landing page`);
	}
	await page.evaluate(() => {
		const heading = document.querySelector(".column h2");
		window.scrollTo(0, heading.getBoundingClientRect().top + window.pageYOffset + 160);
		window.running();
	});
	const text = await band(page);
	if (!text.shown || !text.words.length) problems.push(`${where}: no band in the text of the landing page`);
	await page.close();
}

await browser.close();
server.close();
if (problems.length) {
	console.log(problems.slice(0, 20).join("\n"));
	process.exit(1);
}
console.log(`${name}: no problems`);
