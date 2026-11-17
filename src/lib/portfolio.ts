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
import credly from "@/data/synced/credly.json";
import devto from "@/data/synced/devto.json";
import github from "@/data/synced/github.json";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SyncedRepo = (typeof github.repos)[number];

/** A resolved slide: local images become optimisable ImageMetadata, everything else a URL. */
export type Slide = { type: "image" | "video"; src: string | ImageMetadata; text: string };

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
    if (!src.startsWith("./")) return { type, src, text: caption };
    const key = `/src/content/${collection}/${slug}/${src.slice(2)}`;
    const local = type === "video" ? localVideos[key] : localImages[key]?.default;
    if (!local)
      throw new Error(`[portfolio] ${collection}/${slug}/index.md lists "${src}", but ${key} does not exist.`);
    return { type, src: local, text: caption };
  });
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
 * Professional certifications from Credly, plus the profile link that lists every badge.
 *
 * @example const { certifications, profileUrl } = getBadges();
 */
export function getBadges(): { certifications: Badge[]; profileUrl: string } {
  // Skill badges never carry "Certif…" in their name; real certifications always do.
  return {
    certifications: credly.badges.filter((badge) => /certif/i.test(badge.name)),
    profileUrl: credly.profileUrl,
  };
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
