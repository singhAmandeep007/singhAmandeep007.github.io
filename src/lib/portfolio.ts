/**
 * Read-side helpers that combine hand-written data with the synced snapshots.
 *
 * Pages and generated files (llms.txt, resume.json) call these instead of touching
 * `src/data/synced/*.json` directly, so selection rules live in one place.
 *
 * @example
 *   import { getProjects, getArticles } from "@/lib/portfolio";
 *   const featured = (await getProjects()).filter((p) => p.featured);
 */
import type { ImageMetadata } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";

import type { ProjectGroup } from "@/data/groups";
import { profile } from "@/data/profile";
import { shapes, type ShapeName } from "@/data/shapes";
import credly from "@/data/synced/credly.json";
import devto from "@/data/synced/devto.json";
import github from "@/data/synced/github.json";
import { compileScene, type CompiledScene } from "@/lib/shapes/compile";
import type { ShapeInput } from "@/lib/shapes/schema";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SyncedRepo = (typeof github.repos)[number];

/**
 * A resolved slide: local images become optimisable ImageMetadata, everything else a URL.
 * Cloudinary images also get a `srcset` of resized WebP or AVIF versions, and Cloudinary
 * videos a `poster` frame, so nothing heavy loads until it is needed.
 */
export type Slide = {
  type: "image" | "video";
  src: string | ImageMetadata;
  text: string;
  srcset?: string;
  poster?: string;
};

export type Project = {
  slug: string;
  group: ProjectGroup;
  title: string;
  summary: string;
  featured: boolean;
  tags: string[];
  stack: string[];
  highlights: string[];
  metrics: { value: string; label: string }[];
  /** Code link: the GitHub repo, or links.code. Null when the repository is private. */
  url: string | null;
  demo: string | null;
  article: string | null;
  media: Slide[];
  /** The 3D shape for the project page, or null when the project defines none. */
  scene: CompiledScene | null;
  stars: number;
  language: string | null;
  forkOf: string | null;
  updatedAt: string | null;
  /** The content entry, for rendering its Markdown body on the project page. */
  entry: CollectionEntry<"projects">;
};

export type Article = (typeof devto.articles)[number];
export type Badge = (typeof credly.badges)[number];

// ---------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------

const VIDEO_EXTENSION = /\.(mp4|webm|mov|m4v)(\?|$)/i;

// Every image and video stored next to a project's or case study's index.md.
const localImages = import.meta.glob<{ default: ImageMetadata }>(
  "/src/content/{projects,work}/*/*.{png,jpg,jpeg,webp,avif,gif}",
  { eager: true }
);
const localVideos = import.meta.glob<string>("/src/content/{projects,work}/*/*.{mp4,webm,mov,m4v}", {
  eager: true,
  query: "?url",
  import: "default",
});

/** Widths offered for slider images, in pixels. */
export const SLIDE_WIDTHS = [640, 960, 1440];

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload\/)(.+)$/;

/**
 * Adds delivery options to a Cloudinary URL ("f_auto,q_auto,w_960"), which Cloudinary
 * applies on the fly. Returns null for any other URL.
 *
 * @example cloudinary("https://res.cloudinary.com/x/image/upload/v1/a.png", "w_640")
 */
function cloudinary(url: string, options: string): string | null {
  const match = CLOUDINARY.exec(url);
  return match ? `${match[1]}${options}/${match[2]}` : null;
}

/** A remote image or video: Cloudinary ones are resized or given a poster, others pass through. */
function remoteSlide(type: Slide["type"], src: string, text: string): Slide {
  if (type === "video") {
    // The first frame as a small image, so the video itself loads only when played.
    const poster = cloudinary(src.replace(/\.\w+$/, ".jpg"), "so_0,f_auto,q_auto,w_960");
    return { type, src, text, ...(poster && { poster }) };
  }
  const sized = (width: number) => cloudinary(src, `f_auto,q_auto,w_${width}`);
  const fallback = sized(SLIDE_WIDTHS[1]);
  if (!fallback) return { type, src, text };
  return { type, src: fallback, text, srcset: SLIDE_WIDTHS.map((width) => `${sized(width)} ${width}w`).join(", ") };
}

/**
 * Turns frontmatter media into slides. "./file.png" is looked up next to the entry's index.md;
 * anything else is treated as a URL. A missing local file fails the build with its path.
 *
 * @example resolveMedia("projects", "barkreels", [{ src: "./demo.mp4", caption: "Demo" }])
 */
export function resolveMedia(
  collection: "projects" | "work",
  slug: string,
  items: { src: string; caption: string }[]
): Slide[] {
  return items.map(({ src, caption }) => {
    const type = VIDEO_EXTENSION.test(src) ? "video" : "image";
    if (!src.startsWith("./")) return remoteSlide(type, src, caption);
    const key = `/src/content/${collection}/${slug}/${src.slice(2)}`;
    const local = type === "video" ? localVideos[key] : localImages[key]?.default;
    if (!local)
      throw new Error(`[portfolio] ${collection}/${slug}/index.md lists "${src}", but ${key} does not exist.`);
    return { type, src: local, text: caption };
  });
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

// Every SVG stored next to a project's or case study's index.md, for `svg: ./icon.svg` parts.
const localSvgs = import.meta.glob<string>("/src/content/{projects,work}/*/*.svg", {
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
export function entrySvgs(collection: "projects" | "work", slug: string): Record<string, string> {
  const folder = `/src/content/${collection}/${slug}/`;
  return Object.fromEntries(
    Object.entries(localSvgs)
      .filter(([key]) => key.startsWith(folder))
      .map(([key, markup]) => [`./${key.slice(folder.length)}`, markup])
  );
}

/**
 * Compiles an entry's `shape` frontmatter into a scene for its page: a named shape from
 * src/data/shapes.ts or one written out in full. SVG files are looked up next to the entry's
 * index.md. Returns null without a shape; a bad shape fails the build, naming the entry.
 *
 * @example resolveScene("work", "monorepo-release", "stack")
 */
export function resolveScene(
  collection: "projects" | "work",
  slug: string,
  shape: ShapeName | ShapeInput | undefined
): CompiledScene | null {
  if (!shape) return null;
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

/** HTML-escapes text, then turns **bold** into <strong>. That is the only formatting a headline needs. */
function headlineHtml(text: string): string {
  const escaped = text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return escaped.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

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
    return { scene, headlines: moments.map(({ text }) => headlineHtml(text ?? profile.headline)) };
  } catch (error) {
    throw new Error(`[portfolio] A shape in src/content/hero.md is not valid: ${(error as Error).message}`);
  }
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

const reposByName = new Map(github.repos.map((repo) => [repo.name.toLowerCase(), repo]));

function toProject(entry: CollectionEntry<"projects">): Project {
  const data = entry.data;
  const repo = data.repo ? reposByName.get(data.repo.toLowerCase()) : undefined;
  return {
    slug: entry.id,
    group: data.group,
    title: data.title,
    summary: data.summary,
    featured: data.featured,
    tags: data.tags,
    stack: data.stack,
    highlights: data.highlights,
    metrics: data.metrics,
    url: data.links.code ?? repo?.url ?? null,
    demo: data.links.demo ?? repo?.homepage ?? null,
    article: data.links.article ?? null,
    media: resolveMedia("projects", entry.id, data.media),
    scene: resolveScene("projects", entry.id, data.shape),
    stars: repo?.stars ?? 0,
    language: repo?.language ?? null,
    forkOf: repo?.forkOf ?? null,
    updatedAt: repo?.pushedAt ?? null,
    entry,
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

/** Profile card, headline numbers, language mix and pinned repos for the GitHub showcase. */
export function getGithubShowcase() {
  const pinned = github.pinned
    .map((name) => reposByName.get(name.toLowerCase()))
    .filter((repo): repo is SyncedRepo => Boolean(repo));
  return { profile: github.profile, stats: github.stats, languages: github.languages, pinned };
}

/** Compact yearly contribution calendars for the contributions island. */
export function getContributionCalendars() {
  return github.calendars;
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
  return new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}
