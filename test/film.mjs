// Films a move on the site frame by frame, as Chromium draws it, and lays the frames that differ side by side in one
// picture, each with its time. A page opens once, so what its first frames show is looked at, not assumed.
// Usage: node ./test/film.mjs <name> [phone] [slow]   (names: see `moves` below; no name films them all)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { serve } from "./serve.mjs";

const sharp = createRequire(createRequire(import.meta.url).resolve("astro"))("sharp");
const wanted = process.argv.slice(2).filter((word) => word !== "phone" && word !== "slow");
const phone = process.argv.includes("phone");
const slow = process.argv.includes("slow");
const out = path.resolve("test/shots");
fs.mkdirSync(out, { recursive: true });

// Each move: where it starts, what is done there, and for how long the screen is filmed afterwards.
export const moves = {
	"open-landing": { act: (page, origin) => page.goto(origin + "/", { waitUntil: "commit" }), time: 2500 },
	"open-work": { act: (page, origin) => page.goto(origin + "/plato/crito/", { waitUntil: "commit" }), time: 2500 },
	"open-work-at-place": { act: (page, origin) => page.goto(origin + "/plato/crito/#injustice-harms-doer~q0.1", { waitUntil: "commit" }), time: 2500 },
	"landing-to-answer": { from: "/", ready: (page) => page.locator(".example .side > .aim a").nth(1).scrollIntoViewIfNeeded(), act: (page) => page.locator(".example .side > .aim a").nth(1).click({ noWaitAfter: true }), time: 3000 },
	"landing-to-work": { from: "/", ready: (page) => page.locator(".work-link a").scrollIntoViewIfNeeded(), act: (page) => page.locator(".work-link a").click({ noWaitAfter: true }), time: 3000 },
	"work-to-landing": { from: "/plato/crito/", act: (page) => page.locator(".top a").first().click({ noWaitAfter: true }), time: 3000 },
	"work-link-in-text": { from: "/plato/crito/", ready: (page) => page.locator('.full-arg .steps a[href^="#"]:not(.cite):not(.term)').first().scrollIntoViewIfNeeded(), act: (page) => page.locator('.full-arg .steps a[href^="#"]:not(.cite):not(.term)').first().click({ noWaitAfter: true }), time: 2500 },
};

const { server, origin } = await serve();
// The site answers from far away: every answer of the test server waits a little, as the skill on web work asks.
const listeners = server.listeners("request");
server.removeAllListeners("request");
server.on("request", (request, response) => setTimeout(() => listeners.forEach((listener) => listener(request, response)), 60));

const browser = await chromium.launch();
for (const name of wanted.length ? wanted : Object.keys(moves)) {
	const move = moves[name];
	const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1 });
	const page = await context.newPage();
	const session = await context.newCDPSession(page);
	if (slow) await session.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
	if (move.from) {
		await page.goto(origin + move.from);
		await page.waitForTimeout(900);
		if (move.ready) await move.ready(page);
		await page.waitForTimeout(500);
	}
	const frames = [];
	session.on("Page.screencastFrame", (frame) => {
		frames.push({ data: Buffer.from(frame.data, "base64"), at: frame.metadata.timestamp });
		session.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
	});
	await session.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
	const began = Date.now() / 1000;
	await move.act(page, origin).catch(() => {});
	// A slow connection needs the time of the whole page: the page of a work is some 2 MB before it is compressed.
	await page.waitForTimeout(slow ? move.time + 11000 : move.time);
	await session.send("Page.stopScreencast");
	// Only the frames that differ from the one before, and at most sixteen of them, the first ones in full.
	const kept = [];
	for (const frame of frames) if (!kept.length || !kept.at(-1).data.equals(frame.data)) kept.push(frame);
	const shown = kept.length <= 16 ? kept : [...kept.slice(0, 2), ...kept.slice(2, -1).filter((_, i, rest) => i % Math.ceil(rest.length / 13) === 0).slice(0, 13), kept.at(-1)];
	const width = phone ? 195 : 360;
	const height = phone ? 422 : 225;
	const columns = phone ? 8 : 4;
	const tiles = await Promise.all(
		shown.map(async (frame, i) => ({
			input: await sharp(frame.data)
				.resize(width, height, { fit: "fill" })
				.composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="22"><rect width="${width}" height="22" fill="#000" opacity="0.72"/><text x="6" y="16" font-family="monospace" font-size="13" fill="#fff">${Math.round((frame.at - began) * 1000)} ms</text></svg>`), left: 0, top: height - 22 }])
				.png()
				.toBuffer(),
			left: (i % columns) * (width + 6),
			top: Math.floor(i / columns) * (height + 6),
		})),
	);
	const file = path.join(out, `film-${name}${phone ? "-phone" : ""}${slow ? "-slow" : ""}.png`);
	await sharp({ create: { width: columns * (width + 6), height: Math.ceil(shown.length / columns) * (height + 6), channels: 3, background: "#888" } })
		.composite(tiles)
		.png()
		.toFile(file);
	console.log(`${name}: ${frames.length} frames, ${kept.length} that differ, ${file}`);
	await context.close();
}
await browser.close();
server.close();
