// The page of a survey as a Markdown file to download, made like that of a work.
import { surveys } from "../lib/content";
import { filePages } from "../lib/file";

export { GET } from "./plato/[file].md";
export const getStaticPaths = () => filePages(surveys);
