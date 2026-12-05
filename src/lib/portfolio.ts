/**
 * Read-side helpers that combine hand-written data with the synced snapshots.
 *
 * Pages and generated files (llms.txt, the local resume) call these instead of touching
 * `src/data/synced/*.json` directly, so selection rules live in one place.
 *
 * @example
 *   import { getProjects, getArticles } from "@/lib/portfolio";
 *   const current = (await getProjects()).filter((project) => !project.earlier);
 */
import type { ImageMetadata } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";

import { profile } from "@/data/profile";
import { shapes, type ShapeName } from "@/data/shapes";
import credly from "@/data/synced/credly.json";
import devto from "@/data/synced/devto.json";
import github from "@/data/synced/github.json";
import type { Tag } from "@/data/tags";
import { richText } from "@/lib/richText";
import { compileScene, type CompiledScene } from "@/lib/shapes/compile";
import type { ShapeInput } from "@/lib/shapes/schema";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Project = {
  slug: string;
  title: string;
  summary: string;
  /** Earlier work, shown only on request. */
  earlier: boolean;
  tags: Tag[];
  stack: string[];
  /** Code link: the GitHub repo, or links.code. Null when the repository is private. */
  url: string | null;
  demo: string | null;
  article: string | null;
  /** The shape as glyph art: an image of three stacked masks, one per tone (scripts/art.ts). */
  art: ImageMetadata;
  stars: number;
  updatedAt: string | null;
};

export type Article = (typeof devto.articles)[number];
export type Badge = (typeof credly.badges)[number];

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

// Every SVG stored next to a project's index.md, for `svg: ./icon.svg` parts.
const localSvgs = import.meta.glob<string>("/src/content/projects/*/*.svg", {
  eager: true,
  query: "?raw",
  import: "default",
});

/**
 * The SVG files stored next to an entry's index.md, as markup keyed by how frontmatter names
 * them ("./icon.svg").
 *
 * @example entrySvgs("projects", "barkreels")["./icon.svg"]
 */
export function entrySvgs(collection: "projects", slug: string): Record<string, string> {
  const folder = `/src/content/${collection}/${slug}/`;
  return Object.fromEntries(
    Object.entries(localSvgs)
      .filter(([key]) => key.startsWith(folder))
      .map(([key, markup]) => [`./${key.slice(folder.length)}`, markup])
  );
}

/**
 * Compiles an entry's `shape` frontmatter into a scene, for the card art: a named shape from
 * src/data/shapes.ts or one written out in full. SVG files are looked up next to the entry's
 * index.md. A bad shape throws, naming the entry.
 *
 * @example resolveScene("projects", "onenote-mcp", "agents")
 */
export function resolveScene(collection: "projects", slug: string, shape: ShapeName | ShapeInput): CompiledScene {
  const files = entrySvgs(collection, slug);
  try {
    return compileScene([typeof shape === "string" ? shapes[shape] : shape], (path) => {
      const key = path.startsWith("./") ? path : `./${path}`;
      if (!(key in files)) throw new Error(`it uses "svg: ${path}", but that file is not in the entry's folder.`);
      return files[key];
    });
  } catch (error) {
    throw new Error(
      `[portfolio] The shape in ${collection}/${slug}/index.md is not valid: ${(error as Error).message}`
    );
  }
}

// ---------------------------------------------------------------------------
// Home hero
// ---------------------------------------------------------------------------

/**
 * The home page hero from src/content/hero.md: the compiled scene, and one headline (as
 * HTML) per shape, in the same order.
 *
 * @example
 *   const hero = await getHero();
 *   // <Base scene={hero.scene}><Hero headlines={hero.headlines} /></Base>
 */
export async function getHero(): Promise<{ scene: CompiledScene; headlines: string[] }> {
  const entry = (await getCollection("hero"))[0];
  if (!entry) throw new Error("[portfolio] src/content/hero.md is missing; the home page needs it.");
  const { moments } = entry.data;
  try {
    const scene = compileScene(
      moments.map(({ shape, label }) => {
        const input = typeof shape === "string" ? shapes[shape] : shape;
        return label ? { ...input, label } : input;
      })
    );
    return { scene, headlines: moments.map(({ text }) => richText(text ?? profile.headline)) };
  } catch (error) {
    throw new Error(`[portfolio] A shape in src/content/hero.md is not valid: ${(error as Error).message}`);
  }
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

const reposByName = new Map(github.repos.map((repo) => [repo.name.toLowerCase(), repo]));

// Every project's card art, drawn from its shape by `npm run art`.
const cardArt = import.meta.glob<{ default: ImageMetadata }>("/src/content/projects/*/art.webp", { eager: true });

function toProject(entry: CollectionEntry<"projects">): Project {
  const data = entry.data;
  const repo = data.repo ? reposByName.get(data.repo.toLowerCase()) : undefined;
  const art = cardArt[`/src/content/projects/${entry.id}/art.webp`]?.default;
  if (!art)
    throw new Error(
      `[portfolio] projects/${entry.id} has no card art. Run \`npm run art -- ${entry.id}\` and commit art.webp.`
    );
  return {
    slug: entry.id,
    title: data.title,
    summary: data.summary,
    earlier: data.earlier,
    tags: data.tags,
    stack: data.stack,
    url: data.links.code ?? repo?.url ?? null,
    demo: data.links.demo ?? repo?.homepage ?? null,
    article: data.links.article ?? null,
    art,
    stars: repo?.stars ?? 0,
    updatedAt: repo?.pushedAt ?? null,
  };
}

/** Every project, in `order`. Repos missing from the sync (private ones) still show, without a code link. */
export async function getProjects(): Promise<Project[]> {
  const entries = await getCollection("projects");
  return entries.sort((a, b) => a.data.order - b.data.order).map(toProject);
}

/** Merged PRs into other people's popular repos, one row per repository. */
export function getOpenSourceContributions() {
  const byRepo = new Map<string, { repo: string; repoUrl: string; stars: number; prs: typeof github.contributions }>();
  for (const pr of github.contributions) {
    const row = byRepo.get(pr.repo) ?? { repo: pr.repo, repoUrl: pr.repoUrl, stars: pr.repoStars, prs: [] };
    row.prs.push(pr);
    byRepo.set(pr.repo, row);
  }
  return [...byRepo.values()].sort((a, b) => b.stars - a.stars);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** dev.to "posts" under this length are link shares, not articles. */
const MIN_READING_MINUTES = 3;

/** Long-form dev.to articles, newest first. */
export function getArticles(): Article[] {
  return devto.articles.filter((article) => article.readingMinutes >= MIN_READING_MINUTES);
}

// ---------------------------------------------------------------------------
// Certifications
// ---------------------------------------------------------------------------

/**
 * Professional certifications from Credly, newest first as Credly lists them. Skill badges
 * and course badges are left out.
 *
 * @example const { certifications } = getBadges();
 */
export function getBadges(): { certifications: Badge[] } {
  // Skill badges never carry "Certif…" in their name; real certifications always do.
  return { certifications: credly.badges.filter((badge) => /certif/i.test(badge.name)) };
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/**
 * Formats an ISO date as "Aug 2026".
 *
 * @example formatDate("2026-08-07T10:00:00Z") // "Aug 2026"
 */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}
