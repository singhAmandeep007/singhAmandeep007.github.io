/**
 * Pulls portfolio data from GitHub, dev.to and Credly into `src/data/synced/*.json`.
 *
 * Runs locally or from the "Sync content" GitHub Action (weekly, or on demand), never during a
 * build, so builds never depend on third-party APIs and every data change is a reviewable diff.
 * The GitHub token (see scripts/github.ts) never reaches the browser.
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

type SyncedRepo = {
  name: string;
  url: string;
  description: string | null;
  homepage: string | null;
  stars: number;
  forks: number;
  language: string | null;
  languageColor: string | null;
  topics: string[];
  /** "owner/repo" this was forked from; the site lists forks only when they are curated. */
  forkOf: string | null;
  createdAt: string;
  pushedAt: string;
};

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
    login name bio location websiteUrl avatarUrl
    followers { totalCount }
    following { totalCount }
    pullRequestsTotal: pullRequests { totalCount }
    pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { name } } }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes {
        name url description homepageUrl stargazerCount forkCount isArchived isFork createdAt pushedAt
        parent { nameWithOwner }
        primaryLanguage { name color }
        repositoryTopics(first: 20) { nodes { topic { name } } }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
      }
    }
    pullRequests(first: 100, states: MERGED, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        title url mergedAt
        repository { nameWithOwner url stargazerCount owner { login } }
      }
    }
    contributionsCollection {
      totalCommitContributions
      contributionYears
    }
  }
}`;

type Language = { name: string; color: string | null };

type GithubQueryResult = {
  user: {
    login: string;
    name: string;
    bio: string | null;
    location: string | null;
    websiteUrl: string | null;
    avatarUrl: string;
    followers: { totalCount: number };
    following: { totalCount: number };
    pullRequestsTotal: { totalCount: number };
    pinnedItems: { nodes: { name: string }[] };
    repositories: {
      totalCount: number;
      nodes: {
        name: string;
        url: string;
        description: string | null;
        homepageUrl: string | null;
        stargazerCount: number;
        forkCount: number;
        isArchived: boolean;
        isFork: boolean;
        parent: { nameWithOwner: string } | null;
        createdAt: string;
        pushedAt: string;
        primaryLanguage: Language | null;
        repositoryTopics: { nodes: { topic: { name: string } }[] };
        languages: { edges: { size: number; node: Language }[] };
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
    contributionsCollection: { totalCommitContributions: number; contributionYears: number[] };
  };
};

type CalendarDay = { date: string; contributionCount: number; contributionLevel: string };

const LEVELS: Record<string, number> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

/**
 * Fetches one contribution calendar per year in a single request, stored compactly:
 * the first date, then one level digit and one count per day.
 */
async function fetchYearlyCalendars(years: number[]) {
  const fields = years
    .map(
      (year) =>
        `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") {
          contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
        }`
    )
    .join("\n");
  const data = await githubGraphql<{
    user: Record<
      string,
      { contributionCalendar: { totalContributions: number; weeks: { contributionDays: CalendarDay[] }[] } }
    >;
  }>(`query ($login: String!) { user(login: $login) { ${fields} } }`, { login: GITHUB_LOGIN });

  return years
    .map((year) => {
      const calendar = data.user[`y${year}`].contributionCalendar;
      const days = calendar.weeks.flatMap((week) => week.contributionDays);
      return {
        year,
        total: calendar.totalContributions,
        firstDate: days[0]?.date ?? `${year}-01-01`,
        levels: days.map((day) => LEVELS[day.contributionLevel] ?? 0).join(""),
        counts: days.map((day) => day.contributionCount),
      };
    })
    .sort((a, b) => a.year - b.year);
}

async function syncGithub() {
  const { user } = await githubGraphql<GithubQueryResult>(GITHUB_QUERY, { login: GITHUB_LOGIN });
  const owned = user.repositories.nodes.filter((repo) => !repo.isArchived);

  const repos: SyncedRepo[] = owned
    .map((repo) => ({
      name: repo.name,
      url: repo.url,
      description: repo.description,
      homepage: repo.homepageUrl || null,
      stars: repo.stargazerCount,
      forks: repo.forkCount,
      language: repo.primaryLanguage?.name ?? null,
      languageColor: repo.primaryLanguage?.color ?? null,
      topics: repo.repositoryTopics.nodes.map((node) => node.topic.name).sort(),
      forkOf: repo.isFork ? (repo.parent?.nameWithOwner ?? "unknown") : null,
      createdAt: repo.createdAt,
      pushedAt: repo.pushedAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Language mix across my own (non-fork) repositories, by bytes of code.
  const languageBytes = new Map<string, { name: string; color: string | null; bytes: number }>();
  for (const repo of owned.filter((r) => !r.isFork)) {
    for (const edge of repo.languages.edges) {
      const entry = languageBytes.get(edge.node.name) ?? { ...edge.node, bytes: 0 };
      entry.bytes += edge.size;
      languageBytes.set(edge.node.name, entry);
    }
  }
  const totalBytes = [...languageBytes.values()].reduce((sum, l) => sum + l.bytes, 0) || 1;
  const languages = [...languageBytes.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .map((l) => ({ name: l.name, color: l.color, share: Math.round((l.bytes / totalBytes) * 1000) / 10 }));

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

  const calendars = await fetchYearlyCalendars(user.contributionsCollection.contributionYears);

  return {
    profile: {
      login: user.login,
      name: user.name,
      bio: user.bio,
      location: user.location,
      website: user.websiteUrl,
      avatarUrl: user.avatarUrl,
      followers: user.followers.totalCount,
      following: user.following.totalCount,
    },
    stats: {
      publicRepos: user.repositories.totalCount,
      totalStars: owned.filter((r) => !r.isFork).reduce((sum, r) => sum + r.stargazerCount, 0),
      pullRequests: user.pullRequestsTotal.totalCount,
      commitsLastYear: user.contributionsCollection.totalCommitContributions,
      languages: languages.length,
    },
    pinned: user.pinnedItems.nodes.map((node) => node.name),
    languages,
    repos,
    contributions,
    calendars,
  };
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

async function syncDevto() {
  const response = await fetch(`https://dev.to/api/articles?username=${DEVTO_USERNAME}&per_page=100`);
  if (!response.ok) throw new Error(`dev.to responded ${response.status}`);
  const articles = (await response.json()) as DevtoArticle[];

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
