/**
 * What the portfolio shows. Set anything to false to hide it: the section or page goes away,
 * and so does every link to it (navigation, buttons, llms.txt, the sitemap, link previews).
 *
 * `page` values decide which pages are built, so restart `npm run dev` after changing one.
 * Everything else updates on save. This file is also read by astro.config.mjs, so it must
 * not import anything.
 *
 * @example
 *   import { site, linkTo } from "@/data/site";
 *   if (site.writing.home) { ... }
 *   linkTo("resume"); // "/resume", or "/#resume" without the page, or null without either
 */

export const site = {
  /** The envelope resume on the home page, and the /resume page with /resume.json. */
  resume: { home: true, page: true },

  /** "Selected work" on the home page, and /work with a page per case study. */
  work: { home: true, page: true },

  /**
   * "Projects I've built" on the home page, and /projects with a page per project.
   * `count` shows how many there are ("See all 16 projects").
   */
  projects: { home: true, page: true, count: true },

  /**
   * The GitHub section on the home page, part by part; it disappears when every part is off.
   * The calendar and merged PRs are also shown on /projects, and follow the same switches.
   */
  github: {
    /** Avatar, name and followers, linking to the GitHub profile. */
    profile: true,
    /** Stars, repos, pull requests, commits and languages, as numbers. */
    tiles: true,
    /** The language mix bar. */
    languages: true,
    /** Pinned repositories. */
    repos: true,
    /** The contributions calendar. */
    calendar: true,
    /** "Merged upstream": pull requests merged into other people's popular repositories. */
    upstream: true,
  },

  /** "Writing" on the home page, and the /writing page with the RSS feed. */
  writing: { home: true, page: true },

  /** "Certifications" on the home page. */
  certifications: { home: true },
};

/** Whether the home page has a GitHub section at all. */
export const showGithub = Object.values(site.github).some(Boolean);

/** An area that has both a home page section and a page of its own. */
export type Area = "resume" | "work" | "projects" | "writing";

/**
 * Where a link to an area goes: its own page or its section on the home page, whichever is
 * on, trying `prefer` first. Null when both are off, so the link is left out.
 *
 * @example linkTo("work", "home") // "/#work", or "/work" when the home section is off
 */
export function linkTo(area: Area, prefer: "page" | "home" = "page"): string | null {
  const { home, page } = site[area];
  const toPage = page ? `/${area}` : null;
  const toHome = home ? `/#${area}` : null;
  return prefer === "page" ? (toPage ?? toHome) : (toHome ?? toPage);
}
