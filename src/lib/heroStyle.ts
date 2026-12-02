/**
 * The look of the hero scene, chosen in the theme panel and remembered per browser.
 * Mirrors motion.ts: one place holds the value, and interested code subscribes to changes.
 *
 * @example
 *   const field = await mountSignalField(canvas, { motion: true, style: getHeroStyle() });
 *   onHeroStyleChange((style) => field.setStyle(style));
 */
import { STORAGE_KEYS } from "@/data/themes";

/** The available looks, in the order the theme panel lists them. */
export const HERO_STYLES = [
  { id: "shine", label: "Shine", hint: "A band of light sweeps across" },
  { id: "matte", label: "Matte", hint: "Steady light, no sweep" },
  { id: "depth", label: "Depth", hint: "One hard light, real shadows" },
  { id: "flat", label: "Flat", hint: "A simple outline, no lighting" },
] as const;

/** Id of one look, e.g. "depth". */
export type HeroStyleId = (typeof HERO_STYLES)[number]["id"];

export const DEFAULT_HERO_STYLE: HeroStyleId = "depth";

const EVENT = "herostylechange";
const isStyle = (value: unknown): value is HeroStyleId => HERO_STYLES.some((style) => style.id === value);

/** The saved look, or the default when none is saved. */
export function getHeroStyle(): HeroStyleId {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.hero);
    if (isStyle(saved)) return saved;
  } catch {}
  return DEFAULT_HERO_STYLE;
}

/** Saves the look and notifies subscribers. */
export function setHeroStyle(style: HeroStyleId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.hero, style);
  } catch {}
  window.dispatchEvent(new CustomEvent<HeroStyleId>(EVENT, { detail: style }));
}

/** Calls `listener` whenever the look changes. Returns an unsubscribe function. */
export function onHeroStyleChange(listener: (style: HeroStyleId) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<HeroStyleId>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
