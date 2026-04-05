const GITHUB_GRAPHQL_ENDPOINT = "https://api.github.com/graphql";
const SHOWCASE_CACHE_TTL_MS = 1000 * 60 * 20;

export type TLanguage = {
  name: string;
  color: string | null;
};

export type TRepository = {
  name: string;
  description: string | null;
  url: string;
  stargazerCount: number;
  forkCount: number;
  isArchived: boolean;
  primaryLanguage: TLanguage | null;
  repositoryTopics: {
    nodes: { topic: { name: string } }[];
  };
  languages: {
    totalSize: number;
    edges: {
      size: number;
      node: TLanguage;
    }[];
  };
};

export type TGithubShowcaseData = {
  name: string | null;
  bio: string | null;
  location: string | null;
  company: string | null;
  websiteUrl: string | null;
  twitterUsername: string | null;
  avatarUrl: string;
  followers: { totalCount: number };
  following: { totalCount: number };
  pinnedItems: {
    nodes: TRepository[];
  };
  repositories: {
    totalCount: number;
    nodes: TRepository[];
  };
  contributionsCollection: {
    totalCommitContributions: number;
    totalPullRequestContributions: number;
    totalIssueContributions: number;
    totalRepositoryContributions: number;
    totalPullRequestReviewContributions: number;
  };
};

type TGithubShowcaseApiResponse = {
  data?: { user: TGithubShowcaseData | null };
  errors?: { message: string }[];
};

type TShowcaseCacheEntry = {
  createdAt: number;
  data: TGithubShowcaseData;
};

const showcaseCache = new Map<string, TShowcaseCacheEntry>();
const inflightShowcaseRequests = new Map<string, Promise<TGithubShowcaseData>>();

const SHOWCASE_QUERY = `
  query GithubShowcase($username: String!) {
    user(login: $username) {
      name
      bio
      location
      company
      websiteUrl
      twitterUsername
      avatarUrl
      followers { totalCount }
      following { totalCount }

      pinnedItems(first: 6, types: REPOSITORY) {
        nodes {
          ... on Repository {
            name
            description
            url
            stargazerCount
            forkCount
            isArchived
            primaryLanguage { name color }
            repositoryTopics(first: 5) {
              nodes { topic { name } }
            }
            languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
              totalSize
              edges {
                size
                node { name color }
              }
            }
          }
        }
      }

      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: STARGAZERS, direction: DESC }
        isFork: false
      ) {
        totalCount
        nodes {
          name
          description
          url
          stargazerCount
          forkCount
          isArchived
          primaryLanguage { name color }
          repositoryTopics(first: 3) {
            nodes { topic { name } }
          }
          languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
            totalSize
            edges {
              size
              node { name color }
            }
          }
        }
      }

      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        totalPullRequestReviewContributions
      }
    }
  }
`;

function getGithubToken() {
  const token = import.meta.env.VITE_APP_GITHUB_TOKEN as string | undefined;

  if (!token) {
    throw new Error("Missing VITE_APP_GITHUB_TOKEN. Add it to your environment variables.");
  }

  return token;
}

async function githubFetch<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch(GITHUB_GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `bearer ${getGithubToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as TGithubShowcaseApiResponse;

  if (payload.errors?.length) {
    throw new Error(payload.errors.map((error) => error.message).join("; "));
  }

  if (!payload.data) {
    throw new Error("GitHub GraphQL returned an empty response.");
  }

  return payload.data as T;
}

export async function getGithubShowcaseData(username: string): Promise<TGithubShowcaseData> {
  const cacheKey = username.trim().toLowerCase();
  const now = Date.now();

  const cached = showcaseCache.get(cacheKey);
  if (cached && now - cached.createdAt < SHOWCASE_CACHE_TTL_MS) {
    return cached.data;
  }

  const inflight = inflightShowcaseRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const requestPromise = (async () => {
    const data = await githubFetch<{ user: TGithubShowcaseData | null }>(SHOWCASE_QUERY, { username });

    if (!data.user) {
      throw new Error("GitHub user not found.");
    }

    const normalized = {
      ...data.user,
      pinnedItems: {
        nodes: (data.user.pinnedItems.nodes ?? []).filter((repo): repo is TRepository => Boolean(repo)),
      },
      repositories: {
        ...data.user.repositories,
        nodes: (data.user.repositories.nodes ?? []).filter((repo): repo is TRepository => Boolean(repo)),
      },
    };

    showcaseCache.set(cacheKey, {
      createdAt: Date.now(),
      data: normalized,
    });

    return normalized;
  })();

  inflightShowcaseRequests.set(cacheKey, requestPromise);

  try {
    return await requestPromise;
  } finally {
    inflightShowcaseRequests.delete(cacheKey);
  }
}

export function getTotalStars(repos: TGithubShowcaseData["repositories"]["nodes"]): number {
  return repos.reduce((acc, repo) => acc + repo.stargazerCount, 0);
}

export function getLanguageBreakdown(
  repos: TGithubShowcaseData["repositories"]["nodes"]
): { name: string; color: string; bytes: number; pct: number }[] {
  const map = new Map<string, { color: string; bytes: number }>();

  for (const repo of repos) {
    for (const edge of repo.languages.edges) {
      const previous = map.get(edge.node.name);
      map.set(edge.node.name, {
        color: edge.node.color ?? "#888888",
        bytes: (previous?.bytes ?? 0) + edge.size,
      });
    }
  }

  const total = Array.from(map.values()).reduce((sum, value) => sum + value.bytes, 0);

  if (total === 0) {
    return [];
  }

  return Array.from(map.entries())
    .map(([name, { color, bytes }]) => ({
      name,
      color,
      bytes,
      pct: Math.round((bytes / total) * 100),
    }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 10);
}
