/**
 * Project groups, in the order they appear on /projects. Shared by the content schema
 * (src/content.config.ts) and the pages.
 *
 * @example projectGroups.ai // "AI and agent tooling"
 */
export const projectGroups = {
  ai: "AI and agent tooling",
  devtools: "Developer tooling",
  product: "Full-stack products",
  earlier: "Earlier work",
} as const;

export type ProjectGroup = keyof typeof projectGroups;

export const projectGroupKeys = Object.keys(projectGroups) as [ProjectGroup, ...ProjectGroup[]];
