import type { APIRoute } from "astro";
import { surveys, topics } from "../lib/content";

// Every page but the 404.
const paths = ["/", "/works/", ...[...topics, ...surveys].map((topic) => topic.base), "/legal/"];

export const GET: APIRoute = ({ site }) =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
			.map((path) => `\t<url><loc>${new URL(path, site)}</loc></url>`)
			.join("\n")}\n</urlset>\n`,
		{ headers: { "Content-Type": "application/xml" } },
	);
