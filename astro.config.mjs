// @ts-check
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: "https://singhamandeep007.github.io",
  trailingSlash: "ignore",
  // Astro 7 defaults to JSX whitespace rules, which glue inline elements together.
  compressHTML: true,
  integrations: [react(), sitemap({ filter: (page) => !page.includes("/og/") })],
  // Old v1 routes, kept so existing links and search results still land somewhere useful.
  redirects: {
    "/about": "/#about",
    "/posts": "/writing",
    "/hire": "/#contact",
  },
  build: {
    inlineStylesheets: "auto",
  },
});
