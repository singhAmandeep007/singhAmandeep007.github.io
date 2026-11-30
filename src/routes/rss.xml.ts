/** Serves /rss.xml: case studies and dev.to articles in one feed. */
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import { profile } from "@/data/profile";
import { getArticles } from "@/lib/portfolio";

export const GET: APIRoute = async (context) => {
  const studies = await getCollection("work");
  return rss({
    title: `${profile.name}: work and writing`,
    description: profile.tagline,
    site: context.site!,
    items: [
      ...getArticles().map((article) => ({
        title: article.title,
        link: article.url,
        description: article.description,
        pubDate: new Date(article.publishedAt),
        categories: article.tags,
      })),
      ...studies.map((study) => ({
        title: study.data.title,
        link: `/work/${study.id}`,
        description: study.data.summary,
        categories: study.data.stack,
      })),
    ],
  });
};
