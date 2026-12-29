// The page of a work as a PDF: the content of ./book.ts set in sheets by
// ../pdf/work.typ. What a link leads to has the number of its sheet, and every
// argument has the chart of the work beside it with its own boxes marked.

import { deflateSync } from "node:zlib";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import template from "../pdf/work.typ?raw";
import { content, written } from "./book";
import type { Topic } from "./content";

// `inside` writes every remark out under the step it belongs to; without it the remarks stand beside the text.
export function pdf(topic: Topic, site: string, inside: boolean): Buffer {
	const compiler = NodeCompiler.create({ workspace: process.cwd(), fontArgs: [{ fontPaths: ["./src/pdf/fonts"] }] });
	const data = JSON.stringify(content(topic, site));
	const made = compiler.compile({ mainFileContent: template, inputs: { data, notes: inside ? "inside" : "beside" } });
	if (!made.result) {
		made.printErrors();
		throw new Error(`${topic.slug}: the PDF could not be set`);
	}
	return pack(compiler.pdf(made.result, { creationTimestamp: Date.parse(`${written()}T12:00:00Z`) / 1000 }));
}

// The typesetter writes the tens of thousands of small objects of a PDF (every
// link, every tag for a screen reader) one by one as plain text. Packed into
// compressed streams, as PDF 1.5 allows, they take a quarter of the room.
function pack(file: Buffer): Buffer {
	const raw = file.toString("latin1");
	const start = Number(raw.match(/startxref\s+(\d+)\s+%%EOF\s*$/)?.[1]);
	const table = raw.slice(start).match(/^xref\s+0 (\d+)\s+([\s\S]*?)trailer\s*<<([\s\S]*)>>\s*startxref/);
	if (!table) return file;
	const size = Number(table[1]);
	const offsets = [...table[2].matchAll(/(\d{10}) (\d{5}) ([fn])/g)].map((m, id) => ({ id, at: Number(m[1]), used: m[3] === "n" }));
	const inOrder = offsets.filter((entry) => entry.used).sort((a, b) => a.at - b.at);
	const out: Buffer[] = [];
	let length = 0;
	const write = (part: Buffer | string) => {
		const bytes = typeof part === "string" ? Buffer.from(part, "latin1") : part;
		out.push(bytes);
		length += bytes.length;
	};
	// Where every object ends up: [1, offset] on its own, [2, stream, place] in a stream.
	const places: [number, number, number][] = Array.from({ length: size }, () => [0, 0, 0]);
	const small: { id: number; body: string }[] = [];
	write(file.subarray(0, inOrder[0].at));
	inOrder.forEach(({ id, at }, i) => {
		const end = inOrder[i + 1]?.at ?? start;
		const body = raw.slice(at, end).match(/^\d+ 0 obj\s*([\s\S]*?)\s*endobj\s*$/)?.[1];
		if (body === undefined) throw new Error(`object ${id} of the PDF cannot be read`);
		if (body.endsWith("endstream")) {
			places[id] = [1, length, 0];
			write(file.subarray(at, end));
		} else small.push({ id, body });
	});
	const stream = (id: number, head: string, content: Buffer) => {
		places[id] = [1, length, 0];
		const packed = deflateSync(content, { level: 9 });
		write(`${id} 0 obj\n<<${head}/Filter/FlateDecode/Length ${packed.length}>>\nstream\n`);
		write(packed);
		write("\nendstream\nendobj\n");
	};
	for (let i = 0; i < small.length; i += 200) {
		const group = small.slice(i, i + 200);
		const id = places.length;
		let at = 0;
		const index = group.map((object, n) => {
			places[object.id] = [2, id, n];
			const entry = `${object.id} ${at}`;
			at += object.body.length + 1;
			return entry;
		});
		const head = `${index.join(" ")}\n`;
		stream(id, `/Type/ObjStm/N ${group.length}/First ${head.length}`, Buffer.from(head + group.map((object) => object.body).join("\n"), "latin1"));
	}
	const id = places.length;
	const end = length;
	places.push([1, end, 0]);
	const rows = Buffer.alloc(places.length * 7);
	places.forEach(([kind, a, b], n) => {
		rows.writeUInt8(kind, n * 7);
		rows.writeUInt32BE(a, n * 7 + 1);
		rows.writeUInt16BE(b, n * 7 + 5);
	});
	const trailer = table[3].replace(/\/Size\s+\d+/, "").trim();
	stream(id, `/Type/XRef/Size ${places.length}/W[1 4 2]${trailer}`, rows);
	write(`startxref\n${end}\n%%EOF\n`);
	return Buffer.concat(out);
}
