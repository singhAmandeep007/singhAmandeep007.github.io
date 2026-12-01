/**
 * Renders the resume to an A4 PDF on this machine only. The resume is not part of the
 * published site: this script makes a private build that includes /resume
 * (RESUME_BUILD=1, see `localResume` in astro.config.mjs) into .private/resume-build,
 * prints that page with Chrome, and writes .private/Amandeep-Singh-Resume.pdf.
 *
 * .private/ is gitignored, so neither the build nor the PDF is ever committed. Upload the
 * PDF wherever you share it (Google Drive, say) and put the share link in
 * `site.resume.url` (src/data/site.ts) to switch on the Download buttons.
 *
 * @example
 *   npm run resume:pdf
 *   PDF_BROWSER_CHANNEL=chromium npm run resume:pdf   # another browser channel
 */
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build, preview } from "astro";
import { chromium } from "playwright-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PRIVATE = resolve(ROOT, ".private");
const OUT_DIR = resolve(PRIVATE, "resume-build");
const FILE = resolve(PRIVATE, "Amandeep-Singh-Resume.pdf");
const PORT = 4329;

// A private build that includes /resume. It goes to its own folder, never to dist/.
process.env.RESUME_BUILD = "1";
await mkdir(PRIVATE, { recursive: true });
await build({ root: ROOT, outDir: OUT_DIR, logLevel: "warn" });

const server = await preview({
  root: ROOT,
  outDir: OUT_DIR,
  server: { port: PORT, host: "127.0.0.1" },
  logLevel: "warn",
});
const browser = await chromium.launch({ channel: process.env.PDF_BROWSER_CHANNEL ?? "chrome" });

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/resume`, { waitUntil: "networkidle" });
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: FILE, format: "A4", printBackground: false, preferCSSPageSize: true });
  console.log(`Wrote ${FILE.replace(`${ROOT}/`, "")} (not committed; upload it and set site.resume.url)`);
} finally {
  await browser.close();
  await server.stop();
}
