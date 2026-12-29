// Loads every page of the build in Chromium, WebKit and Firefox at the size
// of a phone and of a computer, each with an empty profile. Fails on a page
// that scrolls sideways, logs an error, sets two arguments side by side, or
// links to something that is not there. Tries the notes, the contents, the menu
// of a philosopher and the button that leads back from a reference. Checks the
// lines beside the steps and the chart of the whole work: on the landing page,
// where it grows from screen to screen, and beside the page of a work, where it
// marks the argument being read and opens from the bar on a phone. Under the
// pointer the chart marks an argument with everything it rests on, and the
// argument is laid over the text. Pictures go to ./test/shots/.

import fs from "node:fs";
import path from "node:path";
import { chromium, firefox, webkit } from "playwright";
import { serve } from "./serve.mjs";

const dist = path.resolve(process.cwd(), "dist");
const pages = [];
const walk = (dir) => {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) walk(path.join(dir, entry.name));
		else if (entry.name === "index.html") pages.push(`/${path.relative(dist, dir)}/`.replace("//", "/"));
	}
};
walk(dist);
pages.push("/no-such-page/");

// The pages of works and of the survey: each has a chart of its own beside the text.
const works = pages.filter((address) => address.startsWith("/plato/") || address === "/limitations/");
const pictured = ["/", "/works/", ...works, "/legal/"];
const sizes = { phone: { width: 390, height: 844 }, computer: { width: 1440, height: 900 } };
const shots = path.resolve(process.cwd(), "test/shots");
// "chromium", "webkit", "firefox" or "special" runs that part alone, so that the parts can run side by side.
const only = process.argv[2];
if (!only) fs.rmSync(shots, { recursive: true, force: true });
fs.mkdirSync(shots, { recursive: true });

const { server, origin } = await serve();
const problems = [];
// A line break before a link in a template drops the space in front of the link.
for (const address of pages) {
	const file = path.join(dist, address, "index.html");
	if (!fs.existsSync(file)) continue;
	for (const [found] of fs.readFileSync(file, "utf8").matchAll(/\b\w*[a-z,;:.]<a [^>]*>[^<]{0,30}/g)) problems.push(`${address}: no space before a link: ${found}`);
}
let current = "";

for (const [name, type] of Object.entries({ chromium, webkit, firefox })) {
	if (only && only !== name) continue;
	const browser = await type.launch();
	for (const [size, viewport] of Object.entries(sizes)) {
		const context = await browser.newContext({ viewport, hasTouch: size === "phone" && name !== "firefox" });
		const page = await context.newPage();
		const where = () => `${name} ${size} ${current}`;
		// The page that is missing on purpose logs its own 404.
		page.on("console", (message) => message.type() === "error" && !current.includes("no-such-page") && problems.push(`${where()}: console: ${message.text()}`));
		page.on("pageerror", (error) => problems.push(`${where()}: ${error.message}`));
		for (const address of pages) {
			current = address;
			const response = await page.goto(origin + address, { waitUntil: "load" });
			const missing = address === "/no-such-page/";
			if (response.status() !== (missing ? 404 : 200)) problems.push(`${where()}: status ${response.status()}`);
			const state = await page.evaluate(() => ({
				sideways: document.documentElement.scrollWidth - window.innerWidth,
				font: parseFloat(getComputedStyle(document.body).fontSize),
				sticky: getComputedStyle(document.querySelector(".top")).position,
				// Two lists of steps next to each other: a main list and the lists of the arguments beside it may start at two left edges, no more.
				columns: new Set([...document.querySelectorAll("main .steps")].filter((list) => list.getClientRects().length).map((list) => Math.round(list.getBoundingClientRect().left))).size,
				anchors: [...document.querySelectorAll('a[href*="#"]')].map((a) => a.getAttribute("href")),
				links: [...document.querySelectorAll("a[href^='/']")].map((a) => a.getAttribute("href")),
				shown: [...document.querySelectorAll(".note-body")].filter((note) => getComputedStyle(note).visibility !== "hidden").length,
				// Every note opens under the line its label stands in.
				strayed: [...document.querySelectorAll(".note")]
					.filter((note) => note.getClientRects().length)
					.filter((note) => {
						const line = note.closest(".src")?.getBoundingClientRect();
						const text = note.querySelector(".note-body").getBoundingClientRect();
						return !line || text.top < line.bottom - 1 || text.top > line.bottom + 20 || Math.abs(text.left - line.left) > 1;
					})
					.map((note) => note.querySelector(".note-label").textContent),
				backs: [...document.querySelectorAll(".back")].filter((button) => getComputedStyle(button).display !== "none").length,
				sourced: [...document.querySelectorAll(".steps .kind.unstated")].filter((kind) => kind.closest(".src").querySelector(":scope > .cite")).length,
				notice: document.querySelectorAll(".notice").length,
				open: [...document.querySelectorAll(".menu .panel")].filter((panel) => panel.getBoundingClientRect().height > 0).length + document.querySelectorAll(".toc[open]").length + document.querySelectorAll(".scene.open").length,
				// The contents name every heading of the first levels, in order.
				contents: JSON.stringify([...document.querySelectorAll(".toc li a")].slice(1).map((a) => a.getAttribute("href"))) === JSON.stringify([...document.querySelectorAll(document.querySelector(".toc .l4") ? "main h2, main h3, main h4" : "main h2, main h3")].map((h) => `#${h.id}`)),
				// Every conclusion is joined by a line to the steps it follows from, and the line stays on the screen.
				unjoined: [...document.querySelectorAll(".steps .so")].filter((step) => !step.querySelector(".rail.z")).length,
				cut: [...document.querySelectorAll(".rail")].filter((rail) => rail.getBoundingClientRect().left < 0).length,
				// The chart of a work: on the landing page it starts with the central argument alone, beside the page of a work it is whole;
				// every box on the screen and none over another. On a narrow screen a tab of the bar stands for it.
				scene: [...document.querySelectorAll(".scene")].map((scene) => {
					const boxes = [...scene.querySelectorAll(".n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
					const frame = scene.getBoundingClientRect();
					return {
						grown: document.documentElement.classList.contains("grown"),
						// A premise without an argument has no box until its argument is selected.
						all: scene.querySelectorAll(".n:not(.leaf):not(.other)").length,
						boxes: scene.querySelectorAll(".n:not(.gone):not(.leaf):not(.other) rect").length,
						over: boxes.filter((box, i) => boxes.some((other, j) => j > i && box.left < other.right - 0.5 && other.left < box.right - 0.5 && box.top < other.bottom - 0.5 && other.top < box.bottom - 0.5)).length,
						out: boxes.filter((box) => box.left < 0 || box.right > window.innerWidth || box.top < frame.top || box.bottom > Math.min(frame.bottom, window.innerHeight)).length,
					};
				}),
				tab: document.querySelector(".tab-chart")?.getClientRects().length ?? 0,
				// What is pressed in place, quickly at times, must not zoom a phone in.
				zooms: [...document.querySelectorAll("summary, button, .tab")].filter((press) => getComputedStyle(press).touchAction !== "manipulation").map((press) => press.textContent.trim()),
				bare: [...document.querySelectorAll(".steps .p")].filter((step) => !step.querySelector(".src")).length,
			}));
			if (state.sideways > 0) problems.push(`${where()}: scrolls sideways by ${state.sideways}px`);
			if (state.font < 19) problems.push(`${where()}: text is ${state.font}px`);
			if (state.columns > 2) problems.push(`${where()}: lists of steps stand side by side`);
			if (state.sticky !== "fixed") problems.push(`${where()}: the top bar does not stay in view`);
			if (state.zooms.length) problems.push(`${where()}: two quick taps would zoom in on ${state.zooms.join(", ")}`);
			if (state.shown) problems.push(`${where()}: ${state.shown} notes are open before anything is touched`);
			if (state.strayed.length) problems.push(`${where()}: notes that do not open under their line: ${state.strayed.join(", ")}`);
			if (state.backs) problems.push(`${where()}: ${state.backs} buttons that lead back show before any jump`);
			if (state.notice !== (address === "/" || works.includes(address) ? 1 : 0)) problems.push(`${where()}: ${state.notice} notices under the title`);
			if (state.open) problems.push(`${where()}: ${state.open} panels of the bar are open before anything is touched`);
			if (!state.contents) problems.push(`${where()}: the contents do not match the headings`);
			if (state.unjoined) problems.push(`${where()}: ${state.unjoined} conclusions have no line to their steps`);
			if (state.cut) problems.push(`${where()}: ${state.cut} lines beside the steps leave the screen`);
			const work = works.includes(address);
			if (state.scene.length !== (address === "/" || work ? 1 : 0)) problems.push(`${where()}: ${state.scene.length} charts of a work`);
			for (const scene of state.scene) {
				if (!scene.grown || scene.over || scene.out) problems.push(`${where()}: the chart of the work: ${JSON.stringify(scene)}`);
				if (work ? scene.boxes !== scene.all : scene.boxes < 20 || scene.boxes >= scene.all) problems.push(`${where()}: the chart of the work shows ${scene.boxes} of ${scene.all} boxes`);
				if (Boolean(state.tab) !== (size === "phone")) problems.push(`${where()}: the tab for the chart is ${state.tab ? "shown" : "hidden"}`);
			}
			if (state.sourced) problems.push(`${where()}: ${state.sourced} premises that nobody states name a source`);
			if (state.bare) problems.push(`${where()}: ${state.bare} premises do not say where they come from`);
			if (name === "chromium" && size === "computer") {
				for (const link of state.links) {
					const target = link.split("#")[0];
					// A link to a file that the page of a work can be downloaded as leads to the file itself.
					if (/\.\w+$/.test(target) ? !fs.existsSync(`./dist${target}`) : !pages.includes(target)) problems.push(`${address}: link to ${link} leads nowhere`);
				}
				for (const link of state.anchors.filter((a) => a.startsWith("#") || a.startsWith("/"))) {
					const [target, anchor] = link.split("#");
					const file = path.join(dist, target || address, "index.html");
					if (fs.existsSync(file) && !fs.readFileSync(file, "utf8").includes(`id="${anchor}"`)) problems.push(`${address}: ${link} points at nothing`);
				}
			}
			if (pictured.includes(address)) {
				const file = `${name}-${size}-${address.replace(/\//g, "_")}.png`;
				// Firefox refuses a picture taller than 32767 pixels.
				const height = await page.evaluate(() => document.documentElement.scrollHeight);
				await page.screenshot({ path: path.join(shots, file), fullPage: true, clip: { x: 0, y: 0, width: viewport.width, height: Math.min(height, 32000) } });
			}
		}

		// A note opens under its label and closes again; it never widens the page.
		current = "/plato/crito/";
		await page.goto(origin + current);
		const label = page.locator('[data-reads="execution-soon"] .note-label').first();
		const body = page.locator('[data-reads="execution-soon"] .note-body').first();
		await label.scrollIntoViewIfNeeded();
		const visible = () => body.evaluate((el) => getComputedStyle(el).visibility === "visible");
		if (size === "computer") {
			await label.hover();
			if (!(await visible())) problems.push(`${where()}: the note does not open on hover`);
			await page.mouse.move(5, 300);
			await page.waitForTimeout(500);
			if (await visible()) problems.push(`${where()}: the note stays open after the pointer has left`);
		}
		if (size === "phone" && name !== "firefox") await label.tap();
		else await label.click();
		if (!(await visible())) problems.push(`${where()}: the note does not open on a ${size === "phone" ? "tap" : "click"}`);
		const fit = await body.evaluate((el) => {
			const box = el.getBoundingClientRect();
			return { left: box.left, right: window.innerWidth - box.right, sideways: document.documentElement.scrollWidth - window.innerWidth };
		});
		if (fit.left < 0 || fit.right < 0 || fit.sideways > 0) problems.push(`${where()}: the open note does not fit the screen`);
		await page.waitForTimeout(300);
		await page.screenshot({ path: path.join(shots, `${name}-${size}-note-open.png`) });
		// A second press on the label closes the note although the label is still hovered, a third opens it, and once closed it opens on hover again.
		const again = () => (size === "phone" && name !== "firefox" ? label.tap() : label.click());
		await again();
		await page.waitForTimeout(500);
		if (await visible()) problems.push(`${where()}: a second press on the label does not close the note`);
		await again();
		if (!(await visible())) problems.push(`${where()}: a third press on the label does not open the note`);
		if (size === "computer") {
			await again();
			await page.mouse.move(5, 300);
			await page.waitForTimeout(500);
			await label.hover();
			if (!(await visible())) problems.push(`${where()}: a note closed on its label does not open on hover any more`);
			await again();
		}
		// On a phone a tap anywhere else closes the note; on a computer the Escape key does.
		if (size === "phone" && name !== "firefox") await page.locator("h1").tap();
		else {
			await page.keyboard.press("Escape");
			await page.mouse.move(5, 300);
		}
		await page.waitForTimeout(500);
		if (await visible()) problems.push(`${where()}: the note does not close again`);
		await label.focus();
		if (!(await visible())) problems.push(`${where()}: the note does not open for the keyboard`);
		await page.evaluate(() => document.activeElement.blur());

		// The contents open while the page is scrolled, fit the screen, lead to a heading and close.
		current = "/plato/crito/";
		await page.goto(origin + current);
		const touch = size === "phone" && name !== "firefox";
		const press = (locator) => (touch ? locator.tap() : locator.click());
		await page.evaluate(() => window.scrollTo(0, 9000));
		await page.waitForTimeout(200);
		await press(page.locator(".toc summary"));
		const panel = await page.locator(".toc .panel").evaluate((el) => {
			const box = el.getBoundingClientRect();
			return { left: box.left, right: window.innerWidth - box.right, bottom: window.innerHeight - box.bottom, height: box.height, more: el.scrollHeight > el.clientHeight };
		});
		if (panel.height < 200 || panel.left < 0 || panel.right < 0 || panel.bottom < 0 || !panel.more) problems.push(`${where()}: the open contents do not fit the screen (${JSON.stringify(panel)})`);
		await page.screenshot({ path: path.join(shots, `${name}-${size}-contents.png`) });
		await press(page.locator('.toc a[href="#escape-unjust"]'));
		await page.waitForTimeout(300);
		const landed = await page.evaluate(() => ({ open: document.querySelector(".toc").open, top: document.getElementById("escape-unjust").getBoundingClientRect().top, bar: document.querySelector(".top").getBoundingClientRect().bottom }));
		if (landed.open) problems.push(`${where()}: the contents stay open after use`);
		if (landed.top < landed.bar || landed.top > landed.bar + 120) problems.push(`${where()}: the contents lead to ${landed.top}px, and the bar ends at ${landed.bar}px`);
		// The files open from the bar, one panel at a time; a file is saved under its name, and the panel closes after use.
		await press(page.locator(".toc summary"));
		await press(page.locator(".get summary"));
		const files = await page.evaluate(() => {
			const box = document.querySelector(".get .panel").getBoundingClientRect();
			return { left: box.left, right: window.innerWidth - box.right, bottom: window.innerHeight - box.bottom, bar: Math.abs(box.top - document.querySelector(".top").getBoundingClientRect().bottom), links: document.querySelectorAll(".get a").length, contents: document.querySelector(".toc").open };
		});
		if (files.left < 0 || files.right < 0 || files.bottom < 0 || files.bar > 2 || files.links !== 4 || files.contents) problems.push(`${where()}: the files to download: ${JSON.stringify(files)}`);
		await page.screenshot({ path: path.join(shots, `${name}-${size}-download.png`) });
		for (const i of [0, 3]) {
			if (i) await press(page.locator(".get summary"));
			const [saved] = await Promise.all([page.waitForEvent("download"), press(page.locator(".get a").nth(i))]);
			const as = saved.suggestedFilename();
			const size = fs.statSync(await saved.path()).size;
			if (as !== ["Plato’s Crito, Premise Conclusion.pdf", "Plato’s Crito, notes in the text, Premise Conclusion.md"][i && 1] || size < 200000) problems.push(`${where()}: a file is saved as ${as} with ${size} bytes`);
			if (await page.evaluate(() => document.querySelector(".get").open)) problems.push(`${where()}: the files stay open after use`);
		}
		await press(page.locator(".get summary"));
		await page.keyboard.press("Escape");
		if (await page.evaluate(() => document.querySelector(".get").open || document.activeElement !== document.querySelector(".get summary"))) problems.push(`${where()}: Escape does not close the files`);
		// The menu of a philosopher opens under the pointer and for the keyboard; a tap follows the link.
		if (!touch) {
			if (size === "computer") {
				await page.locator(".menu > a").hover();
				const menu = page.locator(".menu .panel");
				if (!(await menu.isVisible())) problems.push(`${where()}: the menu does not open on hover`);
				await page.screenshot({ path: path.join(shots, `${name}-${size}-menu.png`) });
				await menu.locator("a").first().click();
				await page.waitForLoadState();
				if (!works.includes(new URL(page.url()).pathname)) problems.push(`${where()}: the menu leads to ${page.url()}`);
			}
		} else {
			await page.locator(".menu > a").tap();
			await page.waitForURL("**/works/");
		}

		// The chart beside the page of a work marks the argument being read. Under the pointer it marks the argument of a box in red and
		// what that argument rests on in a lighter red, and the argument is laid over the text, clear of the chart; a click near a box
		// leads to its argument. On a narrow screen a tab of the bar opens and closes the chart, and the open chart fits the screen.
		current = "/plato/crito/";
		await page.goto(origin + current);
		const marked = () => page.evaluate(() => [...new Set([...document.querySelectorAll(".scene .here")].flatMap((cell) => cell.dataset.of.split(" ")))]);
		// The first argument is marked as soon as it shows at the foot of the screen.
		const first = await page.evaluate(() => {
			const part = document.querySelector("[data-reads]");
			window.scrollTo(0, part.getBoundingClientRect().top + window.scrollY - window.innerHeight + 60);
			return part.dataset.reads;
		});
		await page.waitForTimeout(300);
		if (!(await marked()).includes(first)) problems.push(`${where()}: the chart does not mark the first argument when it comes into view (${await marked()})`);
		await page.evaluate(() => document.getElementById("no-retaliation").scrollIntoView());
		await page.waitForTimeout(300);
		if (!(await marked()).includes("no-retaliation")) problems.push(`${where()}: the chart does not mark the argument being read (${await marked()})`);
		if (size === "computer") {
			const cell = page.locator('.scene .n[data-of="crito-case"] a').first();
			// A pointer that only passes over a box shows nothing.
			await cell.hover();
			await page.mouse.move(5, 400);
			await page.waitForTimeout(400);
			if ((await page.locator(".peek.shown").count()) || (await marked()).includes("crito-case")) problems.push(`${where()}: a pointer that only passes over a box brings up its argument`);
			await cell.hover();
			await page.waitForTimeout(500);
			const laid = await page.evaluate(() => {
				const veil = document.querySelector(".peek.shown");
				// The numbers on the chart: how many are under 5px tall, off the middle of their box by more than a pixel, or wider than the box.
				// Firefox measures a digit by the room it is set in, a little wider than the digit: one pixel is allowed for that.
				const lens = () =>
					[...document.querySelectorAll(".scene text.num")].filter((mark) => {
						const text = mark.getBoundingClientRect();
						const box = mark.parentNode.querySelector("rect").getBoundingClientRect();
						return text.height < 5 || text.width > box.width + 1 || Math.abs(text.left + text.right - box.left - box.right) > 2 || Math.abs(text.top + text.bottom - box.top - box.bottom) > 2;
					}).length;
				const tree = { left: Math.min(...[...document.querySelectorAll(".scene .n rect")].map((rect) => rect.getBoundingClientRect().left)) };
				const of = (name) => [...new Set([...document.querySelectorAll(`.scene .${name}`)].flatMap((cell) => cell.dataset.of.split(" ")))];
				return veil && { steps: veil.querySelectorAll(".steps > li").length, at: veil.querySelectorAll(".steps > .at").length, links: veil.querySelectorAll("a").length, sourced: veil.querySelectorAll(".src").length, numbers: [...document.querySelectorAll(".scene text.num")].map((span) => span.textContent).sort().join(""), cramped: lens(), clear: veil.getBoundingClientRect().right <= tree.left, title: veil.querySelector(".peek-title").textContent, here: of("here"), rests: of("rests") };
			});
			if (!laid || laid.steps !== 5 || laid.numbers !== "12345" || laid.cramped || laid.at !== 1 || laid.links || laid.sourced < 3 || !laid.clear || !laid.here.includes("crito-case") || !laid.rests.includes("escape-protects") || !laid.rests.includes("waits-for-ship") || laid.rests.includes("escape-unjust")) problems.push(`${where()}: under the pointer the chart and the argument over the text: ${JSON.stringify(laid)}`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-chart-pointer.png`) });
			// The pointer on the box with the number 1 brings up the argument for the first step.
			const tag = await page.locator(".scene .n:has(text.num)", { hasText: "1" }).first().locator("rect").boundingBox();
			await page.mouse.move(tag.x + tag.width / 2, tag.y + tag.height / 2, { steps: 4 });
			await page.waitForTimeout(500);
			const drilled = await page.evaluate(() => ({ title: document.querySelector(".peek.shown .peek-title")?.textContent, here: [...new Set([...document.querySelectorAll(".scene .here")].flatMap((cell) => cell.dataset.of.split(" ")))] }));
			if (drilled.title !== "Escaping would protect the friends and sons of Socrates" || !drilled.here.includes("escape-protects")) problems.push(`${where()}: the pointer on tag 1 brings up ${JSON.stringify(drilled)}`);
			// Beside the text the other versions, objections and answers are left out, and those of the argument being read
			// come in while it is read.
			await page.mouse.move(5, 300);
			const kept = await page.evaluate(() => window.scrollY);
			await page.evaluate(() => document.querySelector('[data-reads="by-staying"]').scrollIntoView({ block: "start" }));
			await page.waitForTimeout(1500);
			const bare = await page.evaluate(() => ({ others: [...new Set([...document.querySelectorAll(".scene .n.other:not(.gone)")].map((cell) => cell.dataset.own.split("~")[0]))].join(), red: document.querySelectorAll(".scene .here:not(.gone)").length, choice: document.querySelectorAll(".scene input").length, out: [...document.querySelectorAll(".scene .n:not(.gone) rect")].filter((rect) => rect.getBoundingClientRect().right > window.innerWidth || rect.getBoundingClientRect().left < document.querySelector(".split .column").getBoundingClientRect().right).length }));
			if (bare.others !== "by-staying" || !bare.red || bare.out || bare.choice) problems.push(`${where()}: beside the text the chart shows the entries of ${bare.others || "no argument"}: ${JSON.stringify(bare)}`);
			// A link in the text that leads to an argument marks the argument in the chart and lays nothing over the text.
			const lead = page.locator('.column .uses a[href="#only-justice"]').first();
			await lead.scrollIntoViewIfNeeded();
			await lead.hover();
			await page.waitForTimeout(700);
			const led = await page.evaluate(() => ({ red: [...new Set([...document.querySelectorAll(".scene .here")].map((cell) => cell.dataset.own || cell.dataset.show))].join(), over: document.querySelectorAll(".peek.shown").length, line: document.querySelector('.column .uses a[href="#only-justice"]').parentElement.textContent.trim().replace(/\s+/g, " ") }));
			if (!led.red.split(",").includes("only-justice") || led.over || !led.line.includes("One of the premises for ")) problems.push(`${where()}: with the pointer on a link to an argument: ${JSON.stringify(led)}`);
			// A pressed box brings its argument, here an objection, to the very place where the abridged form lay over the text.
			for (const form of ["escape-destroys~o3", "sons-orphaned"]) {
				// An objection has no box until its argument is selected, so the pointer goes to the argument first.
				if (form.includes("~")) {
					const first = await page.locator(`.scene .n[data-show="${form.split("~")[0]}"]:not(.gone) rect`).first().boundingBox();
					await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
					await page.waitForTimeout(900);
				}
				const target = await page.locator(`.scene .n[data-show="${form}"]:not(.gone) rect`).first().boundingBox();
				await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
				await page.waitForTimeout(900);
				const laid = await page.evaluate(() => document.querySelector(".peek.shown .steps")?.getBoundingClientRect().top);
				await page.mouse.down();
				await page.mouse.up();
				await page.waitForTimeout(2200);
				const landed = await page.evaluate((form) => {
					const part = document.querySelector(`.column [data-reads="${form}"]`);
					const steps = part.classList.contains("side") ? part.querySelector(".steps") : part.querySelector(".arg-body > .card > .steps");
					return { top: steps.getBoundingClientRect().top, over: document.querySelectorAll(".peek.shown").length, hash: decodeURIComponent(location.hash) };
				}, form);
				if (laid === undefined || Math.abs(landed.top - laid) > 1.5 || landed.over || landed.hash !== `#${form}`) problems.push(`${where()}: a pressed box of ${form}: its abridged form lay at ${laid}, and the page shows ${JSON.stringify(landed)}`);
				await page.mouse.move(5, 300);
				await page.waitForTimeout(500);
			}
			// A box that is pressed and held takes no focus, no focus ring and no selection.
			const held = await page.locator(".scene .n:not(.gone) rect").first().boundingBox();
			await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2);
			await page.mouse.down();
			await page.waitForTimeout(500);
			const pressed = await page.evaluate(() => ({ focus: Boolean(document.activeElement && document.activeElement.closest(".boxes")), picked: String(getSelection()).length, ring: getComputedStyle(document.querySelector(".scene .n:not(.gone) a")).outlineStyle }));
			if (pressed.focus || pressed.picked || pressed.ring !== "none") problems.push(`${where()}: a box that is pressed and held: ${JSON.stringify(pressed)}`);
			await page.mouse.move(5, 300);
			await page.mouse.up();
			await page.mouse.move(5, 300);
			await page.evaluate((kept) => window.scrollTo(0, kept), kept);
			await page.waitForTimeout(1200);
			// A statement with many other versions: only the form laid over the text is red, and the other versions keep their grey.
			const versions = page.locator('.scene .n[data-of="apology-clash"]:not(.other) a').first();
			await versions.hover();
			await page.waitForTimeout(500);
			const forms = await page.evaluate(() => ({ red: document.querySelectorAll(".scene .here").length, grey: document.querySelectorAll(".scene .other.here, .scene .other.rests").length, others: document.querySelectorAll('.scene .other[data-of="apology-clash"]').length, numbers: document.querySelectorAll(".scene text.num").length }));
			if (forms.red !== forms.numbers || forms.red > 6 || forms.grey || forms.others < 20) problems.push(`${where()}: with the pointer on a statement that has other versions: ${JSON.stringify(forms)}`);
			// With the pointer gone the argument leaves and the chart marks the argument being read again.
			await page.mouse.move(5, 400);
			await page.waitForTimeout(600);
			if ((await page.locator(".peek.shown").count()) || (await page.locator(".scene text.num").count()) || !(await marked()).includes("no-retaliation") || (await marked()).includes("crito-case")) problems.push(`${where()}: after the pointer has left, the argument stays over the text or the chart marks ${await marked()}`);
			// A click beside a box, within its room, follows the box.
			const spot = await page.locator('.scene .n[data-of="crito-case"] rect').first().boundingBox();
			await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height + 1);
			await page.waitForTimeout(2200);
			if ((await page.evaluate(() => location.hash)) !== "#crito-case") problems.push(`${where()}: a click near a box of the chart leads to "${await page.evaluate(() => location.hash)}"`);
			if (!(await marked()).includes("crito-case")) problems.push(`${where()}: the chart does not follow a jump (${await marked()})`);
		} else {
			const tab = page.locator(".tab-chart");
			await (touch ? tab.tap() : tab.click());
			await page.waitForTimeout(200);
			await page.waitForTimeout(400);
			const opened = await page.evaluate(() => {
				const sheet = document.querySelector(".scene.open")?.getBoundingClientRect();
				const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
				return sheet && { top: sheet.top - document.querySelector(".top").getBoundingClientRect().bottom, low: window.innerHeight - sheet.bottom, boxes: boxes.length, out: boxes.filter((box) => box.left < 0 || box.right > window.innerWidth || box.top < sheet.top || box.bottom > sheet.bottom).length, small: boxes.filter((box) => box.height < 2).length, sideways: document.documentElement.scrollWidth - window.innerWidth, here: document.querySelectorAll(".scene .here").length };
			});
			if (!opened || Math.abs(opened.top) > 1 || opened.low < 0 || opened.boxes < 50 || opened.out || opened.small || opened.sideways > 0 || !opened.here) problems.push(`${where()}: the chart opened from the bar: ${JSON.stringify(opened)}`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-chart-open.png`) });
			// A pressed box lays its argument under the chart, which stays in view above it; pressing the argument leads to its place in the text.
			const box = page.locator('.scene .n[data-show="crito-case"]:not(.gone) rect').first();
			await (touch ? box.tap() : box.click());
			await page.waitForTimeout(900);
			const pinned = await page.evaluate(() => {
				const veil = document.querySelector(".peek.shown.tap")?.getBoundingClientRect();
				const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
				return veil && { steps: document.querySelectorAll(".peek.shown .steps > li").length, under: boxes.filter((rect) => rect.bottom > veil.top).length, tall: veil.height / window.innerHeight, open: document.querySelectorAll(".scene.open").length, red: document.querySelectorAll(".scene .here:not(.gone)").length, small: boxes.filter((rect) => rect.height < 1.5).length, close: document.querySelector(".shut").getClientRects().length };
			});
			if (!pinned || pinned.close || !pinned.steps || pinned.under || pinned.tall > 0.5 || !pinned.open || !pinned.red || pinned.small) problems.push(`${where()}: a pressed box in the chart opened from the bar: ${JSON.stringify(pinned)}`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-chart-pinned.png`) });
			// An argument with many entries beside it: all of them come in, and none stands behind the argument laid under the chart.
			for (const many of ["parents", "persuade-or-obey", "laws-voice"]) {
				const big = page.locator(`.scene .n[data-show="${many}"]:not(.gone) rect`).first();
				await (touch ? big.tap() : big.click());
				await page.waitForTimeout(900);
				const full = await page.evaluate(() => {
					const veil = document.querySelector(".peek.shown.tap").getBoundingClientRect();
					const bar = document.querySelector(".top").getBoundingClientRect().bottom;
					const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
					return { others: document.querySelectorAll(".scene .n.other:not(.gone)").length, under: boxes.filter((rect) => rect.bottom > veil.top).length, over: boxes.filter((rect) => rect.top < bar).length, aside: boxes.filter((rect) => rect.left < 0 || rect.right > window.innerWidth).length, small: boxes.filter((rect) => rect.height < 1.5).length };
				});
				if (!full.others || full.under || full.over || full.aside || full.small) problems.push(`${where()}: a pressed box of ${many} in the chart opened from the bar: ${JSON.stringify(full)}`);
				if (many === "parents") await page.screenshot({ path: path.join(shots, `${name}-${size}-chart-pinned-many.png`) });
			}
			// A second argument opens at its title, although the first was left scrolled down.
			await page.evaluate(() => (document.querySelector(".peek.shown.tap").scrollTop = 400));
			const other = page.locator('.scene .n[data-show="escape-unjust"]:not(.gone) rect').first();
			await (touch ? other.tap() : other.click());
			await page.waitForTimeout(700);
			const again = await page.evaluate(() => ({ scrolled: document.querySelector(".peek.shown.tap")?.scrollTop, key: document.querySelector(".peek.shown.tap")?.getAttribute("data-key") }));
			if (again.scrolled !== 0 || again.key !== "escape-unjust") problems.push(`${where()}: a second pressed box in the chart opened from the bar: ${JSON.stringify(again)}`);
			await (touch ? box.tap() : box.click());
			await page.waitForTimeout(700);
			const laid = page.locator(".peek.shown.tap");
			await (touch ? laid.tap() : laid.click());
			await page.waitForTimeout(700);
			const led = await page.evaluate(() => ({ open: document.querySelectorAll(".scene.open").length, over: document.querySelectorAll(".peek.shown").length, hash: location.hash }));
			if (led.open || led.over || led.hash !== "#crito-case") problems.push(`${where()}: after the argument under the chart was pressed: ${JSON.stringify(led)}`);
			// "Close" stands at the foot of the sheet again once no argument lies there, and closes the sheet, as the tab does.
			for (const closes of [page.locator(".shut"), tab]) {
				await (touch ? tab.tap() : tab.click());
				await page.waitForTimeout(600);
				await (touch ? closes.tap() : closes.click());
				await page.waitForTimeout(200);
				if (await page.locator(".scene").isVisible()) problems.push(`${where()}: the chart does not close again`);
			}
		}

		// The landing page: four screens, and on each the chart shows more boxes, to all of them, none over another and all on the
		// screen. On a wide screen each screen fills the window, its words stand clear of the chart, and the chart says what a box
		// holds. Further down the same chart stands beside the text and marks the argument of the example being read.
		current = "/";
		await page.goto(origin + current);
		await page.waitForTimeout(300);
		const seen = () =>
			page.evaluate(() => {
				const scene = document.querySelector(".scene").getBoundingClientRect();
				const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
				const words = document.querySelector(".screen.now .words")?.getBoundingClientRect();
				return {
					// The boxes that are always drawn: a premise without an argument comes in only while its argument is selected.
					boxes: document.querySelectorAll(".scene .n:not(.gone):not(.leaf)").length,
					over: boxes.filter((box, i) => boxes.some((other, j) => j > i && box.left < other.right - 0.5 && other.left < box.right - 0.5 && box.top < other.bottom - 0.5 && other.top < box.bottom - 0.5)).length,
					out: boxes.filter((box) => box.left < 0 || box.right > window.innerWidth || box.top < scene.top || box.bottom > Math.min(scene.bottom, window.innerHeight)).length,
					// Boxes that reach into the words of the screen being read.
					under: words ? boxes.filter((box) => box.left < words.right && words.left < box.right && box.top < words.bottom && words.top < box.bottom).length : 0,
					titles: [...document.querySelectorAll(".scene-title:not(.gauge)")].filter((title) => title.getClientRects().length && !title.classList.contains("gone")).length,
					// The titles start on one line; `test/sweep.mjs` tries whether any lies over a box.
					uneven: new Set([...document.querySelectorAll(".scene-title:not(.gauge)")].filter((title) => title.getClientRects().length && !title.classList.contains("gone")).map((title) => Math.round(title.getBoundingClientRect().top))).size > 1,
					now: [...document.querySelectorAll(".screen")].findIndex((screen) => screen.classList.contains("now")),
					tall: [...document.querySelectorAll(".screen")].map((screen) => Math.round(screen.getBoundingClientRect().height)),
					marked: [...new Set([...document.querySelectorAll(".scene .here")].flatMap((cell) => cell.dataset.of.split(" ")))],
					sideways: document.documentElement.scrollWidth - window.innerWidth,
				};
			});
		const counts = [];
		for (let step = 0; step < 4; step++) {
			// The words of the screen come to the top of their room: under the bar on a wide screen, under the chart on a narrow one.
			if (step)
				await page.evaluate((step) => {
					const room = window.matchMedia("(min-width: 72em)").matches ? document.querySelector(".top").getBoundingClientRect().bottom : document.querySelector(".scene").getBoundingClientRect().bottom;
					window.scrollTo(0, document.querySelectorAll(".screen")[step].getBoundingClientRect().top + window.scrollY - room - 10);
				}, step);
			await page.waitForTimeout(1500);
			const state = await seen();
			counts.push(state.boxes);
			if (state.over || state.out || state.under || state.sideways > 0 || state.now !== step || state.marked.length) problems.push(`${where()}: screen ${step + 1} of the landing page: ${JSON.stringify(state)}`);
			if (size === "computer" && state.uneven) problems.push(`${where()}: screen ${step + 1} of the landing page: the titles over the chart start at different heights or take more than two lines`);
			if (size === "computer" && (state.titles !== [1, 2, 2, 3][step] || state.tall.some((tall) => tall < 800))) problems.push(`${where()}: screen ${step + 1} of the landing page has ${state.titles} titles over the chart and screens ${state.tall} tall`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-screen-${step + 1}.png`) });
		}
		const all = await page.evaluate(() => document.querySelectorAll(".scene .n:not(.leaf)").length);
		if (!(counts[0] < counts[1] && counts[1] < counts[2] && counts[2] < counts[3] && counts[3] === all)) problems.push(`${where()}: the chart of the landing page shows ${counts} boxes screen by screen, of ${all}`);
		if (size === "computer") {
			// Under the pointer: the argument over the words, clear of the chart, and the chart marking it with what it rests on.
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.waitForTimeout(1500);
			await page.locator('.scene .n[data-of~="only-justice"][data-of~="escape-unjust"] a').hover();
			await page.waitForTimeout(500);
			const laid = await page.evaluate(() => {
				const veil = document.querySelector(".peek.shown");
				// The numbers on the chart: how many are under 5px tall, off the middle of their box by more than a pixel, or wider than the box.
				const lens = () =>
					[...document.querySelectorAll(".scene text.num")].filter((mark) => {
						const text = mark.getBoundingClientRect();
						const box = mark.parentNode.querySelector("rect").getBoundingClientRect();
						return text.height < 5 || text.width > box.width + 1 || Math.abs(text.left + text.right - box.left - box.right) > 2 || Math.abs(text.top + text.bottom - box.top - box.bottom) > 2;
					}).length;
				const left = Math.min(...[...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect().left));
				const of = (name) => [...new Set([...document.querySelectorAll(`.scene .${name}`)].flatMap((cell) => cell.dataset.of.split(" ")))];
				return veil && { steps: veil.querySelectorAll(".steps > li").length, at: veil.querySelectorAll(".steps > .at").length, numbers: [...document.querySelectorAll(".scene text.num")].map((span) => span.textContent).sort().join(""), cramped: lens(), clear: veil.getBoundingClientRect().right <= left, over: veil.getBoundingClientRect().left <= document.querySelector(".screen .words").getBoundingClientRect().left, here: of("here"), rests: of("rests") };
			});
			if (!laid || laid.steps !== 5 || laid.numbers !== "12345" || laid.cramped || laid.at !== 1 || !laid.clear || !laid.over || !laid.here.includes("only-justice") || !laid.rests.includes("injustice-harms-doer") || laid.rests.includes("no-retaliation")) problems.push(`${where()}: under the pointer the chart of the landing page and the argument over the words: ${JSON.stringify(laid)}`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-pointer.png`) });
			await page.mouse.move(5, 300);
			await page.waitForTimeout(500);
			if ((await page.locator(".peek.shown").count()) || (await seen()).marked.length) problems.push(`${where()}: after the pointer has left, the argument stays over the words or the chart stays marked`);
			for (const id of ["no-wrong-worth-it", "injustice-harms-doer"]) {
				await page.evaluate((id) => document.querySelector(`[data-reads="${id}"]`).scrollIntoView({ block: "center" }), id);
				await page.waitForTimeout(1500);
				const state = await seen();
				const text = await page.evaluate(() => document.querySelector(".split .column").getBoundingClientRect().right);
				const left = await page.evaluate(() => Math.min(...[...document.querySelectorAll(".scene .n rect")].map((rect) => rect.getBoundingClientRect().left)));
				// The first example rests on an argument that another statement, far off, rests on too: that statement is marked as a second drawing.
				const copies = await page.evaluate(() => [...document.querySelectorAll(".scene .copy")].map((cell) => cell.dataset.of));
				if (id === "no-wrong-worth-it" && (copies.join() !== "never-do-wrong injustice-harms-doer" || (await page.locator(".scene .copy.rests, .scene .copy.here").count()))) problems.push(`${where()}: beside the example the chart marks as second drawings: ${copies}`);
				if (!state.marked.includes(id) || state.boxes >= all || state.boxes < 50 || state.over || state.out || left < text) problems.push(`${where()}: beside the example the chart marks ${state.marked}, shows ${state.boxes} boxes, ${state.over} over another, ${state.out} off the screen, and starts at ${Math.round(left)}px where the text ends at ${Math.round(text)}px`);
				if (id === "no-wrong-worth-it") await page.screenshot({ path: path.join(shots, `${name}-${size}-example.png`) });
			}
			// The question of the second example and the name of each answer lead to their own places on the page of the work.
			const leads = await page.evaluate(() => [...document.querySelectorAll(".example .asks a, .example .side > .aim a")].map((link) => link.getAttribute("href")));
			if (leads.join() !== "/plato/crito/#injustice-harms-doer~q0,/plato/crito/#injustice-harms-doer~q0.0,/plato/crito/#injustice-harms-doer~q0.1") problems.push(`${where()}: the question and the answers of the second example lead to ${leads}`);
			// Each answer under the question of the second example has a box of its own, and the mark moves to that box while the answer is read.
			for (const form of ["injustice-harms-doer~q0.0", "injustice-harms-doer~q0.1"]) {
				await page.evaluate((form) => document.querySelector(`[data-reads="${form}"] .so`).scrollIntoView({ block: "center" }), form);
				await page.waitForTimeout(1500);
				const red = await page.evaluate(() => [...new Set([...document.querySelectorAll(".scene .here")].map((cell) => cell.dataset.own))].join());
				const premises = await page.evaluate(() => document.querySelectorAll(".scene .leaf.here:not(.gone)").length);
				if (red !== form || !premises) problems.push(`${where()}: while the answer ${form} is read, the chart marks ${red || "nothing"}`);
			}
			// Selected text on a black conclusion is shown in the colours the other way round.
			const picked = await page.evaluate(() => {
				const so = document.querySelector(".example .steps .so");
				const style = getComputedStyle(so, "::selection");
				return { ground: style.backgroundColor, box: getComputedStyle(so).backgroundColor };
			});
			if (picked.ground === picked.box) problems.push(`${where()}: selected text on a conclusion has the colour of the conclusion, ${picked.ground}`);
			// A link in the text under the chart still answers, and a click beside a box follows the box.
			const link = page.locator(".example .card-title a").first();
			await link.scrollIntoViewIfNeeded();
			await link.click();
			await page.waitForLoadState();
			if (new URL(page.url()).pathname + new URL(page.url()).hash !== "/plato/crito/#no-wrong-worth-it") problems.push(`${where()}: a link beside the chart leads to ${page.url()}`);
			await page.goto(origin + current);
			await page.waitForTimeout(600);
			const spot = await page.locator(".scene .n:not(.gone) rect").last().boundingBox();
			await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height + 2);
			await page.waitForURL("**/plato/crito/**", { timeout: 4000 }).catch(() => {});
			if (!new URL(page.url()).pathname.startsWith("/plato/crito/")) problems.push(`${where()}: a click near a box of the chart leads to ${page.url()}`);
			// Scrolled back to the top, the chart shows the first screen again.
			await page.goto(origin + current);
			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
			await page.waitForTimeout(600);
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.waitForTimeout(1500);
			if ((await seen()).boxes !== counts[0]) problems.push(`${where()}: scrolled back to the top, the chart shows ${(await seen()).boxes} boxes, not ${counts[0]}`);
		} else {
			// Opened from the bar at the top of the page, the chart shows the main forms only, as beside the text; a pressed box
			// brings in the entries of its argument, with every box tall enough to be told apart and above the argument laid under the chart.
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.waitForTimeout(500);
			const early = page.locator(".tab-chart");
			await (touch ? early.tap() : early.click());
			await page.waitForTimeout(700);
			const grey = await page.evaluate(() => document.querySelectorAll(".scene .n.other:not(.gone)").length);
			const pick = page.locator('.scene .n[data-show="agreement"]:not(.gone) rect').first();
			await (touch ? pick.tap() : pick.click());
			await page.waitForTimeout(900);
			const top = await page.evaluate(() => {
				const veil = document.querySelector(".peek.shown.tap")?.getBoundingClientRect();
				const boxes = [...document.querySelectorAll(".scene .n:not(.gone) rect")].map((rect) => rect.getBoundingClientRect());
				return veil ? { others: document.querySelectorAll(".scene .n.other:not(.gone)").length, under: boxes.filter((rect) => rect.bottom > veil.top).length, least: Math.round(Math.min(...boxes.map((rect) => rect.height)) * 10) / 10 } : null;
			});
			if (grey || !top || !top.others || top.under || top.least < 4) problems.push(`${where()}: the chart opened from the bar at the top of the page shows ${grey} entries before a box is pressed, and then ${JSON.stringify(top)}`);
			await page.screenshot({ path: path.join(shots, `${name}-${size}-chart-top-pinned.png`) });
			await (touch ? early.tap() : early.click());
			await page.waitForTimeout(1200);
			const closed = await page.evaluate(() => ({ open: document.querySelectorAll(".scene.open, .peek.shown").length, boxes: document.querySelectorAll(".scene .n:not(.gone)").length }));
			if (closed.open || closed.boxes !== counts[0]) problems.push(`${where()}: after the chart opened from the bar is closed at the top of the page: ${JSON.stringify(closed)}, and the first screen has ${counts[0]} boxes`);
			// On a narrow screen the chart leaves with the screens, and the tab of the bar opens it again, whole, with the example marked.
			await page.evaluate(() => document.querySelector('[data-reads="no-wrong-worth-it"]').scrollIntoView({ block: "center" }));
			await page.waitForTimeout(400);
			const gone = await page.evaluate(() => document.querySelector(".scene").getBoundingClientRect().bottom <= document.querySelector(".top").getBoundingClientRect().bottom + 1);
			if (!gone) problems.push(`${where()}: the chart still covers the text after the screens`);
			const tab = page.locator(".tab-chart");
			await (touch ? tab.tap() : tab.click());
			await page.waitForTimeout(200);
			await page.waitForTimeout(400);
			const panel = await page.evaluate(() => ({ shown: document.querySelectorAll(".scene.open").length > 0 && document.querySelectorAll(".scene .n:not(.gone):not(.leaf):not(.other)").length === document.querySelectorAll(".scene .n:not(.leaf):not(.other)").length, marked: [...new Set([...document.querySelectorAll(".scene .here")].flatMap((cell) => cell.dataset.of.split(" ")))] }));
			if (!panel.shown || !panel.marked.includes("no-wrong-worth-it")) problems.push(`${where()}: the chart opened from the bar is ${panel.shown ? "shown" : "hidden"} and marks ${panel.marked}`);
		}

		// A link to the words of a screen of the landing page stops where the chart and the bar leave them free.
		for (const id of ["the-other-arguments-of-the-work", "where-scholars-disagree", "questions-about-the-work"]) {
			current = `/?${id}#${id}`;
			await page.goto(origin + current);
			await page.waitForTimeout(900);
			const stands = await page.evaluate((id) => {
				const heading = document.getElementById(id).getBoundingClientRect();
				const scene = document.querySelector(".scene");
				const beside = matchMedia("(min-width: 72em)").matches;
				const foot = (beside ? document.querySelector(".top") : scene).getBoundingClientRect().bottom;
				return { over: Math.round(heading.top - foot), below: Math.round(window.innerHeight - heading.bottom) };
			}, id);
			if (stands.over < 0 || stands.below < 0) problems.push(`${where()}: the heading is covered or out of view: ${JSON.stringify(stands)}`);
		}

		// A word leads to the place that explains it, with a button back, also after the way back of the browser itself.
		current = "/limitations/";
		await page.goto(origin + current);
		const word = page.locator('.full-arg a[href="#term-map"]').first();
		for (const time of ["first", "second"]) {
			await word.scrollIntoViewIfNeeded();
			await word.click();
			await page.waitForTimeout(1200);
			const buttons = await page.evaluate(() => [...document.querySelectorAll(".back")].filter((b) => !b.hidden).length);
			if (buttons !== 1 || !page.url().endsWith("#term-map")) problems.push(`${where()}: after the ${time} press on a word ${buttons} buttons lead back, at ${page.url()}`);
			await page.goBack();
			await page.waitForTimeout(700);
		}

		// A number leads to its reference on the same page and the reference to its work; the buttons lead back, one step at a time.
		current = "/plato/crito/";
		await page.goto(origin + current);
		const cite = page.locator(".full-arg:has(#escape-unjust) .cite").first();
		await cite.scrollIntoViewIfNeeded();
		const before = await page.evaluate(() => window.scrollY);
		await cite.click();
		// A far place is reached by a change of the view, which takes over half a second and takes every press meanwhile.
		await page.waitForTimeout(900);
		const jumped = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY, backs: [...document.querySelectorAll(".back")].filter((b) => !b.hidden).length }));
		if (!jumped.hash.startsWith("#ref-") || Math.abs(jumped.y - before) < 500) problems.push(`${where()}: the number does not lead to its reference`);
		if (jumped.backs !== 1) problems.push(`${where()}: ${jumped.backs} buttons lead back, not one`);
		await page.screenshot({ path: path.join(shots, `${name}-${size}-reference.png`) });
		const reference = page.locator(jumped.hash);
		await reference.locator('a[href^="#src-"]').click();
		await page.waitForTimeout(900);
		const work = await page.evaluate(() => ({ hash: location.hash, backs: [...document.querySelectorAll(".back")].filter((b) => !b.hidden).length }));
		if (!work.hash.startsWith("#src-") || work.backs !== 2) problems.push(`${where()}: the reference does not lead to its work and back (${work.hash}, ${work.backs} buttons)`);
		await page.screenshot({ path: path.join(shots, `${name}-${size}-work.png`) });
		await page.locator(`${work.hash} .back`).click();
		await page.waitForTimeout(900);
		const inView = (locator) =>
			locator.evaluate((el) => {
				const box = el.getBoundingClientRect();
				return box.top > 0 && box.bottom < window.innerHeight;
			});
		if (!(await inView(reference.locator('a[href^="#src-"]')))) problems.push(`${where()}: the button under a work does not lead back to the reference`);
		await reference.locator(".back").click();
		await page.waitForTimeout(500);
		const returned = await page.evaluate(() => ({ y: window.scrollY, backs: [...document.querySelectorAll(".back")].filter((b) => !b.hidden).length }));
		if (!(await inView(cite))) problems.push(`${where()}: the button does not lead back to the place of the number (scroll ${returned.y}, before ${before})`);
		if (returned.backs) problems.push(`${where()}: the button stays after leading back`);
		await context.close();
	}
	await browser.close();
}

// Without scripts, on a very small phone and on a phone on its side.
if (!only || only === "special") {
	const browser = await chromium.launch();
	for (const [name, options] of Object.entries({
		"no scripts": { javaScriptEnabled: false },
		"a very small phone": { viewport: { width: 320, height: 520 } },
		"a phone on its side": { viewport: { width: 844, height: 390 } },
	})) {
		const context = await browser.newContext({ viewport: { width: 390, height: 664 }, ...options });
		const page = await context.newPage();
		for (const address of ["/", ...works, "/legal/"]) {
			await page.goto(origin + address);
			await page.waitForTimeout(200);
			const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 0);
			const bar = await page.evaluate(() => document.querySelector(".tab-works").getBoundingClientRect().bottom - document.querySelector(".top").getBoundingClientRect().bottom).catch(() => 0);
			if (bar > 1) problems.push(`${name}: ${address}: the tabs hang out of the bar`);
			if (sideways > 0) problems.push(`${name}: ${address} scrolls sideways by ${sideways}px`);
			if (!only) continue;
			await page.screenshot({ path: path.join(shots, `special-${name.replace(/ /g, "-")}-${address.replace(/\//g, "_")}.png`) });
		}
		await context.close();
	}
	await browser.close();
}

server.close();
console.log(`${pages.length} pages, ${only ?? "3 browsers"}, 2 sizes`);
console.log(problems.length ? problems.join("\n") : "no problems");
process.exit(problems.length ? 1 : 0);
