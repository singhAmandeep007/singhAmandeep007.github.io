/**
 * Content collections: one folder per project, with its shape's SVG and card art alongside,
 * plus the hero moments.
 *
 *   src/content/projects/<slug>/index.md   (+ <shape>.svg, and art.webp from `npm run art`)
 *   src/content/hero.md                    (the home page's shapes and the headline for each)
 *
 * Create new projects with `npm run new -- project <repo>`.
 * A typo or missing field fails the build with a message naming the file and field.
 *
 * @example
 *   import { getCollection } from "astro:content";
 *   const projects = await getCollection("projects");
 */
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

import { shapeNames } from "@/data/shapes";
import { tagKeys } from "@/data/tags";
import { shapeSchema } from "@/lib/shapes/schema";

// ---------------------------------------------------------------------------
// Shared fields
// ---------------------------------------------------------------------------

/**
 * A 3D shape: the name of one in src/data/shapes.ts ("stack"), or a shape written out in full.
 * See docs/shapes.md.
 */
const shapeField = z.union([z.enum(shapeNames), shapeSchema]);

/** Folder name becomes the id (and the card's anchor): projects/onenote-mcp/index.md -> "onenote-mcp". */
const folderLoader = (base: string) =>
  glob({ pattern: "*/index.md", base, generateId: ({ entry }) => entry.split("/")[0] });

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

const projects = defineCollection({
  loader: folderLoader("./src/content/projects"),
  schema: z.object({
    title: z.string(),
    /** One short sentence: what it does. The README and write-up hold the rest. */
    summary: z.string().max(140),
    /** Lower numbers come first in the carousel. */
    order: z.number(),
    /** Earlier work, shown only after the carousel's last card is opened. */
    earlier: z.boolean().default(false),
    /** Repository name under github.com/singhAmandeep007. Stars, date and the code link come from the sync. */
    repo: z.string().optional(),
    /** Topics from src/data/tags.ts. */
    tags: z.array(z.enum(tagKeys)).min(1),
    /** Technologies, the most telling first. */
    stack: z.array(z.string()).min(1).max(6),
    links: z.object({ demo: z.url().optional(), article: z.url().optional(), code: z.url().optional() }).default({}),
    /** Drawn on the card as glyph art (`npm run art`). */
    shape: shapeField,
  }),
});

/**
 * The home page hero: a list of moments, each a shape and the headline shown while it is on
 * screen. One file, src/content/hero.md; the shapes cycle in its order.
 */
const hero = defineCollection({
  loader: glob({ pattern: "hero.md", base: "./src/content" }),
  schema: z.object({
    moments: z
      .array(
        z.strictObject({
          shape: shapeField,
          /** Name under the scene; defaults to the shape's own label. */
          label: z.string().max(24).optional(),
          /** The headline. **Bold** marks the phrase to highlight. Defaults to `headline` in src/data/profile.ts. */
          text: z.string().max(120).optional(),
        })
      )
      .min(1)
      .max(12),
  }),
});

export const collections = { projects, hero };
