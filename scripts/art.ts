/**
 * Draws each project's 3D shape as glyph art for its card on the home page, with the site's
 * own scene in Chrome, and writes src/content/projects/<slug>/art.webp. Run it after adding a
 * project or changing a shape, and commit the result: the site build never needs a browser.
 *
 * The image holds three masks, one above the other: the shade, mid and highlight cells. The
 * card fills each mask with a colour from the visitor's theme, so one image suits them all.
 *
 * @example
 *   npm run art                   # every project
 *   npm run art -- perjury        # some projects
 *   ART_BROWSER_CHANNEL=chromium npm run art
 */
import { existsSync } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { dev } from "astro";
import { chromium } from "playwright-core";
import sharp from "sharp";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROJECTS = resolve(ROOT, "src/content/projects");
const PORT = 4333;

/** Grey level (0 to 255) of each tone as src/dev/art.astro draws it: shade, mid, highlight. */
const TONES = [64, 128, 214];

// ---------------------------------------------------------------------------
// Masks
// ---------------------------------------------------------------------------

/**
 * Splits a photograph into one mask per tone, stacked in a single image. A pixel goes to the
 * tone its grey is closest to; its opacity is kept, so glyph edges stay smooth.
 */
async function toMasks(png: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const masks = Buffer.alloc(width * height * TONES.length * 4);
  for (let i = 0; i < width * height; i += 1) {
    const alpha = data[i * 4 + 3];
    if (alpha === 0) continue;
    const distances = TONES.map((tone) => Math.abs(tone - data[i * 4]));
    const tone = distances.indexOf(Math.min(...distances));
    // Eight levels of opacity are plenty for an edge, and compress far better than 256.
    masks[(tone * width * height + i) * 4 + 3] = Math.round((alpha / 255) * 7) * (255 / 7);
  }
  return sharp(masks, { raw: { width, height: height * TONES.length, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const slugs = process.argv.slice(2).length > 0 ? process.argv.slice(2) : (await readdir(PROJECTS)).sort();
for (const slug of slugs)
  if (!existsSync(resolve(PROJECTS, slug, "index.md"))) throw new Error(`src/content/projects/${slug} does not exist.`);

const server = await dev({ root: ROOT, server: { port: PORT, host: "127.0.0.1" }, logLevel: "warn" });
const browser = await chromium.launch({
  channel: process.env.ART_BROWSER_CHANNEL ?? "chrome",
  args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : [],
});

try {
  // Between the scene's phone and desktop layouts, where it draws no floor and no reflection.
  const page = await browser.newPage({ viewport: { width: 800, height: 420 }, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => console.error(error.message));
  const art: [slug: string, masks: Buffer][] = [];
  for (const slug of slugs) {
    await page.goto(`http://127.0.0.1:${server.address.port}/dev/art?project=${slug}`);
    await page.waitForSelector("html[data-ready]", { state: "attached", timeout: 60_000 });
    const masks = await toMasks(await page.locator("[data-anchor]").screenshot({ omitBackground: true }));
    art.push([slug, masks]);
    console.log(`${slug.padEnd(34)} ${Math.round(masks.length / 1024)} KB`);
  }
  // Written last: the dev server reloads the page whenever a project's files change.
  for (const [slug, masks] of art) await writeFile(resolve(PROJECTS, slug, "art.webp"), masks);
} finally {
  await browser.close();
  await server.stop();
}
