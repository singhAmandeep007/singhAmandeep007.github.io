/**
 * Shared GitHub access for the scripts in this folder (sync, new). The token comes from
 * `GITHUB_TOKEN` / `GH_TOKEN`, or from `gh auth token`, and is never written to disk.
 *
 * @example
 *   const data = await githubGraphql<{ viewer: { login: string } }>("{ viewer { login } }");
 */
import { execFileSync } from "node:child_process";

export const GITHUB_LOGIN = "singhAmandeep007";

let token: string | null = null;

/** Resolves a GitHub token once per run. */
export function getGithubToken(): string {
  if (token) return token;
  const fromEnv = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (fromEnv) return (token = fromEnv);
  try {
    return (token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim());
  } catch {
    throw new Error("No GitHub token: set GITHUB_TOKEN or sign in with `gh auth login`.");
  }
}

/** Runs a GraphQL query against the GitHub API and returns `data`, or throws with GitHub's message. */
export async function githubGraphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${getGithubToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (!response.ok || body.errors?.length || !body.data) {
    throw new Error(`GitHub GraphQL failed: ${body.errors?.map((e) => e.message).join("; ") ?? response.status}`);
  }
  return body.data;
}
