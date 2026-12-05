/**
 * Site-wide switches.
 *
 * @example
 *   import { site } from "@/data/site";
 *   if (site.resume.url) { ... }
 */

export const site = {
  /**
   * The resume is not published with the site. `npm run resume:pdf` writes it to .private/
   * (never committed); upload it wherever you like and put its share link in `url`, e.g. a
   * Google Drive link. While it is null the resume section and its menu link are left out.
   */
  resume: { url: null as string | null },
};
