// @ts-check
import { readdirSync } from "node:fs";

import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

/** v2 gave every project a page; each now redirects to the project's card on the home page. */
const projectRedirects = Object.fromEntries(
  readdirSync("./src/content/projects", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => [`/projects/${name}`, `/#project-${name}`])
);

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
      if (command !== "dev") return;
      // The shape playground: write a shape, see it live. See docs/shapes.md.
      injectRoute({ pattern: "/dev/shapes", entrypoint: "./src/dev/shapes.astro" });
      // A project's shape on its own, for scripts/art.ts to turn into card art.
      injectRoute({ pattern: "/dev/art", entrypoint: "./src/dev/art.astro" });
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
  integrations: [sitemap({ filter: (page) => !page.includes("/og/") }), localResume, devPages],
  // v1 and v2 routes, kept so existing links and search results still land somewhere useful.
  redirects: {
    "/about": "/#work",
    "/projects": "/#projects",
    ...projectRedirects,
    "/github": "/#contact",
    "/posts": "/writing",
    "/hire": "/#contact",
  },
  vite: {
    // Dev server only: bundle browser dependencies up front. Otherwise Vite finds some only when
    // a page that uses them first loads (the particles, the shape playground), re-bundles mid-session, and that page fails until a reload.
    optimizeDeps: {
      include: ["@tsparticles/engine", "@tsparticles/basic", "@tsparticles/shape-image", "yaml"],
    },
  },
  build: {
    // All CSS goes into the page (about 8 KB gzipped), so first paint never waits on a stylesheet request.
    inlineStylesheets: "always",
  },
});
