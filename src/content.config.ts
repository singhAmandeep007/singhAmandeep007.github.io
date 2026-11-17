/**
 * Content collections: one folder per project and per case study, with its media alongside.
 *
 *   src/content/projects/<slug>/index.md   (+ screenshots and videos in the same folder)
 *   src/content/work/<slug>/index.md
 *
 * Create new entries with `npm run new -- project <repo>` or `npm run new -- work <slug>`.
 * A typo or missing field fails the build with a message naming the file and field.
 *
 * @example
 *   import { getCollection } from "astro:content";
 *   const projects = await getCollection("projects");
 */
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

import { projectGroupKeys } from "@/data/groups";

// ---------------------------------------------------------------------------
// Shared fields
// ---------------------------------------------------------------------------

/** A headline number, e.g. { value: "-90%", label: "cold build time" }. */
const metric = z.object({ value: z.string(), label: z.string() });

/**
 * A slide. `src` is either a file next to index.md ("./home.png", "./demo.mp4") or a full URL
 * (e.g. Cloudinary). Images vs videos are told apart by the file extension.
 */
const media = z.object({ src: z.string(), caption: z.string() });

/** Folder name becomes the id (and the URL slug): projects/onenote-mcp/index.md -> "onenote-mcp". */
const folderLoader = (base: string) =>
  glob({ pattern: "*/index.md", base, generateId: ({ entry }) => entry.split("/")[0] });

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

const projects = defineCollection({
  loader: folderLoader("./src/content/projects"),
  schema: z.object({
    title: z.string(),
    /** One or two sentences: what it does and why it is interesting. */
    summary: z.string(),
    group: z.enum(projectGroupKeys),
    /** Lower numbers come first, everywhere projects are listed. */
    order: z.number(),
    /** Shown on the home page. */
    featured: z.boolean().default(false),
    /** Repository name under github.com/singhAmandeep007. Stars, language and the code link come from the sync. */
    repo: z.string().optional(),
    tags: z.array(z.string()).default([]),
    /** Technologies; names with a logo in src/data/techLogos.ts show the logo. */
    stack: z.array(z.string()).default([]),
    highlights: z.array(z.string()).default([]),
    metrics: z.array(metric).max(4).default([]),
    links: z.object({ demo: z.url().optional(), article: z.url().optional(), code: z.url().optional() }).default({}),
    media: z.array(media).default([]),
  }),
});

const work = defineCollection({
  loader: folderLoader("./src/content/work"),
  schema: z.object({
    title: z.string(),
    /** One sentence: the outcome, not the activity. Shown in lists and link previews. */
    summary: z.string(),
    company: z.string(),
    role: z.string(),
    period: z.string(),
    order: z.number(),
    tags: z.array(z.string()).default([]),
    stack: z.array(z.string()),
    metrics: z.array(metric).max(4),
    links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
    media: z.array(media).default([]),
  }),
});

export const collections = { projects, work };
