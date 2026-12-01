// @ts-check
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

import { linkTo, shows, site } from "./src/data/site.ts";

/**
 * Pages that only exist while developing. They live outside src/pages, so a build never
 * includes them.
 *
 * @type {import("astro").AstroIntegration}
 */
const devPages = {
  name: "dev-pages",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      // The shape playground: write a shape, see it live. See docs/shapes.md.
      if (command === "dev") injectRoute({ pattern: "/dev/shapes", entrypoint: "./src/dev/shapes.astro" });
    },
  },
};

/**
 * Pages that can be turned off in src/data/site.ts. They live in src/routes and are added
 * here only when on, so a page that is off is never built, linked or listed in the sitemap.
 *
 * @type {import("astro").AstroIntegration}
 */
const optionalPages = {
  name: "optional-pages",
  hooks: {
    "astro:config:setup": ({ injectRoute }) => {
      /** @type {[boolean, string, string][]} [on, URL pattern, file in src/routes] */
      const pages = [
        [site.about.page, "/about", "about.astro"],
        [site.projects.page, "/projects", "projects/index.astro"],
        [site.projects.page, "/projects/[slug]", "projects/[slug].astro"],
        [site.writing.page, "/writing", "writing.astro"],
        [site.writing.page, "/rss.xml", "rss.xml.ts"],
        [shows("github", "page"), "/github", "github.astro"],
      ];
      for (const [on, pattern, file] of pages) if (on) injectRoute({ pattern, entrypoint: `./src/routes/${file}` });
    },
  },
};

/**
 * The printable resume, /resume. It is never part of the published site: it exists in the
 * dev server, and in the private build `npm run resume:pdf` makes (RESUME_BUILD=1) to print
 * .private/Amandeep-Singh-Resume.pdf.
 *
 * @type {import("astro").AstroIntegration}
 */
const localResume = {
  name: "local-resume",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev" || process.env.RESUME_BUILD === "1")
        injectRoute({ pattern: "/resume", entrypoint: "./src/local/resume.astro" });
    },
  },
};

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: "https://singhamandeep007.github.io",
  trailingSlash: "ignore",
  // Astro 7 defaults to JSX whitespace rules, which glue inline elements together.
  compressHTML: true,
  integrations: [react(), sitemap({ filter: (page) => !page.includes("/og/") }), optionalPages, localResume, devPages],
  // Old v1 routes, kept so existing links and search results still land somewhere useful.
  redirects: {
    // v1's /about is now a page; with that page off it lands wherever About is.
    ...(site.about.page ? {} : { "/about": linkTo("about") ?? "/" }),
    "/posts": linkTo("writing") ?? "/",
    "/hire": "/#contact",
  },
  vite: {
    // Dev server only: bundle browser dependencies up front. Otherwise Vite finds some only when
    // a page that uses them first loads (the calendar island, the particles, the shape
    // playground), re-bundles mid-session, and that page fails until a reload.
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tsparticles/engine",
        "@tsparticles/basic",
        "@tsparticles/shape-image",
        "yaml",
      ],
    },
  },
  build: {
    // All CSS goes into the page (about 8 KB gzipped), so first paint never waits on a stylesheet request.
    inlineStylesheets: "always",
  },
});
