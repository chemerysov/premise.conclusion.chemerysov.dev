// The page of a work as a PDF to download, sent as nginx.conf sends it.
import type { APIRoute } from "astro";
import { topics, type Topic } from "../../lib/content";
import { filePages } from "../../lib/file";
import { pdf } from "../../lib/pdf";

export const getStaticPaths = () => filePages(topics);

export const GET: APIRoute<{ topic: Topic; within: boolean }> = ({ props, site }) =>
	new Response(new Uint8Array(pdf(props.topic, site!.href, props.within)), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": "attachment" } });
