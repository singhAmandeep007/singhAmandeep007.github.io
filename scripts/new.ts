/**
 * Scaffolds a new project folder with a commented index.md to fill in.
 * Projects are pre-filled from GitHub (description, languages, homepage).
 *
 * @example
 *   npm run new -- project my-repo             # pre-filled from github.com/singhAmandeep007/my-repo
 *   npm run new -- project my-app --no-repo    # not on GitHub
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { GITHUB_LOGIN, githubGraphql } from "./github.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = resolve(ROOT, "src/content");

/** YAML-safe scalar or flow sequence (JSON is valid YAML). */
const yaml = (value: unknown) => JSON.stringify(value);

const toSlug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const toTitle = (name: string) =>
  name
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

/** Next free `order` value in a collection, so new entries land at the end. */
async function nextOrder(collection: "projects", step: number): Promise<number> {
  const folders = await readdir(resolve(CONTENT, collection)).catch(() => []);
  let max = 0;
  for (const folder of folders) {
    const text = await readFile(resolve(CONTENT, collection, folder, "index.md"), "utf8").catch(() => "");
    const match = /^order:\s*(\d+)/m.exec(text);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + step;
}

async function render(template: string, values: Record<string, string>): Promise<string> {
  const text = await readFile(resolve(ROOT, "scripts/templates", template), "utf8");
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? "");
}

// ---------------------------------------------------------------------------
// Scaffolders
// ---------------------------------------------------------------------------

type RepoInfo = {
  repository: {
    description: string | null;
    homepageUrl: string | null;
    isPrivate: boolean;
    languages: { nodes: { name: string }[] };
  } | null;
};

async function newProject(name: string, withRepo: boolean) {
  const slug = toSlug(name);
  const dir = resolve(CONTENT, "projects", slug);
  if (existsSync(dir)) throw new Error(`src/content/projects/${slug} already exists.`);

  let info: RepoInfo["repository"] = null;
  if (withRepo) {
    const data = await githubGraphql<RepoInfo>(
      `query ($owner: String!, $name: String!) {
        repository(owner: $owner, name: $name) {
          description homepageUrl isPrivate
          languages(first: 5, orderBy: { field: SIZE, direction: DESC }) { nodes { name } }
        }
      }`,
      { owner: GITHUB_LOGIN, name }
    );
    info = data.repository;
    if (!info) throw new Error(`github.com/${GITHUB_LOGIN}/${name} not found. Use --no-repo for non-GitHub projects.`);
  }

  const content = await render("project.md", {
    slug,
    title: yaml(toTitle(name)),
    summary: yaml(info?.description ?? "One short sentence: what it does."),
    order: String(await nextOrder("projects", 10)),
    repo: withRepo ? `repo: ${yaml(name)}` : "# repo: my-repo",
    stack: yaml(info?.languages.nodes.map((n) => n.name) ?? []),
    links: info?.homepageUrl ? `{ demo: ${yaml(info.homepageUrl)} }` : "{}",
  });

  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, "index.md"), content);
  console.log(`Created src/content/projects/${slug}/index.md`);
  if (info?.isPrivate) console.log("Note: the repository is private, so the card will show no code link.");
  console.log(
    `Next: edit it, run \`npm run art -- ${slug}\` for the card art and \`npm run sync -- github\` for stars, then \`npm run dev\`.`
  );
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

const [kind, name, ...flags] = process.argv.slice(2);
const usage = "Usage: npm run new -- project <repo> [--no-repo]";

try {
  if (!name) throw new Error(usage);
  if (kind === "project") await newProject(name, !flags.includes("--no-repo"));
  else throw new Error(usage);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
