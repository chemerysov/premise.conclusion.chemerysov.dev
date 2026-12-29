// The page of a work as a Markdown file to download.
import type { APIRoute } from "astro";
import { topics, type Topic } from "../../lib/content";
import { filePages } from "../../lib/file";
import { markdown } from "../../lib/markdown";

export const getStaticPaths = () => filePages(topics);

export const GET: APIRoute<{ topic: Topic; within: boolean }> = ({ props, site }) =>
	new Response(markdown(props.topic, site!.href, props.within), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": "attachment" } });
