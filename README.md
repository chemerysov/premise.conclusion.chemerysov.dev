# premise.conclusion.chemerysov.dev

The arguments of Plato's Euthyphro, Apology, Crito and Phaedo as short premises and conclusions, presented as a website at [premise.conclusion.chemerysov.dev](https://premise.conclusion.chemerysov.dev). Every premise names the passage of Plato or the scholars it comes from, or is marked as stated by nobody. A survey, the page Limitations, sets out in the same form what scholars say for and against writing arguments out this way. Built with Astro.

`plato/arguments/` and `survey/arguments/` hold the arguments, the running text, the references and the sources of each page, in YAML. The comments at the head of the files in `plato/arguments/02-crito/` explain the format. `plato/logic/` and `survey/logic/` hold every argument translated into logic twice, by two AI translators that do not see each other's work, following `tools/logic/translate.md`. From each translation the solver [Z3](https://github.com/Z3Prover/z3) decides whether the conclusions follow and whether every premise is needed.

The notes taken from the scholarly works, and the works themselves, are not in the repository, since most of the works are in copyright.

## Local

```
pnpm install
pnpm dev          # http://localhost:8021
pnpm build
pnpm preview      # http://localhost:8021, when the dev server is not running
```

`pnpm build` first runs `pnpm logic`, the check with Z3, and stops on an argument that does not hold, a broken link or a missing source. It also sets each page as a PDF, with [Typst](https://typst.app), and as Markdown. `pnpm check` checks the length and wording of the arguments. A step that is reworded has to be translated into logic again (`tools/logic/translations.mjs`).

The scripts in `test/` check the built site in Chromium, WebKit and Firefox, each as its first lines describe:

```
pnpm exec playwright install      # once
node ./test/pages.mjs
```

`test/files.mjs`, which compares the PDF and Markdown files with the pages, also needs poppler and qpdf.

## Deploy

`./deploy.sh` has the workflow build the site and the image on GitHub, then runs the image on the server, using shared steps kept in a private repository.

## Use of AI

The arguments are condensed from the works cited by Claude, an AI model developed by Anthropic, and no expert has checked them. The [legal notice](https://premise.conclusion.chemerysov.dev/legal/) says which works the AI may read and on what legal basis, and how an author or publisher can have a work removed. Development of the code is assisted by Claude as well. Commits containing AI-generated code or text end with an `Assisted-by` trailer.

## License

The code is under the MIT License. The arguments, their translations into logic and the texts of the site are © 2026 Andrii Chemerysov, all rights reserved. The quotations from Plato are from translations by Benjamin Jowett, which are out of copyright, and the works cited belong to their authors and publishers. The fonts are under the SIL Open Font License, beside them in `public/fonts/` and `src/pdf/fonts/`.
