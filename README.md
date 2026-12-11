# GalleyTeX

Word (.docx) → LaTeX manuscript typesetting with author-in-the-loop proofreading, for
journals and conferences whose authors write in Word and whose production runs on LaTeX.

[![CI](https://github.com/SHELLY000/wordtolatexZL/actions/workflows/ci.yml/badge.svg)](https://github.com/SHELLY000/wordtolatexZL/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![DOI](https://zenodo.org/badge/1358810083.svg)](https://doi.org/10.5281/zenodo.22692707)

## Why

Most authors submitting to small conferences and starting journals write in Word and do not
know LaTeX. Editorial offices that typeset in LaTeX therefore either re-key manuscripts or
run a converter and hand-fix its output. Existing converters (Pandoc, Writer2LaTeX,
commercial add-ins) stop at a `.tex` file: they do not target a journal template, do not
tell the author what was lost, and give a non-LaTeX author nothing they can correct.

GalleyTeX closes that loop. It converts the manuscript in the browser, shows the author every
recognised block — headings, paragraphs, **equations as editable LaTeX**, tables, figures,
references — next to a template-formatted preview, lets them fix what the converter got wrong
and exports a LaTeX project. The equation converter reads Word OMML and supported WPS
legacy formulas. Unconverted equation previews, native Word charts and unsupported image
formats may appear as visible placeholders. Review the checklist and
compile the exported project with XeLaTeX to verify the result.

## Two ways to run it

| | For | How |
|---|---|---|
| **`galleytex_studio.html`** | Authors and editors, no install | Open the file in a browser. Everything runs locally; nothing is uploaded. |
| **`scripts/headless_run.js`** | Editorial platforms, batch runs, CI | `node scripts/headless_run.js galleytex_studio.html paper.docx out/` — same code path, no browser. |

The single HTML file is built from `src/`, `vendor/` and `templates/` (`npm run build`); it
bundles mammoth.js, JSZip, KaTeX and the ACM `acmart` template (see `vendor/LICENSES.md`).

## Install

Nothing to install for the web app: download `galleytex_studio.html` from the latest release
and open it. For the headless runner, tests and builds:

```bash
git clone https://github.com/SHELLY000/wordtolatexZL
cd wordtolatexZL && npm ci
npm run build        # -> galleytex_studio.html
npm test             # unit, interface-string, pipeline and regression tests (needs Node 18+)
```

XeLaTeX (TeX Live) is only needed to compile the exported projects.

The [online demo](https://shelly000.github.io/wordtolatexZL/galleytex_studio.html)
uses the HTML on the main branch. For a matched release, attach the same freshly built
HTML to the tag and serve it on GitHub Pages. Compare the SHA-256 of the two downloads.


## Quick start

The full manual is `GalleyTeX_USER_MANUAL.md`; a Chinese manual covering the author- and editor-facing sections is `docs/USER_MANUAL_zh.md`. The interface is English by default; the **EN / 中文** switch
in the header changes it to Simplified Chinese.

1. Open `galleytex_studio.html`. The initial layout is **Two columns (sigconf)** with the
   GAITDI 2026 venue settings. You can edit the venue details or change the layout.
2. Upload the `.docx`. The left panel lists the recognised title, authors, abstract, keywords
   and every body block with its type; the right panel shows the template preview.
3. Correct anything that is wrong: edit text or LaTeX in a block, change a block's type with
   the drop-down (heading level / paragraph / caption / reference entry), fix author fields.
   The checklist tells you what still needs attention (unconverted objects, unmatched
   citations, headings inferred from bold text, missing countries, …).
   Use **Edit formula** to correct extracted LaTeX or **Replace with LaTeX** to
   supply code for a formula image or an eligible numbered text block.
   In **Two columns (sigconf)**, the figure/table width control offers **Auto**,
   **Single column** and **Full width**. Full-width floats may move to a page top.
   Long tables use one-column continuation pages and can retain a narrow table width
   when explicitly requested.
4. Export the LaTeX project (`main.tex` + template + figures) and compile it with
   `latexmk main.tex` (XeLaTeX), or hand the ZIP to the editorial office.

**Local compilation.** The [compilation helpers](scripts/autocompile/) accept a project ZIP you
trust or a folder to watch. In folder mode, confirm the source of each ZIP before the helper
extracts and compiles it. The helpers run XeLaTeX with shell escape disabled and ignore
`latexmk` initialization files. They open the PDF on success and save the build log on failure.

Headless:

```bash
node scripts/headless_run.js galleytex_studio.html examples/sample_manuscript.docx out/
#   out/ui_report.json  recognised metadata, checklist, block labels
#   out/project.zip     the LaTeX project
node scripts/regression.js my_manuscripts/ --compile      # one CSV line per manuscript
```

`npm run regression` runs the public example. For `--compile`, install `latexmk`, XeLaTeX
and `pdfinfo` (included in Poppler). The runner reports `OK` only when `latexmk` exits
successfully, the TeX log has no errors, and `pdfinfo` reads a positive page count. Any
failed row makes the command exit nonzero after the batch.

## How it works

```
.docx ──► pre-processing (JSZip)            ──► mammoth.js ──► HTML ──► structure passes ──► review panel
          • Word / WPS equations → LaTeX tokens                            • layout tables unwrapped         • editable blocks
          • native charts → placeholders                                 • heading styles by outline level • KaTeX preview
          • styles.xml → heading level map                               • bold headings promoted          • checklist
                                                                         • front matter / authors           │
                                                                         • captions, references             ▼
                                                                                                    LaTeX generator
                                                                                                    • acmart template
                                                                                                    • multirow tables
                                                                                                    • float placement
                                                                                                    • \cite linking
                                                                                                    • placeholders
```

| Module | File | What it does |
|---|---|---|
| Equation converter | `src/omml2latex.js` | OMML → LaTeX (fractions, scripts, radicals, n-ary, delimiters, matrices, accents, functions, arrays); placeholder injection into `document.xml` |
| WPS equation decoder | `src/wps-equations.js` | WPS Equation.KSEE3 objects → LaTeX from embedded MTEF v3 data |
| Pre-processing | `src/app.js` → `preprocessDocx`, `styleMapFromStyles` | rewrites `document.xml`, maps template heading styles (`Head1`… → `h1`…) by `outlineLvl`/`basedOn` |
| Structure recovery | `src/app.js` → `parseAcademicDocument`, `promoteBoldHeadings`, `unwrapLayoutTables`, `fixRunInHeadings` | title/authors/abstract/keywords, headings from styles or bold text, journal layout tables, captions, references |
| Review UI | `src/app.js` → `renderContentEditor`, `retagBlock`, `renderMathIn`; `src/i18n.js` | block-by-block editing, type drop-down, KaTeX rendering with error marking; English / Chinese interface strings |
| LaTeX generation | `src/app.js` → `buildLatex`, `nodeToLatex`, `tableToLatex`, `imageToLatex`, `linkCitations` | acmart project with `multirow` tables, `xltabular` long tables, float control, `\cite` linking, placeholders |
| Build & test | `scripts/build.js`, `scripts/headless_run.js`, `scripts/regression.js`, `tests/` | single-file bundle, jsdom runner, regression CSV, unit/pipeline tests |
| Local compilation | `scripts/autocompile/` | XeLaTeX helpers for explicitly selected ZIPs or individually approved files in a watched folder |

## Validation

Seven real manuscripts (economics and education; ACM Word template, built-in styles, manual
bold headings, a published-journal template) were converted before and after this version;
see `validation_results/`.

| | before (0.1.0) | after (0.2.0) |
|---|---|---|
| Compiles with XeLaTeX, 0 errors | 5 / 7 | 7 / 7 |
| Headings recovered on the four hard manuscripts | 2, 2, 16, 1 | 19, 23, 35, 23 |
| Word equations converted | 0 / 40 | 40 / 40 |
| Merged table cells rendered correctly | none | `\multirow` (23 cells) |
| In-text citations linked | 0 | 94 |

The 39 equations of the first manuscript agree with Pandoc's conversion in 29 cases after
normalisation; the remaining 10 are runs the author set upright in Word, which GalleyTeX keeps
as `\mathrm{}` and Pandoc ignores.

## Limitations

- Legacy equation support covers supported MTEF v3 records in WPS Equation.KSEE3
  and compatible Equation Editor containers. Unsupported objects retain their available
  previews. Formula images require supplied LaTeX for replacement.
- Native Word charts have no bitmap in the file; they become placeholders.
- Heading promotion from bold text is a heuristic and is flagged for confirmation in the checklist.
- The bundled template is ACM `acmart`; other templates require a template module (the generator
  is template-agnostic, the front-matter macros are not).
- Chinese text needs `xeCJK` and a CJK font on the compiling machine; the preamble loads them
  only when present.

## Cite

See `CITATION.cff`. If you use GalleyTeX in a paper, please cite the software and the SoftwareX
article once it is published.

**Contact.** Li Zhou (corresponding author), School of Economics, Wuhan Business University,
Wuhan 430056, Hubei, China — 20200122@wbu.edu.cn — ORCID 0000-0002-4024-2552.

## License

MIT for GalleyTeX itself. Bundled third-party components keep their own licenses
(`vendor/LICENSES.md`); the ACM template is LPPL.
