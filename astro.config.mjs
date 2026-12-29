import { defineConfig } from "astro/config";

export default defineConfig({
	site: "https://premise.conclusion.chemerysov.dev",
	trailingSlash: "always",
	build: {
		format: "directory",
		// The styles travel inside each page, so no second file can fail to load.
		inlineStylesheets: "always",
	},
	// One port for the dev server and the production preview, which fail on a
	// taken port rather than moving to another.
	server: { port: 8021 },
	devToolbar: { enabled: false },
	vite: {
		server: { strictPort: true },
		preview: { strictPort: true },
		build: {
			// Browsers back to March 2022. An older one drops a width range or a
			// nested rule whole, which breaks the page.
			cssTarget: ["chrome99", "edge99", "firefox97", "safari15.4", "ios15.4"],
		},
	},
});
