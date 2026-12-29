// Puts the pointer on every link that leads to another work of the site, those inside notes included, at several window
// sizes, and fails when the chart does not name the other work beside the box that the link belongs to, when the name lies
// over a box or a line, leaves the window or reaches the text, or when it stays after the pointer has left.
//
// node ./test/abroad.mjs [chromium|webkit|firefox] [work] [shots]
import { mkdirSync } from "node:fs";
import * as playwright from "playwright";
import { pageOf, serve } from "./serve.mjs";

const [name = "chromium", only, shots] = process.argv.slice(2);
const names = { crito: "Plato’s Crito", apology: "Plato’s Apology", phaedo: "Plato’s Phaedo", euthyphro: "Plato’s Euthyphro", limitations: "Limitations" };
const sizes = [
	[1440, 900],
	[1152, 640],
	[1920, 1080],
	[1280, 1300],
];
if (shots) mkdirSync(shots, { recursive: true });
const { server, origin } = await serve();
const browser = await playwright[name].launch();
const problems = [];
let tried = 0;

async function walk(work, [width, height]) {
	const page = await browser.newPage({ viewport: { width, height } });
	page.on("pageerror", (error) => problems.push(`${work} ${width}: ${error.message}`));
	await page.goto(`${origin}${pageOf(work)}`);
	await page.waitForSelector(".scene.ready");
	const links = page.locator(Object.keys(names).filter((other) => other !== work).map((other) => `.column a[href^="${pageOf(other)}#"]:not([href*="#term-"])`).join());
	const count = await links.count();
	if (!count) problems.push(`${work}: no link to another work`);
	for (let i = 0; i < count; i++) {
		const link = links.nth(i);
		await page.mouse.move(5, height / 2);
		await link.evaluate((a) => window.scrollTo({ top: (a.closest(".note") || a).getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4, behavior: "instant" }));
		await page.waitForTimeout(300);
		// A link in a note is reached over the label of the note.
		const middle = (a) => {
			const box = a.getClientRects()[0];
			return [box.left + Math.min(6, box.width / 2), box.top + box.height / 2];
		};
		const label = await link.evaluateHandle((a) => a.closest(".note")?.querySelector(".note-label") ?? null);
		if (await label.evaluate((found) => Boolean(found))) {
			await page.mouse.move(...(await label.evaluate(middle)));
			await page.waitForTimeout(300);
		}
		await page.mouse.move(...(await link.evaluate(middle)));
		await page.waitForTimeout(750);
		const seen = await link.evaluate((a) => {
			const at = (item) => item.getBoundingClientRect();
			// A box as it is drawn, with half of its line: browsers differ in how much of the line they measure.
			const drawn = (rect) => {
				const [box, by] = [rect.getBBox(), rect.getScreenCTM()];
				const [left, top] = [box.x * by.a + by.e, box.y * by.d + by.f];
				return { left: left - 0.5, top: top - 0.5, right: left + box.width * by.a + 0.5, bottom: top + box.height * by.d + 0.5 };
			};
			const sign = document.querySelector(".abroad");
			const [ring, frame] = sign.querySelectorAll(".ring");
			const meets = (one, two) => one.left < two.right && one.right > two.left && one.top < two.bottom && one.bottom > two.top;
			const boxes = [...document.querySelectorAll(".scene .n:not(.gone)")];
			const near = at(frame);
			const text = at(sign.querySelector("text"));
			const inside = boxes.filter((box) => ring.style.display !== "none" && meets(drawn(ring), drawn(box.querySelector("rect"))));
			return {
				under: a.matches(":hover"),
				reads: a.closest("[data-reads]")?.dataset.reads,
				// The step that the link stands in, or else the last one of the argument, its conclusion; -1 for a question, which has none of its own.
				step: ((entry, own) => (own ? [...own.parentElement.children].indexOf(own) : ([...(entry?.querySelectorAll(".steps") ?? [])].find((steps) => steps.closest("[data-reads]") === entry)?.children.length ?? 0) - 1))(a.closest("[data-reads]"), a.closest(".steps > li")),
				shown: getComputedStyle(sign).opacity === "1" && getComputedStyle(sign).visibility === "visible",
				name: sign.querySelector("text").textContent,
				fits: text.left > near.left + 3 && text.right < near.right - 3 && text.top >= near.top && text.bottom <= near.bottom,
				over: boxes.filter((box) => [...box.querySelectorAll("rect, path, circle")].some((part) => getComputedStyle(part).visibility !== "hidden" && getComputedStyle(part).display !== "none" && meets(near, at(part)))).length,
				out: near.right > window.innerWidth || near.bottom > window.innerHeight || near.left < at(document.querySelector(".split .column")).right || near.top < at(document.querySelector(".top")).bottom,
				ringed: inside.map((box) => [box.dataset.own, box.dataset.show, box.classList.contains("here"), box.dataset.own === a.closest("[data-reads]")?.dataset.reads ? box.dataset.index : box.dataset.step].join(" ")),
				far: ring.style.display === "none" ? 0 : Math.round(Math.hypot(Math.max(near.left - at(ring).right, at(ring).left - near.right, 0), Math.max(near.top - at(ring).bottom, at(ring).top - near.bottom, 0))),
				peek: document.querySelectorAll(".peek.shown").length,
			};
		});
		const where = `${work} ${width}x${height}, link ${i} in ${seen.reads}`;
		tried++;
		if (shots) await page.screenshot({ path: `${shots}/${work}-${width}-${String(i).padStart(2, "0")}-${(seen.reads ?? "text").replace("~", "_")}.png` });
		// In the smallest window the free paper between two trees is narrower than the name, which then stands further off.
		const right = seen.under && seen.shown && Object.values(names).includes(seen.name) && seen.name !== names[work] && seen.fits && !seen.over && !seen.out && !seen.peek && seen.far < (width < 1200 ? 240 : 160);
		const ringed = seen.reads ? seen.ringed.length === 1 && seen.ringed[0].includes(seen.reads) && seen.ringed[0].endsWith(`true ${seen.step}`) : !seen.ringed.length;
		if (!right || !ringed) problems.push(`${where}: ${JSON.stringify(seen)}`);
		await page.mouse.move(5, height / 2);
		await page.waitForTimeout(330);
		if (await page.evaluate(() => getComputedStyle(document.querySelector(".abroad")).visibility !== "hidden")) problems.push(`${where}: the name stays after the pointer has left`);
	}
	await page.close();
}

const works = Object.keys(names).filter((work) => !only || work === only);
await Promise.all(sizes.flatMap((size) => works.map((work) => walk(work, size))));
await browser.close();
server.close();
console.log(`${name}: ${tried} links to other works tried`);
for (const problem of problems) console.log(problem);
process.exitCode = problems.length ? 1 : 0;
