import { CSSProperties, useEffect, useMemo, useState } from "react";
import { MdOutlineLanguage, MdStar } from "react-icons/md";
import { VscGitCommit, VscGitPullRequest, VscRepoForked } from "react-icons/vsc";

import { SectionTitle } from "@/Components/CommonElements";

import {
  TGithubShowcaseData,
  TRepository,
  getGithubShowcaseData,
  getLanguageBreakdown,
  getTotalStars,
} from "./services";

const MONO_FONT = "'Courier New', monospace";
const BORDER = "var(--color-github-calendar-cell-outline)";
const SURFACE = "var(--color-primary-background)";
const TEXT_COLOR = "var(--color-font)";

type TLanguageEntry = { name: string; color: string; pct: number; bytes: number };

function LanguageBar({ languages }: { languages: TLanguageEntry[] }) {
  const top8 = languages.slice(0, 8);
  const consumed = top8.reduce((sum, language) => sum + language.pct, 0);
  const otherPct = Math.max(0, 100 - consumed);

  return (
    <div>
      <div
        style={{
          display: "flex",
          borderRadius: 4,
          overflow: "hidden",
          height: 8,
          marginBottom: 12,
          border: `0.5px solid ${BORDER}`,
        }}
      >
        {top8.map((language) => (
          <div
            key={language.name}
            style={{
              width: `${language.pct}%`,
              background: language.color,
              transition: "width .35s",
            }}
            title={`${language.name} ${language.pct}%`}
          />
        ))}
        {otherPct > 0 ? (
          <div
            style={{
              flex: 1,
              background: SURFACE,
            }}
            title={`Other ${otherPct}%`}
          />
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "6px 16px",
        }}
      >
        {top8.map((language) => (
          <div
            key={language.name}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              color: TEXT_COLOR,
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: language.color,
                flexShrink: 0,
              }}
            />
            <span style={{ fontFamily: MONO_FONT }}>{language.name}</span>
            <span style={{ fontSize: 11, opacity: 0.7 }}>{language.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RepoCard({ repo }: { repo: TRepository }) {
  const topics = repo.repositoryTopics.nodes.slice(0, 3).map((topic) => topic.topic.name);

  return (
    <a
      href={repo.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        background: "var(--color-background)",
        border: `0.5px solid ${BORDER}`,
        borderRadius: 10,
        padding: "14px 16px",
        textDecoration: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 8,
        }}
      >
        <span
          style={{
            fontFamily: MONO_FONT,
            fontSize: 13,
            fontWeight: 500,
            color: TEXT_COLOR,
            wordBreak: "break-word",
          }}
        >
          {repo.name}
        </span>
        {repo.isArchived ? (
          <span
            style={{
              fontSize: 10,
              padding: "1px 7px",
              borderRadius: 20,
              border: `0.5px solid ${BORDER}`,
              color: TEXT_COLOR,
              opacity: 0.6,
              flexShrink: 0,
            }}
          >
            archived
          </span>
        ) : null}
      </div>

      {repo.description ? (
        <p
          style={{
            fontSize: 12,
            color: TEXT_COLOR,
            opacity: 0.8,
            lineHeight: 1.5,
            flex: 1,
            margin: 0,
          }}
        >
          {repo.description}
        </p>
      ) : null}

      {topics.length > 0 ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 4,
          }}
        >
          {topics.map((topic) => (
            <span
              key={topic}
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 20,
                border: `0.5px solid ${BORDER}`,
                color: TEXT_COLOR,
                opacity: 0.85,
                fontFamily: MONO_FONT,
                background: SURFACE,
              }}
            >
              {topic}
            </span>
          ))}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          gap: 14,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        {repo.primaryLanguage ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              color: TEXT_COLOR,
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: repo.primaryLanguage.color ?? "#888",
              }}
            />
            <span style={{ fontFamily: MONO_FONT }}>{repo.primaryLanguage.name}</span>
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            fontSize: 12,
            color: TEXT_COLOR,
            opacity: 0.75,
          }}
        >
          <MdStar />
          {repo.stargazerCount.toLocaleString()}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            fontSize: 12,
            color: TEXT_COLOR,
            opacity: 0.75,
          }}
        >
          <VscRepoForked />
          {repo.forkCount.toLocaleString()}
        </div>
      </div>
    </a>
  );
}

type TGithubShowcaseProps = {
  username?: string;
};

function getInitials(value: string) {
  const chunks = value.split(" ").filter(Boolean).slice(0, 2);

  if (!chunks.length) {
    return "GH";
  }

  return chunks
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2);
}

const sectionLabelStyle: CSSProperties = {
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: ".08em",
  color: TEXT_COLOR,
  opacity: 0.65,
  textTransform: "uppercase",
  marginBottom: 10,
};

const cardStyle: CSSProperties = {
  background: "var(--color-background)",
  border: `0.5px solid ${BORDER}`,
  borderRadius: 10,
  padding: "1rem 1.25rem",
};

const GithubShowcase = ({ username }: TGithubShowcaseProps) => {
  const [data, setData] = useState<TGithubShowcaseData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (!username) {
      setData(null);
      setError(null);
      setLoading(false);
      return () => {
        mounted = false;
      };
    }

    setAvatarFailed(false);
    setLoading(true);

    getGithubShowcaseData(username)
      .then((result) => {
        if (!mounted) {
          return;
        }

        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!mounted) {
          return;
        }

        const message = err instanceof Error ? err.message : "Failed to fetch GitHub showcase data.";
        setError(message);
      })
      .finally(() => {
        if (!mounted) {
          return;
        }

        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [username]);

  const repositoryNodes = data?.repositories.nodes ?? [];

  const languages = useMemo(() => getLanguageBreakdown(repositoryNodes), [repositoryNodes]);
  const totalStars = useMemo(() => getTotalStars(repositoryNodes), [repositoryNodes]);

  if (!username) {
    return null;
  }

  if (loading) {
    return (
      <div style={{ marginBottom: "4rem" }}>
        <SectionTitle
          as="h3"
          style={{ fontSize: "2rem", margin: "2rem 0 2rem 0" }}
        >
          Github Showcase
        </SectionTitle>
        <div
          style={{
            padding: "1.4rem",
            borderRadius: 10,
            border: `0.5px solid ${BORDER}`,
            fontFamily: MONO_FONT,
            fontSize: 13,
            color: TEXT_COLOR,
            opacity: 0.8,
          }}
        >
          Loading ...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ marginBottom: "4rem" }}>
        <SectionTitle
          as="h3"
          style={{ fontSize: "2rem", margin: "2rem 0 2rem 0" }}
        >
          Github Showcase
        </SectionTitle>
        <div
          style={{
            padding: "1.4rem",
            borderRadius: 10,
            border: `0.5px solid ${BORDER}`,
            color: TEXT_COLOR,
            opacity: 0.85,
            fontSize: 13,
          }}
        >
          Error: {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const displayName = data.name || username;
  const initials = getInitials(displayName);
  const pinnedOrTopRepos = data.pinnedItems.nodes.length > 0 ? data.pinnedItems.nodes : repositoryNodes.slice(0, 6);

  const metrics = [
    {
      label: "total stars",
      value: totalStars >= 1000 ? `${(totalStars / 1000).toFixed(1)}k` : String(totalStars),
      icon: <MdStar size={16} />,
    },
    {
      label: "public repos",
      value: data.repositories.totalCount,
      icon: <VscRepoForked size={16} />,
    },
    {
      label: "pull requests",
      value: data.contributionsCollection.totalPullRequestContributions.toLocaleString(),
      icon: <VscGitPullRequest size={16} />,
    },
    {
      label: "commits",
      value: data.contributionsCollection.totalCommitContributions.toLocaleString(),
      icon: <VscGitCommit size={16} />,
    },
    {
      label: "languages",
      value: languages.length,
      icon: <MdOutlineLanguage size={16} />,
    },
  ];

  return (
    <div style={{ marginBottom: "4rem" }}>
      <SectionTitle
        as="h3"
        style={{ fontSize: "2rem", margin: "2rem 0 2rem 0" }}
      >
        Github Showcase
      </SectionTitle>

      <div style={{ maxWidth: 860, margin: "0 auto" }}>
        <div
          style={{
            ...cardStyle,
            display: "flex",
            gap: 16,
            alignItems: "flex-start",
            marginBottom: 16,
          }}
        >
          {avatarFailed ? (
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                flexShrink: 0,
                border: `0.5px solid ${BORDER}`,
                background: SURFACE,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                fontWeight: 500,
                color: TEXT_COLOR,
                opacity: 0.85,
              }}
            >
              {initials}
            </div>
          ) : (
            <img
              src={data.avatarUrl}
              alt={displayName}
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                flexShrink: 0,
                border: `0.5px solid ${BORDER}`,
              }}
              onError={() => setAvatarFailed(true)}
            />
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 17, fontWeight: 500, color: TEXT_COLOR }}>{displayName}</span>
              <span style={{ fontFamily: MONO_FONT, fontSize: 13, color: TEXT_COLOR, opacity: 0.7 }}>@{username}</span>
              {data.company ? (
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 20,
                    background: SURFACE,
                    color: TEXT_COLOR,
                    opacity: 0.9,
                    border: `0.5px solid ${BORDER}`,
                  }}
                >
                  {data.company}
                </span>
              ) : null}
            </div>

            {data.bio ? (
              <p
                style={{
                  fontSize: 13,
                  color: TEXT_COLOR,
                  opacity: 0.85,
                  margin: "5px 0 8px",
                  lineHeight: 1.5,
                }}
              >
                {data.bio}
              </p>
            ) : null}

            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                fontSize: 12,
                color: TEXT_COLOR,
                alignItems: "center",
                opacity: 0.88,
              }}
            >
              {data.location ? <span>{data.location}</span> : null}
              {data.websiteUrl ? (
                <a
                  href={data.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: "var(--color-primary)",
                    textDecoration: "none",
                  }}
                >
                  {data.websiteUrl.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
              <span>
                <b style={{ fontWeight: 500, color: TEXT_COLOR }}>{data.followers.totalCount.toLocaleString()}</b>{" "}
                followers ·{" "}
                <b style={{ fontWeight: 500, color: TEXT_COLOR }}>{data.following.totalCount.toLocaleString()}</b>{" "}
                following
              </span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
            gap: 10,
            marginBottom: 16,
          }}
        >
          {metrics.map((metric) => (
            <div
              key={metric.label}
              style={{
                background: SURFACE,
                borderRadius: 8,
                padding: "12px 14px",
                border: `0.5px solid ${BORDER}`,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: TEXT_COLOR,
                  opacity: 0.7,
                  marginBottom: 4,
                  display: "flex",
                  gap: 5,
                  alignItems: "center",
                }}
              >
                {metric.icon ? <span style={{ display: "flex" }}>{metric.icon}</span> : null}
                {metric.label}
              </div>
              <div
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 20,
                  fontWeight: 500,
                  color: TEXT_COLOR,
                }}
              >
                {metric.value}
              </div>
            </div>
          ))}
        </div>

        <div style={{ ...cardStyle, marginBottom: 16 }}>
          <div style={sectionLabelStyle}>language breakdown</div>
          {languages.length ? (
            <LanguageBar languages={languages} />
          ) : (
            <div style={{ fontSize: 12, color: TEXT_COLOR, opacity: 0.75 }}>No language data available yet.</div>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: 10,
            marginBottom: 14,
          }}
        >
          {pinnedOrTopRepos.map((repo) => (
            <RepoCard
              key={repo.url}
              repo={repo}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default GithubShowcase;
