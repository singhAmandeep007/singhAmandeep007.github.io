/**
 * Renders the built /resume page to an A4 PDF, so the PDF and the web resume can never drift.
 *
 * Serves `dist/` with `astro preview`, prints the page with Chrome (installed locally and on
 * GitHub's Ubuntu runners), and writes the file to `public/` (for the next build) and `dist/`
 * (for the current one).
 *
 * @example
 *   npm run resume:pdf   # astro build && node scripts/resume-pdf.ts
 */
import { copyFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { preview } from "astro";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE_NAME = "Amandeep-Singh-Resume.pdf";
const PORT = 4329;

const server = await preview({ root: ROOT, server: { port: PORT, host: "127.0.0.1" }, logLevel: "warn" });
const browser = await chromium.launch({ channel: process.env.PDF_BROWSER_CHANNEL ?? "chrome" });

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/resume`, { waitUntil: "networkidle" });
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);

  const output = resolve(ROOT, "public", FILE_NAME);
  await page.pdf({ path: output, format: "A4", printBackground: false, preferCSSPageSize: true });
  await copyFile(output, resolve(ROOT, "dist", FILE_NAME));
  console.log(`Wrote public/${FILE_NAME}`);
} finally {
  await browser.close();
  await server.stop();
}
