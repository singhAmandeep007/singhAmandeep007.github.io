const GITHUB_GRAPHQL_ENDPOINT = "https://api.github.com/graphql";
const CONTRIBUTIONS_CACHE_TTL_MS = 1000 * 60 * 20;

export type TContributionLevel = "NONE" | "FIRST_QUARTILE" | "SECOND_QUARTILE" | "THIRD_QUARTILE" | "FOURTH_QUARTILE";

export type TContributionCalendarDay = {
  color: string;
  contributionCount: number;
  contributionLevel: TContributionLevel;
  date: string;
  weekday: number;
};

export type TContributionCalendarWeek = {
  contributionDays: TContributionCalendarDay[];
};

export type TContributionCalendarMonth = {
  name: string;
  firstDay: string;
  year: number;
  totalWeeks: number;
};

export type TContributionCalendar = {
  totalContributions: number;
  months: TContributionCalendarMonth[];
  colors: string[];
  weeks: TContributionCalendarWeek[];
};

export type TGithubContributionYearData = {
  year: number;
  contributionCalendar: TContributionCalendar;
};

type TGraphQLError = {
  message: string;
};

type TGraphQLApiResponse<T> = {
  data?: T;
  errors?: TGraphQLError[];
};

type TGithubContributionYearsResponse = {
  user: {
    contributionsCollection: {
      contributionYears: number[];
    };
  } | null;
};

type TGithubContributionCalendarsResponse = {
  user: Record<string, { contributionCalendar: TContributionCalendar } | null> | null;
};

type TContributionsCacheEntry = {
  createdAt: number;
  data: TGithubContributionYearData[];
};

const contributionsCache = new Map<string, TContributionsCacheEntry>();
const inflightRequests = new Map<string, Promise<TGithubContributionYearData[]>>();

const CONTRIBUTION_CALENDAR_FIELDS = `
  contributionCalendar {
    totalContributions
    months {
      name
      firstDay
      year
      totalWeeks
    }
    colors
    weeks {
      contributionDays {
        color
        contributionCount
        contributionLevel
        date
        weekday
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

async function runGithubQuery<T>(query: string, variables: Record<string, unknown>) {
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

  const payload = (await response.json()) as TGraphQLApiResponse<T>;

  if (payload.errors?.length) {
    const message = payload.errors.map((error) => error.message).join("; ");
    throw new Error(`GitHub GraphQL returned errors: ${message}`);
  }

  if (!payload.data) {
    throw new Error("GitHub GraphQL returned an empty response.");
  }

  return payload.data;
}

function toYearAlias(year: number) {
  return `year${year}`;
}

function buildCalendarsByYearQuery(years: number[]) {
  const yearlySections = years
    .map((year) => {
      return `${toYearAlias(year)}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") { ${CONTRIBUTION_CALENDAR_FIELDS} }`;
    })
    .join("\n");

  return `query GithubContributionCalendarsByYear($username: String!) {
    user(login: $username) {
      ${yearlySections}
    }
  }`;
}

async function getContributionYears(username: string) {
  const data = await runGithubQuery<TGithubContributionYearsResponse>(
    `query GithubContributionYears($username: String!) {
      user(login: $username) {
        contributionsCollection {
          contributionYears
        }
      }
    }`,
    { username }
  );

  const years = data.user?.contributionsCollection.contributionYears ?? [];
  return [...new Set(years)].sort((a, b) => a - b);
}

export async function getGithubContributionCalendars(username: string) {
  const cacheKey = username.trim().toLowerCase();
  const now = Date.now();

  const cached = contributionsCache.get(cacheKey);

  if (cached && now - cached.createdAt < CONTRIBUTIONS_CACHE_TTL_MS) {
    return cached.data;
  }

  const inflight = inflightRequests.get(cacheKey);

  if (inflight) {
    return inflight;
  }

  const requestPromise = (async () => {
    const years = await getContributionYears(username);

    if (!years.length) {
      return [] as TGithubContributionYearData[];
    }

    const query = buildCalendarsByYearQuery(years);
    const data = await runGithubQuery<TGithubContributionCalendarsResponse>(query, { username });

    const userData = data.user ?? {};

    const calendars = years
      .map((year) => {
        const alias = toYearAlias(year);
        const contributionCalendar = userData[alias]?.contributionCalendar;

        if (!contributionCalendar) {
          return null;
        }

        return {
          year,
          contributionCalendar,
        };
      })
      .filter((entry): entry is TGithubContributionYearData => entry !== null);

    contributionsCache.set(cacheKey, {
      createdAt: Date.now(),
      data: calendars,
    });

    return calendars;
  })();

  inflightRequests.set(cacheKey, requestPromise);

  try {
    return await requestPromise;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}
