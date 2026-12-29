// What stands near the top of every page and file that presents scholarship.
// `thing` is what the reader has before them, a page or a text. What the AI does
// is said before which works the AI may read; only where the page has just
// said so itself (`told`) is the sentence left out.
import type { Text } from "./book";

export const notice = (thing: "page" | "text", site = "", told = false): Text => [
	`No expert has reviewed this ${thing}, and the ${thing} does not represent the latest or the full scholarship on its subject. ${told ? "" : "In this project, an AI reads the works of philosophers and scholars and condenses the arguments found there into premises and conclusions. "}The AI may read only works that meet certain copyright conditions: see the `,
	{ url: `${site}/legal/#reading`, words: "legal notice" },
	". Much of the scholarship on the subject therefore could not be read, and appears only as the works read report it, or not at all.",
];
