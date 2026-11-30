/**
 * Audits the site with Lighthouse and prints what to fix: scores, the timing metrics, page
 * weight and every audit that did not pass, for a phone and a desktop.
 *
 * By default it builds the site and audits the production build, because that is what a
 * visitor gets. A dev server serves unminified code plus Vite's client and Astro's toolbar,
 * so its scores say little; `--url` is there for when you want them anyway.
 *
 * Full HTML and JSON reports land in reports/lighthouse/<time>/ (not committed). Scores move
 * a few points between runs, so compare trends, not single numbers.
 *
 * @example
 *   npm run audit                                   # build, then audit the default pages
 *   npm run audit -- /github /writing               # other pages
 *   npm run audit -- --only mobile --no-build       # reuse dist/, phone only
 *   npm run audit -- --min 95                       # exit with an error below 95 in any category
 *   npm run audit -- --hints                        # also list advice that does not affect a score
 *   npm run audit -- --url http://localhost:4321    # a server that is already running
 */
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { preview } from "astro";
import { launch } from "chrome-launcher";
import lighthouse, { desktopConfig, type Flags, type Result } from "lighthouse";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4331;

/** Audited when no pages are named: the home page (3D hero), About, and the projects listing with one project. */
const DEFAULT_PAGES = ["/", "/about", "/projects", "/projects/onenote-mcp"];
const FORM_FACTORS = ["mobile", "desktop"] as const;
type FormFactor = (typeof FORM_FACTORS)[number];

/** The timing metrics worth watching, with the labels used in the table. */
const METRICS = [
  ["first-contentful-paint", "FCP"],
  ["largest-contentful-paint", "LCP"],
  ["total-blocking-time", "TBT"],
  ["cumulative-layout-shift", "CLS"],
  ["speed-index", "SI"],
] as const;

/**
 * Chrome flags. Headless Chrome draws WebGL in software unless told otherwise, and the site
 * then shows a still frame instead of the animated scene, so macOS gets its real GPU.
 */
const CHROME_FLAGS = [
  "--headless=new",
  ...(process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : []),
];

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "string" },
    only: { type: "string" },
    min: { type: "string" },
    hints: { type: "boolean", default: false },
    "no-build": { type: "boolean", default: false },
  },
});
const pages = positionals.length > 0 ? positionals : DEFAULT_PAGES;
const formFactors = FORM_FACTORS.filter((form) => !options.only || options.only === form);
if (formFactors.length === 0) throw new Error(`--only takes ${FORM_FACTORS.join(" or ")}, not "${options.only}".`);
const minimum = options.min ? Number(options.min) : null;

// ---------------------------------------------------------------------------
// Reading a result
// ---------------------------------------------------------------------------

type Run = { page: string; form: FormFactor; result: Result };

const score = (value: number | null) => (value === null ? "  -" : String(Math.round(value * 100)).padStart(3));

/** Transfer size of everything the page loaded, in kilobytes, in total and for scripts. */
function weight(result: Result): { total: number; scripts: number; requests: number } {
  const details = result.audits["network-requests"]?.details;
  const items =
    details && "items" in details ? (details.items as { transferSize?: number; resourceType?: string }[]) : [];
  const sum = (rows: typeof items) =>
    Math.round(rows.reduce((total, row) => total + (row.transferSize ?? 0), 0) / 1024);
  return {
    total: sum(items),
    scripts: sum(items.filter((row) => row.resourceType === "Script")),
    requests: items.length,
  };
}

type Failure = { category: string; id: string; title: string; value: string; items: string[]; scored: boolean };

/**
 * Audits that did not pass, worst first. `scored` ones lower a category score; the rest are
 * Lighthouse's advice ("insights"), worth reading but with no weight of their own.
 */
function failures(result: Result): Failure[] {
  const failed = Object.values(result.categories).flatMap((category) =>
    category.auditRefs.flatMap((ref) => {
      const audit = result.audits[ref.id];
      const counts =
        audit.scoreDisplayMode === "binary" ||
        audit.scoreDisplayMode === "numeric" ||
        audit.scoreDisplayMode === "metricSavings";
      if (!counts || audit.score === null || audit.score >= 0.9) return [];
      const rows = audit.details && "items" in audit.details ? (audit.details.items as Record<string, unknown>[]) : [];
      const items = rows.slice(0, 3).map((row) => {
        const node = row.node as { snippet?: string; selector?: string } | undefined;
        const text =
          (row.url as string) ?? node?.snippet ?? node?.selector ?? (row.source as { url?: string })?.url ?? "";
        return String(text).replace(/\s+/g, " ").slice(0, 110);
      });
      return [
        {
          category: category.title,
          id: ref.id,
          title: audit.title,
          value: audit.displayValue ?? "",
          score: audit.score,
          items,
          scored: ref.weight > 0,
        },
      ];
    })
  );
  return failed.sort((a, b) => a.score - b.score);
}

function report(runs: Run[]): boolean {
  const categories = Object.keys(runs[0].result.categories);
  const header = [
    "page".padEnd(28),
    "device ",
    ...categories.map((id) => id.slice(0, 4).padStart(4)),
    ...METRICS.map(([, label]) => label.padStart(7)),
    "    KB",
    " JS KB",
  ];
  console.log(`\n${header.join(" ")}`);
  let passed = true;
  for (const { page, form, result } of runs) {
    const scores = categories.map((id) => result.categories[id].score);
    if (minimum !== null && scores.some((value) => value !== null && value * 100 < minimum)) passed = false;
    const { total, scripts } = weight(result);
    const metrics = METRICS.map(([id]) => (result.audits[id]?.displayValue ?? "-").replace(/ /g, "").padStart(7));
    console.log(
      [
        page.padEnd(28),
        form.padEnd(7),
        ...scores.map((value) => score(value).padStart(4)),
        ...metrics,
        String(total).padStart(6),
        String(scripts).padStart(6),
      ].join(" ")
    );
  }
  console.log(`(${categories.map((id) => `${id.slice(0, 4)} = ${runs[0].result.categories[id].title}`).join(", ")})`);

  for (const { page, form, result } of runs) {
    const all = failures(result);
    const failed = options.hints ? all : all.filter((failure) => failure.scored);
    const hidden = all.length - failed.length;
    if (failed.length === 0 && hidden === 0) continue;
    const more = hidden > 0 ? ` (${hidden} unscored hints, shown with --hints)` : "";
    console.log(`\n${page} on ${form}: ${failed.length} to fix${more}`);
    for (const { category, id, title, value, items } of failed) {
      console.log(`  [${category}] ${title}${value ? ` (${value})` : ""}  <${id}>`);
      for (const item of items) if (item) console.log(`      ${item}`);
    }
  }
  return passed;
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

if (!options.url && !options["no-build"]) {
  const build = spawnSync("npx", ["astro", "build"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) throw new Error("The build failed, so there is nothing to audit.");
}
const server = options.url
  ? null
  : await preview({ root: ROOT, server: { port: PORT, host: "127.0.0.1" }, logLevel: "warn" });
const base = options.url ?? `http://127.0.0.1:${PORT}`;
const chrome = await launch({ chromeFlags: CHROME_FLAGS });

const now = new Date();
const stamp = `${now.toLocaleDateString("sv")}_${now.toLocaleTimeString("sv").slice(0, 5).replace(":", "")}`;
const folder = resolve(ROOT, "reports/lighthouse", stamp);
await mkdir(folder, { recursive: true });

const runs: Run[] = [];
try {
  for (const page of pages)
    for (const form of formFactors) {
      process.stdout.write(`Auditing ${page} on ${form}...\n`);
      const flags: Flags = { port: chrome.port, output: ["html", "json"], logLevel: "error" };
      const outcome = await lighthouse(new URL(page, base).href, flags, form === "desktop" ? desktopConfig : undefined);
      if (!outcome) throw new Error(`Lighthouse returned nothing for ${page}.`);
      const [html, json] = outcome.report as string[];
      const name = `${page.replace(/^\/|\/$/g, "").replaceAll("/", "_") || "home"}-${form}`;
      await writeFile(resolve(folder, `${name}.html`), html);
      await writeFile(resolve(folder, `${name}.json`), json);
      runs.push({ page, form, result: outcome.lhr });
    }
} finally {
  chrome.kill();
  await server?.stop();
}

const passed = report(runs);
console.log(`\nFull reports: reports/lighthouse/${stamp}/`);
if (!passed) {
  console.error(`A category scored below ${minimum}.`);
  process.exit(1);
}
