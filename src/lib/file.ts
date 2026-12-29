// The files that the page of a work can be downloaded as: their addresses, and
// the names they get on the disk of the reader. Apart from ./book.ts, so that a
// page that links to the files does not load the typesetter.
import type { Topic } from "./content";

type Format = "pdf" | "md";
// The ending of the address of a file in which the notes are written out in the text.
const inside = "-notes-in-text";

export const filePath = (topic: Topic, format: Format, within: boolean) => `${topic.base.slice(0, -1)}${within ? inside : ""}.${format}`;
const fileName = (topic: Topic, format: Format, within: boolean) => `${topic.title}${within ? ", notes in the text" : ""}, Premise Conclusion.${format}`;

// The choice under "Download". A note is what opens on the page under its label.
export interface Download {
	format: string;
	files: { words: string; href: string; name: string }[];
}
export const downloads = (topic: Topic): Download[] =>
	(
		[
			["pdf", "PDF", "Notes beside the text"],
			["md", "Markdown", "Notes at the end"],
		] as const
	).map(([format, name, apart]) => ({
		format: name,
		files: [false, true].map((within) => ({ words: within ? "Notes in the text" : apart, href: filePath(topic, format, within), name: fileName(topic, format, within) })),
	}));

// One page of the site for each file of a format: [file].pdf.ts and [file].md.ts in ../pages/ and ../pages/plato/.
export const filePages = (topics: Topic[]) =>
	topics.flatMap((topic) => [false, true].map((within) => ({ params: { file: `${topic.slug}${within ? inside : ""}` }, props: { topic, within } })));
