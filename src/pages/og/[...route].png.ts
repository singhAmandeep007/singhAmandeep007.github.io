/**
 * Build-time Open Graph images (1200x630 PNG) for each page, so links shared on
 * LinkedIn, Slack or X show a real preview instead of a blank card.
 *
 * @example /og/home.png, /og/work/ai-tooling.png, /og/projects/onenote-mcp.png
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { Resvg } from "@resvg/resvg-js";
import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import satori from "satori";

import { profile } from "@/data/profile";
import { shows, site } from "@/data/site";
import { getProjects } from "@/lib/portfolio";

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

type Card = { title: string; subtitle: string };

export const getStaticPaths = (async () => {
  // One card per page that is built (src/data/site.ts decides which are).
  const cards: Record<string, Card> = {
    home: { title: profile.headline, subtitle: `${profile.name}, ${profile.title.toLowerCase()}` },
  };
  if (site.projects.page) {
    cards.projects = {
      title: "Projects",
      subtitle: "AI agents, MCP servers, developer tooling and full-stack products",
    };
    for (const project of await getProjects())
      cards[`projects/${project.slug}`] = { title: project.title, subtitle: project.stack.slice(0, 4).join(", ") };
  }
  if (site.work.page)
    for (const study of await getCollection("work"))
      cards[`work/${study.id}`] = { title: study.data.title, subtitle: `Case study, ${study.data.company}` };
  if (site.writing.page) cards.writing = { title: "Writing", subtitle: "Notes from building things, on dev.to" };
  if (site.about.page) cards.about = { title: "About me", subtitle: profile.tagline };
  if (shows("github", "page"))
    cards.github = {
      title: "GitHub",
      subtitle: "Contributions, pinned repositories and merged upstream pull requests",
    };
  if (site.certifications.page) cards.certifications = { title: "Certifications", subtitle: "Verified on Credly" };
  if (site.resume.page)
    cards.resume = { title: "Resume", subtitle: `${profile.name}: TypeScript, React, Go, AI agents` };
  return Object.entries(cards).map(([route, card]) => ({ params: { route }, props: card }));
}) satisfies GetStaticPaths;

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const require = createRequire(import.meta.url);
const fontPath = (weight: number) => require.resolve(`@fontsource/archivo/files/archivo-latin-${weight}-normal.woff`);
const fonts = Promise.all([400, 800].map(async (weight) => ({ weight, data: await readFile(fontPath(weight)) })));

const MARK =
  "M6.4 69.8L31.2 0L39.4 0L64.5 69.8L71 70.7L71 75L46.6 75L46.6 70.7L55.4 69.8L50.1 53.9L18.9 53.9L13.6 69.7L22.5 70.7L22.5 75L0 75L0 70.7L6.4 69.8ZM48.3 48.7L37 15.4L34.2 5.9L31.5 15.7L20.6 48.7L48.3 48.7Z";
const markUri = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 71 75"><path fill="#f7e018" fill-rule="evenodd" d="${MARK}"/></svg>`
).toString("base64")}`;

const h = (type: string, style: Record<string, unknown>, children?: unknown) => ({
  type,
  props: { style, children },
});

export const GET: APIRoute = async ({ props }) => {
  const { title, subtitle } = props as Card;
  const host = new URL(profile.site).host;

  const tree = h(
    "div",
    {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "64px 72px",
      background: "#15161a",
      color: "#eceae3",
      fontFamily: "Archivo",
    },
    [
      h("div", { display: "flex", alignItems: "center", gap: "18px", fontSize: 28, color: "#8f929b" }, [
        { type: "img", props: { src: markUri, width: 38, height: 40 } },
        profile.name,
      ]),
      h(
        "div",
        {
          display: "flex",
          fontSize: title.length > 60 ? 64 : 80,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: "-0.03em",
          maxWidth: "1000px",
        },
        title
      ),
      h("div", { display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 28 }, [
        h("div", { display: "flex", color: "#8f929b", maxWidth: "760px" }, subtitle),
        h("div", { display: "flex", color: "#f7e018" }, host),
      ]),
    ]
  );

  const svg = await satori(tree as never, {
    width: 1200,
    height: 630,
    fonts: (await fonts).map(({ weight, data }) => ({ name: "Archivo", data, weight: weight as 400 | 800 })),
  });
  const png = new Resvg(svg).render().asPng();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
