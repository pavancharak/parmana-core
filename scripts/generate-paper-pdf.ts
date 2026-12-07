import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";
import puppeteer from "puppeteer-core";

//
// Renders the internal Parmana paper from its Markdown source into a PDF,
// docs/internal/paper/parmana-paper.pdf. The Markdown is the only source:
// this script is the one way the PDF is produced, so the PDF can always be
// rebuilt from the committed text. It uses puppeteer-core against a Chrome
// or Chromium already installed on the machine building it, like
// scripts/generate-build-book-pdf.ts.
//
// Run: npm run generate:paper-pdf
//

const CHROME_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
  "/opt/pw-browsers/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

const sourcePath = path.resolve(
  process.cwd(),
  "docs/internal/paper/parmana-paper.md",
);
const outputPath = path.resolve(
  process.cwd(),
  "docs/internal/paper/parmana-paper.pdf",
);

function findBrowser(): string {
  const found = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));

  if (!found) {
    throw new Error(
      "No Chrome, Edge or Chromium found at any known path. " +
        "Install one, or add its path to CHROME_CANDIDATES in this script.",
    );
  }

  return found;
}

// Splits the YAML front matter (title, author, date) from the body.
function parseSource(text: string): {
  title: string;
  author: string;
  date: string;
  body: string;
} {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);

  if (!match) {
    throw new Error(`${sourcePath} has no YAML front matter.`);
  }

  const field = (name: string): string => {
    const line = new RegExp(`^${name}:\\s*"(.*)"\\s*$`, "m").exec(match[1]);

    if (!line) {
      throw new Error(`Front matter in ${sourcePath} is missing "${name}".`);
    }

    return line[1];
  };

  return {
    title: field("title"),
    author: field("author"),
    date: field("date"),
    body: match[2],
  };
}

function paperHtml(): string {
  const { title, author, date, body } = parseSource(
    readFileSync(sourcePath, "utf8"),
  );

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  body {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 11pt;
    line-height: 1.45;
    color: #111;
    margin: 0 auto;
  }
  header.paper-title { margin-bottom: 18px; }
  header.paper-title h1 { font-size: 20pt; margin: 0 0 8px; }
  header.paper-title p { margin: 2px 0; color: #444; font-size: 10pt; }
  h2 { font-size: 14pt; margin-top: 26px; border-bottom: 1px solid #ddd; padding-bottom: 3px; }
  h3 { font-size: 11.5pt; margin-top: 18px; }
  blockquote { color: #444; border-left: 3px solid #ccc; margin: 12px 0; padding: 2px 12px; font-size: 9.5pt; }
  a { color: #1a4fd6; }
  code {
    background: #f2f2f2;
    padding: 1px 3px;
    font-size: 8.5pt;
    font-family: "DejaVu Sans Mono", Consolas, monospace;
    overflow-wrap: anywhere;
  }
  pre {
    background: #f5f5f5;
    padding: 8px 10px;
    font-size: 8pt;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 9pt; }
  th, td { border: 1px solid #bbb; padding: 3px 6px; text-align: left; vertical-align: top; }
  th { background: #f2f2f2; }
  tr, pre, figure { page-break-inside: avoid; }
</style>
</head>
<body>
<header class="paper-title">
  <h1>${title}</h1>
  <p>${author}</p>
  <p>${date}</p>
</header>
${marked.parse(body)}
</body>
</html>`;
}

async function main(): Promise<void> {
  const executablePath = findBrowser();
  console.log(`Using browser: ${executablePath}`);

  const html = paperHtml();
  // Chromium refuses to start as root without --no-sandbox. Only root (a container or CI runner) gets that flag.
  const args = process.getuid?.() === 0 ? ["--no-sandbox"] : [];
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args,
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "2cm", bottom: "2cm", left: "2cm", right: "2cm" },
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="font-size:8px;width:100%;text-align:center;color:#666;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    });
    writeFileSync(outputPath, pdf);
    console.log(`Wrote ${outputPath}`);
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
