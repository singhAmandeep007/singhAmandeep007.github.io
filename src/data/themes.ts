/**
 * Colour themes, carried over from v1's palette switcher. Each theme sets three colours;
 * every other token (muted text, borders, calendar shades) is derived in global.css.
 *
 * @example
 *   document.documentElement.dataset.theme = themes[0].id;
 */

export type Theme = {
  id: string;
  label: string;
  primary: string;
  background: string;
  text: string;
  scheme: "dark" | "light";
};

export const themes: Theme[] = [
  { id: "signal", label: "Signal yellow", primary: "#f7e018", background: "#15161a", text: "#eceae3", scheme: "dark" },
  { id: "lime", label: "Lime", primary: "#a6e22e", background: "#0e110f", text: "#eceeea", scheme: "dark" },
  { id: "rose", label: "Rose", primary: "#ff0080", background: "#121014", text: "#efe9ee", scheme: "dark" },
  { id: "paper", label: "Paper red", primary: "#ff3b1f", background: "#ecebe5", text: "#161412", scheme: "light" },
  { id: "lagoon", label: "Lagoon", primary: "#1f9a9c", background: "#f6f8f7", text: "#101617", scheme: "light" },
];

export const DEFAULT_THEME = themes[0].id;

/** localStorage keys shared by the head bootstrap script, the theme panel and the hero. */
export const STORAGE_KEYS = { theme: "theme", motion: "motion", hero: "hero" } as const;
