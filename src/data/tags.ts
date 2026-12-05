/**
 * The tags a project can have, in the order the filter on the home page shows them. This is
 * the only place a tag is defined: a project that uses any other tag fails the build
 * (src/content.config.ts), and the filter chips and their counts come from here.
 *
 * `includes` makes a tag match other filters too: a full-stack project also shows under
 * Frontend and Backend, without listing those tags itself.
 *
 * @example
 *   import { tags, matchedTags } from "@/data/tags";
 *   tags.ai.label; // "AI"
 *   matchedTags(["fullstack"]); // ["fullstack", "frontend", "backend"]
 */

type TagDefinition = { label: string; includes?: readonly string[] };

export const tags = {
  ai: { label: "AI" },
  devtools: { label: "Dev tools" },
  fullstack: { label: "Full-stack", includes: ["frontend", "backend"] },
  frontend: { label: "Frontend" },
  backend: { label: "Backend" },
  data: { label: "Data" },
  automation: { label: "Automation" },
} as const satisfies Record<string, TagDefinition>;

/** A tag id: a key of `tags`. */
export type Tag = keyof typeof tags;

/** Every tag id, in order; the content schema accepts only these. */
export const tagKeys = Object.keys(tags) as [Tag, ...Tag[]];

/**
 * Every filter a project with these tags shows under: its own tags, plus those they include.
 *
 * @example matchedTags(["ai", "fullstack"]) // ["ai", "fullstack", "frontend", "backend"]
 */
export function matchedTags(own: readonly Tag[]): Tag[] {
  const included = own.flatMap((tag) => {
    const definition: TagDefinition = tags[tag];
    return (definition.includes ?? []) as Tag[];
  });
  return [...new Set([...own, ...included])];
}
