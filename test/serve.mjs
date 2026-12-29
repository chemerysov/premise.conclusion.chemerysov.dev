// Serves the built site on a port the system picks, so that checks never
// touch the port of the dev server.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";

// The address of the page of a work, or of the survey, by its short name.
export const pageOf = (work) => (work === "limitations" ? "/limitations/" : `/plato/${work}/`);

const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".js": "text/javascript", ".woff2": "font/woff2", ".pdf": "application/octet-stream", ".md": "text/markdown; charset=utf-8" };

// `wait` holds every answer back by so many milliseconds; `drip` sends a page in pieces of 48 KB, one every so many
// milliseconds, as a long page arrives over a real connection.
export function serve(dir = path.resolve(process.cwd(), "dist"), { wait = 0, drip = 0 } = {}) {
	const server = http.createServer((request, response) => {
		if (wait && !request.waited) {
			request.waited = true;
			return void setTimeout(() => server.emit("request", request, response), wait);
		}
		let file = path.join(dir, decodeURIComponent(new URL(request.url, "http://x").pathname));
		if (file.endsWith(path.sep)) file = path.join(file, "index.html");
		if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
			response.writeHead(404, { "content-type": types[".html"] });
			response.end(fs.readFileSync(path.join(dir, "404.html")));
			return;
		}
		response.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream", ...(/\.(pdf|md)$/.test(file) && { "content-disposition": "attachment" }) });
		const body = fs.readFileSync(file);
		if (!drip || path.extname(file) !== ".html") return void response.end(body);
		let sent = 0;
		const next = () => {
			response.write(body.subarray(sent, sent + 48 * 1024));
			sent += 48 * 1024;
			if (sent >= body.length) response.end();
			else setTimeout(next, drip);
		};
		next();
	});
	return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}
