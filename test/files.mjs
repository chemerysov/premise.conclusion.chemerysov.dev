// Compares every file that the page of a work can be downloaded as with the
// page, in ./dist/, and fails when a file leaves out a piece of text that the
// page has, or when a file with the notes in the text has a note apart from its
// label. A PDF also fails when a sheet is nearly empty or ends early or has
// text outside its margins, or when the file is damaged; a Markdown file when a
// link leads to no heading or a sign of Markdown shows in the text.
// Needs poppler (pdftotext) and qpdf.
//   node ./test/files.mjs
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { chromium } from "playwright";

// The Markdown reader that comes with Astro.
const inside = (from, name) => createRequire(realpathSync(from)).resolve(name);
const { markdownToHtml } = await import(inside(inside("./node_modules/astro/package.json", "@astrojs/markdown-satteri"), "satteri"));

const run = async (name, ...args) => (await promisify(execFile)(name, args, { encoding: "utf8", maxBuffer: 1 << 28 })).stdout;
// Letters only: a line break, a hyphen or the number of a page between two words does not count.
const letters = (text) => text.normalize("NFC").replace(/[^\p{L}]/gu, "");
const problems = [];
const browser = await chromium.launch();

// The text of the page in pieces, and each note as its label with its text.
async function textOf(name) {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await page.goto(`file://${process.cwd()}/dist/${name}/index.html`);
	// The title is divided on the cover, the notice speaks of pages, and the line under "Works used" is not needed in a file.
	const text = await page.evaluate(() => {
		const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
		const pieces = [];
		while (walker.nextNode()) if (!walker.currentNode.parentElement.closest("script, style, template, .crumbs, .back, .scene, .peeks, [hidden], h1, .notice, #works + .small")) pieces.push(walker.currentNode.data);
		return { pieces, notes: [...document.querySelectorAll("main .note")].map((note) => note.textContent) };
	});
	await page.close();
	return text;
}
function compare(file, has, wants) {
	let missing = 0;
	for (const piece of wants) {
		const wanted = letters(piece);
		if (wanted.length < 4 || has.includes(wanted)) continue;
		// A piece that the foot of a sheet divides: its longest beginning, and what follows elsewhere.
		let at = wanted.length - 1;
		while (at > 3 && !has.includes(wanted.slice(0, at))) at--;
		if (at > 3 && has.includes(wanted.slice(at))) continue;
		if (missing++ < 12) problems.push(`${file}: not in the file: ${piece.trim().slice(0, 160)}`);
	}
	return `${wants.length} pieces of text compared, ${missing} missing`;
}

async function pdf(file, wants) {
	const path = `./dist/${file}`;
	const [, raw, boxes] = await Promise.all([
		run("qpdf", "--check", path).catch((error) => problems.push(`${file}: ${error.stdout}`)),
		// The sheet without its head and foot, in points, and once whole.
		run("pdftotext", "-raw", "-y", "54", "-x", "0", "-W", "596", "-H", "741", path, "-"),
		run("pdftotext", "-bbox", path, "-"),
	]);
	const body = raw.split("\f").slice(0, -1);
	body.forEach((sheet, i) => i > 0 && i < body.length - 1 && letters(sheet).length < 120 && problems.push(`${file}: sheet ${i + 1} is nearly empty`));
	// How far down the lowest word of a sheet stands; the last sheet may end early.
	const words = boxes.split("<page ").slice(1);
	words.forEach((sheet, i) => {
		const foot = Math.max(...[...sheet.matchAll(/yMax="([\d.]+)"/g)].map((m) => +m[1]).filter((y) => y < 795));
		if (i > 1 && i < words.length - 1 && (795 - foot) / 2.835 > 62) problems.push(`${file}: sheet ${i + 1} ends ${Math.round((795 - foot) / 2.835)} mm early`);
	});
	for (const [, x, y] of boxes.matchAll(/xMax="([\d.]+)" yMax="([\d.]+)"/g)) if (x > 556 || y > 820) problems.push(`${file}: text outside the margins at ${x}, ${y}`);
	console.log(`${file}: ${body.length} sheets, ${compare(file, letters(body.join(" ")), wants)}`);
}

async function markdown(file, wants) {
	const { html } = markdownToHtml(readFileSync(`./dist/${file}`, "utf8"));
	const page = await browser.newPage({ javaScriptEnabled: false });
	await page.setContent(html);
	const state = await page.evaluate(() => {
		const all = (selector) => [...document.querySelectorAll(selector)];
		// The address that GitHub and VS Code give a heading.
		const seen = new Map();
		const places = new Set(all("[id]").map((element) => element.id));
		for (const heading of all("h1, h2, h3, h4")) {
			const slug = heading.textContent.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
			places.add(seen.has(slug) ? `${slug}-${seen.get(slug)}` : slug);
			seen.set(slug, (seen.get(slug) ?? 0) + 1);
		}
		const footnotes = document.querySelector("[data-footnotes]");
		for (const mark of all("sup, [data-footnote-backref]")) mark.remove();
		const text = document.body.textContent;
		return {
			text,
			dead: all('a[href^="#"]').map((link) => decodeURIComponent(link.getAttribute("href").slice(1))).filter((place) => !places.has(place)),
			signs: text.match(/.{0,30}(\*\*|\]\(|\[\^|\\|<\/?a\b).{0,30}/g) ?? [],
			lists: all("ol > li").length,
			footnotes: footnotes ? footnotes.querySelectorAll("li").length : 0,
		};
	});
	await page.close();
	for (const place of new Set(state.dead)) problems.push(`${file}: a link leads to no heading: ${place}`);
	for (const sign of state.signs.slice(0, 8)) problems.push(`${file}: a sign of Markdown shows: ${sign}`);
	if (!state.footnotes) problems.push(`${file}: there are no references`);
	console.log(`${file}: ${state.footnotes} references, ${compare(file, letters(state.text), wants)}`);
}

await Promise.all(
	[
		"limitations",
		...readdirSync("./dist/plato", { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map(({ name }) => `plato/${name}`),
	].map(async (name) => {
		const text = await textOf(name);
		for (const within of [false, true])
			for (const [ending, read] of [["pdf", pdf], ["md", markdown]]) {
				const file = `${name}${within ? "-notes-in-text" : ""}.${ending}`;
				if (existsSync(`./dist/${file}`)) await read(file, within ? [...text.pieces, ...text.notes] : text.pieces);
				else problems.push(`${file}: there is no such file`);
			}
	}),
);
await browser.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : "no problems");
process.exit(problems.length ? 1 : 0);
