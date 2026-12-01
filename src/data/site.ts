/**
 * What the portfolio shows, and where. Each area can appear as a section on the home page
 * (`home`), as a page of its own (`page`), both, or neither. Whatever is off disappears with
 * every link to it: navigation, buttons, llms.txt, the sitemap and link previews.
 *
 * `page` values decide which pages are built, so restart `npm run dev` after changing one.
 * Everything else updates on save. This file is also read by astro.config.mjs, so it must
 * not import anything.
 *
 * @example
 *   import { site, linkTo } from "@/data/site";
 *   if (site.writing.home) { ... }
 *   linkTo("writing"); // "/writing", or "/#writing" without the page, or null without either
 */

export const site = {
  /**
   * Story and quick facts: /about, or a section on the home page. Also holds the
   * certifications (from Credly, when `certifications` is on) and the envelope resume.
   */
  about: { home: false, page: true, certifications: true },

  /**
   * The resume is not published with the site. `npm run resume:pdf` writes it to .private/
   * (never committed); upload it wherever you like and put its share link in `url`.
   *
   * `envelope`: the envelope resume (with its Download button) inside About.
   * `url`: where Download points, e.g. a Google Drive share link. While it is null the
   * button shows but does nothing.
   */
  resume: { envelope: true, url: null as string | null },

  /**
   * Projects: "Projects I've built" on the home page (featured ones only), and /projects with a
   * page per project. `count` shows how many there are on the home page ("See all 16 projects").
   */
  projects: { home: false, page: true, count: true },

  /** GitHub: /github, or a section on the home page, part by part. It is left out when every part is off. */
  github: {
    home: false,
    page: true,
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

  /** Articles from dev.to: a section on the home page (the latest three), and /writing with the RSS feed. */
  writing: { home: false, page: true },
};

const { home: _home, page: _page, ...githubParts } = site.github;
/** Whether any part of the GitHub area is on. */
const githubHasParts = Object.values(githubParts).some(Boolean);

/** An area with a home page section and a page of its own. */
export type Area = "about" | "projects" | "github" | "writing";

/**
 * Whether an area shows on the home page or as a page.
 *
 * @example shows("github", "home") // false with the defaults above
 */
export function shows(area: Area, where: "home" | "page"): boolean {
  if (area === "github" && !githubHasParts) return false;
  return site[area][where];
}

/**
 * Where a link to an area goes: its own page or its section on the home page, whichever is
 * on, trying `prefer` first. "resume" goes to the envelope in About. Null when there is
 * nowhere to go, so the link is left out.
 *
 * @example linkTo("projects", "home") // "/#projects", or "/projects" when the home section is off
 */
export function linkTo(area: Area | "resume", prefer: "page" | "home" = "page"): string | null {
  if (area === "resume") {
    const about = shows("about", "page") ? "/about" : shows("about", "home") ? "/" : null;
    return site.resume.envelope && about ? `${about}#resume` : null;
  }
  const toPage = shows(area, "page") ? `/${area}` : null;
  const toHome = shows(area, "home") ? `/#${area}` : null;
  return prefer === "page" ? (toPage ?? toHome) : (toHome ?? toPage);
}
