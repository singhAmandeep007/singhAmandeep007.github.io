/** Serves /rss.xml: the dev.to articles. */
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";

import { profile } from "@/data/profile";
import { getArticles } from "@/lib/portfolio";

export const GET: APIRoute = async (context) => {
  return rss({
    title: `${profile.name}: writing`,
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
    ],
  });
};
