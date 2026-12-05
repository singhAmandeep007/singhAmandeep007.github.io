/**
 * Tuning for the 3D glyph scene, on the home page and in the dev-only playground and card art pages.
 *
 * Most values are multipliers: 1 means "as designed", 0.5 half of that, 2 twice. Change a
 * number, save, and the dev server reloads the page. The four looks in the palette button
 * (Shine, Matte, Depth, Flat) are presets on top of these; see STYLES in
 * src/scripts/signal-field.ts.
 *
 * @example
 *   import { sceneSettings } from "@/data/scene";
 *   sceneSettings.glass.reflection; // 1
 */

/** Shape of `sceneSettings`. */
export type SceneSettings = typeof sceneSettings;

export const sceneSettings = {
  /** Size of the shape. 1.15 is 15% larger. */
  size: {
    /** On the home page. */
    home: 1,
    /** In the shape playground and card art, where it is fitted to an element. */
    page: 1,
  },

  /** Glyph size in CSS pixels. Smaller is finer, and costs more to draw. */
  cell: { home: 12, page: 9, phone: 6 },

  /** How the shape answers the cursor. It always turns about its own centre and never moves off it. */
  follow: {
    /** How far it turns towards the cursor. 0 = it ignores the cursor. */
    turn: 1,
    /** How quickly it catches up with the cursor. 0.5 = lazy, 2 = snappy. */
    speed: 1,
    /** How far the light moves with the cursor. */
    light: 1,
  },

  /** The slow turn from side to side when nothing else moves the shape. 0 = it holds still. */
  sway: 1,

  /** The glass floor under the shape. */
  glass: {
    /** Strength of the reflection. 0 = no reflection. */
    reflection: 1,
    /** How far down the reflection reaches before it fades out. */
    depth: 1,
  },

  /** Spread between shade and highlight. Below 1 is flatter, above 1 is punchier. */
  contrast: 1,

  /**
   * Crispness, from 0 to 1. Higher tightens the rounded corners of every shape and deepens
   * the step in tone where two faces meet. 0 leaves shapes as soft as they were modelled.
   */
  sharpness: 0.6,

  /** The soft light around the shape on dark themes, and the soft shadow under it on light ones. */
  glow: 1,

  /** How often a cell flashes to the highlight tone. 0 = never. */
  twinkle: 1,

  /** What the shape does as the page scrolls away from it. */
  scroll: {
    /**
     * "stay": it stays where it is in the hero and scrolls away with the page, like the text.
     * "rain": it stays on screen and falls apart, each column of glyphs dropping at its own speed.
     * "fade": it stays on screen and fades out.
     */
    mode: "stay" as "stay" | "rain" | "fade",
    /** For "rain" and "fade": scroll distance over which it leaves, as a share of the screen height. */
    distance: 0.85,
  },

  /** Morphing between shapes on the home page, in milliseconds. */
  morph: {
    /** How long one shape takes to melt into the next. */
    duration: 900,
    /** How long a shape rests before the next one starts on its own. */
    rest: 9000,
  },

  /** How long the shape takes to surface when the page loads, in milliseconds. 0 = it is simply there. */
  intro: 1600,
};
