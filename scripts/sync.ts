/**
 * Pulls portfolio data from GitHub, dev.to and Credly into `src/data/synced/*.json`.
 *
 * Runs locally or from the "Sync content" GitHub Action (weekly, or on demand), never during a
 * build, so builds never depend on third-party APIs and every data change is a reviewable diff.
 * The GitHub token (see scripts/github.ts) and DEVTO_API_KEY never reach the browser.
 *
 * @example
 *   npm run sync            # sync everything
 *   npm run sync -- github  # sync one source
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { GITHUB_LOGIN, githubGraphql } from "./github.ts";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const DEVTO_USERNAME = "singhamandeep007";
const CREDLY_USER = "amandeep-singh.4de3948f";

/** External repos below this star count are not worth listing as open-source contributions. */
const MIN_EXTERNAL_REPO_STARS = 100;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = resolve(ROOT, "src/data/synced");

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SyncedRepo = { name: string; url: string; homepage: string | null; stars: number; pushedAt: string };

type SyncedPullRequest = {
  title: string;
  url: string;
  repo: string;
  repoUrl: string;
  repoStars: number;
  mergedAt: string;
};

// ---------------------------------------------------------------------------
// GitHub
// ---------------------------------------------------------------------------

const GITHUB_QUERY = `
query ($login: String!) {
  user(login: $login) {
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes { name url homepageUrl stargazerCount isArchived pushedAt }
    }
    pullRequests(first: 100, states: MERGED, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        title url mergedAt
        repository { nameWithOwner url stargazerCount owner { login } }
      }
    }
  }
}`;

type GithubQueryResult = {
  user: {
    repositories: {
      nodes: {
        name: string;
        url: string;
        homepageUrl: string | null;
        stargazerCount: number;
        isArchived: boolean;
        pushedAt: string;
      }[];
    };
    pullRequests: {
      nodes: {
        title: string;
        url: string;
        mergedAt: string;
        repository: { nameWithOwner: string; url: string; stargazerCount: number; owner: { login: string } };
      }[];
    };
  };
};

async function syncGithub() {
  const { user } = await githubGraphql<GithubQueryResult>(GITHUB_QUERY, { login: GITHUB_LOGIN });

  const repos: SyncedRepo[] = user.repositories.nodes
    .filter((repo) => !repo.isArchived)
    .map((repo) => ({
      name: repo.name,
      url: repo.url,
      homepage: repo.homepageUrl || null,
      stars: repo.stargazerCount,
      pushedAt: repo.pushedAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Only merged PRs into other people's popular repos count as open-source contributions.
  const contributions: SyncedPullRequest[] = user.pullRequests.nodes
    .filter((pr) => pr.repository.owner.login.toLowerCase() !== GITHUB_LOGIN.toLowerCase())
    .filter((pr) => pr.repository.stargazerCount >= MIN_EXTERNAL_REPO_STARS)
    .map((pr) => ({
      title: pr.title,
      url: pr.url,
      repo: pr.repository.nameWithOwner,
      repoUrl: pr.repository.url,
      repoStars: pr.repository.stargazerCount,
      mergedAt: pr.mergedAt,
    }))
    .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));

  return { repos, contributions };
}

// ---------------------------------------------------------------------------
// dev.to
// ---------------------------------------------------------------------------

type DevtoArticle = {
  id: number;
  title: string;
  url: string;
  description: string;
  published_at: string;
  tag_list: string[];
  reading_time_minutes: number;
  public_reactions_count: number;
  comments_count: number;
  cover_image: string | null;
};

/**
 * Page views by article id. Only dev.to's signed-in article list has them, so this returns
 * null when DEVTO_API_KEY is not set.
 *
 * @example const views = await devtoViews(); // Map { 4128 => 1200 }
 */
async function devtoViews(): Promise<Map<number, number> | null> {
  const key = process.env.DEVTO_API_KEY;
  if (!key) return null;
  const response = await fetch("https://dev.to/api/articles/me/published?per_page=1000", {
    headers: { "api-key": key },
  });
  if (!response.ok) throw new Error(`dev.to responded ${response.status} to DEVTO_API_KEY`);
  const own = (await response.json()) as { id: number; page_views_count: number }[];
  return new Map(own.map((article) => [article.id, article.page_views_count]));
}

async function syncDevto() {
  const response = await fetch(`https://dev.to/api/articles?username=${DEVTO_USERNAME}&per_page=100`);
  if (!response.ok) throw new Error(`dev.to responded ${response.status}`);
  const articles = (await response.json()) as DevtoArticle[];

  // Views already saved are kept, so a sync without the key does not wipe them.
  const fresh = await devtoViews();
  const saved: { articles: { id: number; views?: number }[] } = await readFile(resolve(OUT_DIR, "devto.json"), "utf8")
    .then(JSON.parse)
    .catch(() => ({ articles: [] }));
  const previous = new Map(saved.articles.map((article) => [article.id, article.views]));

  return {
    articles: articles
      .map((article) => ({
        id: article.id,
        title: article.title.trim(),
        url: article.url,
        description: article.description,
        publishedAt: article.published_at,
        tags: article.tag_list,
        readingMinutes: article.reading_time_minutes,
        views: fresh?.get(article.id) ?? previous.get(article.id) ?? 0,
        reactions: article.public_reactions_count,
        comments: article.comments_count,
        cover: article.cover_image,
      }))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  };
}

// ---------------------------------------------------------------------------
// Credly
// ---------------------------------------------------------------------------

type CredlyBadge = {
  id: string;
  issued_at_date: string;
  expires_at_date: string | null;
  badge_template: {
    name: string;
    image_url: string;
    skills?: { name: string }[];
    issuer?: { summary?: string };
  };
};

async function syncCredly() {
  const response = await fetch(`https://www.credly.com/users/${CREDLY_USER}/badges.json`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Credly responded ${response.status}`);
  const { data } = (await response.json()) as { data: CredlyBadge[] };

  return {
    profileUrl: `https://www.credly.com/users/${CREDLY_USER}`,
    badges: data
      .map((badge) => ({
        id: badge.id,
        name: badge.badge_template.name,
        issuer: (badge.badge_template.issuer?.summary ?? "").replace(/^issued by\s+/i, ""),
        issuedAt: badge.issued_at_date,
        expiresAt: badge.expires_at_date,
        image: badge.badge_template.image_url,
        url: `https://www.credly.com/badges/${badge.id}`,
        skills: (badge.badge_template.skills ?? []).map((skill) => skill.name),
      }))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || a.name.localeCompare(b.name)),
  };
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

const SOURCES = { github: syncGithub, devto: syncDevto, credly: syncCredly } as const;
type SourceName = keyof typeof SOURCES;

/** Writes JSON only when it changed, so a no-op sync leaves the working tree clean. */
async function writeIfChanged(name: string, data: unknown): Promise<boolean> {
  const file = resolve(OUT_DIR, `${name}.json`);
  const next = `${JSON.stringify(data, null, 2)}\n`;
  const previous = await readFile(file, "utf8").catch(() => "");
  if (previous === next) return false;
  await writeFile(file, next);
  return true;
}

async function main() {
  const requested = process.argv.slice(2) as SourceName[];
  const names = requested.length ? requested : (Object.keys(SOURCES) as SourceName[]);
  await mkdir(OUT_DIR, { recursive: true });

  let failed = false;
  for (const name of names) {
    if (!(name in SOURCES)) {
      console.error(`Unknown source "${name}". Use one of: ${Object.keys(SOURCES).join(", ")}`);
      process.exitCode = 1;
      return;
    }
    try {
      const changed = await writeIfChanged(name, await SOURCES[name]());
      console.log(`${changed ? "updated  " : "unchanged"} ${name}`);
    } catch (error) {
      // Keep the last good snapshot; one flaky API must not wipe the others.
      failed = true;
      console.error(`failed    ${name}: ${(error as Error).message}`);
    }
  }
  if (failed) process.exitCode = 1;
}

await main();
