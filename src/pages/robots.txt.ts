/**
 * Serves /robots.txt. AI crawlers are named and allowed on purpose: being findable
 * when someone asks an assistant for an engineer is the point of this site.
 */
import type { APIRoute } from "astro";

const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
];

export const GET: APIRoute = ({ site }) => {
  const rules = [
    "User-agent: *",
    "Allow: /",
    "",
    ...AI_CRAWLERS.flatMap((bot) => [`User-agent: ${bot}`, "Allow: /", ""]),
  ];
  rules.push(`Sitemap: ${new URL("sitemap-index.xml", site)}`);
  return new Response(`${rules.join("\n")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
