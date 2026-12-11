// End-to-end: build the app, run it headlessly on examples/sample_manuscript.docx, inspect the exported main.tex.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const NodeZip = require("jszip");
const { Document, ExternalHyperlink, Packer, Paragraph, TextRun } = require("docx");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galleytex-"));
const app = path.join(tmp, "app.html");

test("pipeline: build + headless conversion of the example manuscript", async () => {
  execFileSync(process.execPath, [path.join(root, "scripts", "build.js"), app], { stdio: "inherit" });
  execFileSync(process.execPath, [path.join(root, "scripts", "headless_run.js"), app, path.join(root, "examples", "sample_manuscript.docx"), tmp], { stdio: "inherit", timeout: 240000 });
  const report = JSON.parse(fs.readFileSync(path.join(tmp, "ui_report.json"), "utf8"));
  assert.equal(report.title, "A Sample Manuscript for GalleyTeX");
  assert.equal(report.subtitle, "");
  assert.equal(report.authors.length, 2);
  assert.equal(report.authors[0].name, "Alice Author");
  assert.equal(report.authors[0].corresponding, true);
  assert.equal(report.authors[0].department, "School of Economics");
  assert.equal(report.authors[0].institution, "Example University");
  assert.equal(report.authors[0].country, "China");
  assert.match(report.keywords, /Word to LaTeX/);
  const zip = await NodeZip.loadAsync(fs.readFileSync(path.join(tmp, "project.zip")));
  const tex = await zip.file("main.tex").async("string");
  assert.match(tex, /\\documentclass\[sigconf\]\{acmart\}/);
  assert.match(tex, /\\acmConference\[GAITDI 2026\]\{International Conference on Implementing Generative AI for Telecommunication and Digital Innovation 2026\}\{December 18-20, 2026\}\{Beijing, China\}/);
  assert.match(tex, /% Conference description: An international conference on applying generative AI to telecommunication and digital innovation/);
  assert.match(tex, /\\acmISBN\{\}/);
  assert.match(tex, /\\section\{Introduction\}/);
  assert.match(tex, /\\subsection\{Variables\}/);
  assert.match(tex, /\\begin\{equation\}\\tag\{1\}\\label\{eq:1\}\n\{y\}_\{i\}=\\alpha\+/);
  assert.match(tex, /\\frac\{1\}\{n\}\\sum_\{k=1\}\^\{n\}/);
  assert.match(tex, /\\multirow\{2\}\{=\}\{Controls\}/);
  assert.match(tex, /\\caption\{Variables used in the model\}/);
  assert.match(tex, /\\caption\{A placeholder figure\}/);
  assert.match(tex, /\\cite\{ref1\}/);
  assert.match(tex, /\\cite\{ref2,ref3\}/);
  assert.equal((tex.match(/\\bibitem/g) || []).length, 3);
  assert.ok(zip.file("figures/word-figure-01.png"), "figure exported");
  assert.ok(zip.file("acmart.cls"), "template bundled");
});

test("pipeline: author affiliation lines and contact links stay with the right author", async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "galleytex-authors-"));
  const html = path.join(out, "app.html");
  const source = path.join(out, "authors.docx");
  const orcid = "https://orcid.org/0000-0002-1825-0097";
  const mark = (text) => new TextRun({ text, superScript: true });
  const manuscript = new Document({ styles: { paragraphStyles: [{ id: "Subtitle", name: "Subtitle", basedOn: "Normal" }] }, sections: [{ children: [
    new Paragraph({ text: "Author Layout and Links in a Sample Manuscript", heading: "Title" }),
    new Paragraph({ text: "Evidence from Two Institutions", style: "Subtitle" }),
    new Paragraph({ children: [
      new TextRun("Alice Author"), mark("1*"), new TextRun(", "),
      new ExternalHyperlink({ children: [new TextRun("Bob Writer")], link: orcid }),
      mark("2"), new TextRun(" (bob.writer@example.org)")
    ] }),
    new Paragraph({ children: [mark("1"), new TextRun("School of Economics")] }),
    new Paragraph("Example University"),
    new Paragraph("Wuhan 430056, Hubei, China"),
    new Paragraph("alice@example.edu.cn"),
    new Paragraph({ children: [mark("2"), new TextRun("Department of Computing, Sample University, Atlanta USA")] }),
    new Paragraph("Abstract: This test checks the author fields and their order."),
    new Paragraph("Keywords: author metadata"),
    new Paragraph({ text: "Introduction", heading: "Heading1" }),
    new Paragraph("The rest of the manuscript begins here.")
  ] }] });
  fs.writeFileSync(source, await Packer.toBuffer(manuscript));
  execFileSync(process.execPath, [path.join(root, "scripts", "build.js"), html]);
  execFileSync(process.execPath, [path.join(root, "scripts", "headless_run.js"), html, source, out, "--layout", "sigconf"], { timeout: 240000 });
  const { authors, subtitle } = JSON.parse(fs.readFileSync(path.join(out, "ui_report.json"), "utf8"));
  assert.equal(subtitle, "Evidence from Two Institutions");
  assert.deepEqual(authors, [
    { name: "Alice Author", email: "alice@example.edu.cn", orcid: "", department: "School of Economics", institution: "Example University", city: "Wuhan", country: "China", corresponding: true },
    { name: "Bob Writer", email: "bob.writer@example.org", orcid: "0000-0002-1825-0097", department: "Department of Computing", institution: "Sample University", city: "Atlanta", country: "USA", corresponding: false }
  ]);
  const preview = new JSDOM(fs.readFileSync(path.join(out, "preview.html"), "utf8")).window.document;
  const cards = preview.querySelectorAll("#paperAuthors > div");
  assert.equal(cards.length, 2);
  assert.equal(cards[0].querySelector("b a"), null);
  assert.deepEqual([...cards[1].children].map((row) => row.textContent), ["Bob Writer", "Department of Computing", "Sample University", "Atlanta, USA", "bob.writer@example.org"]);
  assert.equal(cards[1].querySelector("b a").getAttribute("href"), orcid);
  assert.equal(cards[1].lastElementChild.querySelector("a").getAttribute("href"), "mailto:bob.writer@example.org");
  const zip = await NodeZip.loadAsync(fs.readFileSync(path.join(out, "project.zip")));
  const tex = await zip.file("main.tex").async("string");
  assert.match(tex, /\\subtitle\{Evidence from Two Institutions\}/);
  assert.match(tex, /\\author\{Bob Writer\}\n\\orcid\{0000-0002-1825-0097\}\n\\affiliation\{%\n  \\department\{Department of Computing\}\n  \\institution\{Sample University\}\n  \\city\{Atlanta\}\n  \\country\{USA\}\}\n\\email\{bob\.writer@example\.org\}/);
});

test("pipeline: preserve all title lines and a subtitle before the first author", async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "galleytex-title-"));
  const html = path.join(out, "app.html");
  const source = path.join(out, "title-and-authors.docx");
  const orcid = "https://orcid.org/0000-0002-1825-0097";
  const secondOrcid = "https://orcid.org/0000-0001-5109-3700";
  const manuscript = new Document({ sections: [{ children: [
    new Paragraph("Original Research Article"),
    new Paragraph("Market Risk"),
    new Paragraph({ children: [
      new TextRun("in Financial Markets"),
      new TextRun({ text: "— Evidence from Financial Firms", break: 1 }),
      new ExternalHyperlink({ children: [new TextRun({ text: "Eleanor Elizabeth Fields", break: 1 })], link: orcid })
    ] }),
    new Paragraph("School of Economics"),
    new Paragraph("Example University"),
    new Paragraph("Wuhan, China"),
    new Paragraph("eleanor.fields@example.edu.cn"),
    new Paragraph({ children: [
      new ExternalHyperlink({ children: [new TextRun("Bob Writer")], link: secondOrcid }),
      new TextRun({ text: "Business School", break: 1 }),
      new TextRun({ text: "MIT", break: 1 }),
      new TextRun({ text: "Cambridge, United States", break: 1 }),
      new ExternalHyperlink({
        children: [new TextRun({ text: "Contact the author", break: 1 })],
        link: "mailto:bob.writer%2Bpaper%40example.org"
      })
    ] }),
    new Paragraph("Abstract: This test checks the title and author order."),
    new Paragraph({ text: "Introduction", heading: "Heading1" }),
    new Paragraph("The first body paragraph follows the front matter.")
  ] }] });
  fs.writeFileSync(source, await Packer.toBuffer(manuscript));
  execFileSync(process.execPath, [path.join(root, "scripts", "build.js"), html]);
  execFileSync(process.execPath, [path.join(root, "scripts", "headless_run.js"), html, source, out, "--layout", "sigconf"], { timeout: 240000 });
  const report = JSON.parse(fs.readFileSync(path.join(out, "ui_report.json"), "utf8"));
  assert.equal(report.title, "Market Risk\nin Financial Markets");
  assert.equal(report.subtitle, "— Evidence from Financial Firms");
  assert.deepEqual(report.authors.map((author) => author.name), ["Eleanor Elizabeth Fields", "Bob Writer"]);
  const preview = new JSDOM(fs.readFileSync(path.join(out, "preview.html"), "utf8")).window.document;
  const title = preview.querySelector("#paperTitle");
  assert.equal(title.nextElementSibling.id, "paperAuthors");
  assert.equal(title.querySelector("#paperTitleText").textContent, "Market Risk\nin Financial Markets");
  assert.equal(title.querySelector("#paperSubtitle").textContent, "— Evidence from Financial Firms");
  assert.equal(title.querySelector("#paperSubtitle").hidden, false);
  assert.doesNotMatch(preview.querySelector("#paperBody").textContent, /Evidence from Financial Firms/);
  const first = title.nextElementSibling.firstElementChild;
  assert.deepEqual([...first.children].map((row) => row.textContent.replace(/\*$/, "")), ["Eleanor Elizabeth Fields", "School of Economics", "Example University", "Wuhan, China", "eleanor.fields@example.edu.cn"]);
  assert.equal(first.querySelector("b a").getAttribute("href"), orcid);
  assert.equal(first.lastElementChild.querySelector("a").getAttribute("href"), "mailto:eleanor.fields@example.edu.cn");
  const second = first.nextElementSibling;
  assert.deepEqual([...second.children].map((row) => row.textContent), ["Bob Writer", "Business School", "MIT", "Cambridge, United States", "bob.writer+paper@example.org"]);
  assert.equal(second.querySelector("b a").getAttribute("href"), secondOrcid);
  assert.equal(second.lastElementChild.querySelector("a").getAttribute("href"), "mailto:bob.writer+paper@example.org");
  const zip = await NodeZip.loadAsync(fs.readFileSync(path.join(out, "project.zip")));
  const tex = await zip.file("main.tex").async("string");
  assert.match(tex, /\\title\{Market Risk in Financial Markets\}\n\\subtitle\{--- Evidence from Financial Firms\}\s+\\author\{Eleanor Elizabeth Fields\}/);
  assert.match(tex, /\\author\{Bob Writer\}\n\\orcid\{0000-0001-5109-3700\}\n\\affiliation\{%\n  \\department\{Business School\}\n  \\institution\{MIT\}\n  \\city\{Cambridge\}\n  \\country\{United States\}\}\n\\email\{bob\.writer\+paper@example\.org\}/);
  assert.match(tex, /The first body paragraph follows the front matter/);
});
