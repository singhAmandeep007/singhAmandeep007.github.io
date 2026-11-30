/**
 * Named shapes for the glyph scene. The home page uses them by name in src/content/hero.md;
 * a project or case study can too (`shape: stack`), or define its own in frontmatter.
 *
 * The format is described in src/lib/shapes/schema.ts and docs/shapes.md. Try changes live
 * at /dev/shapes while `npm run dev` is running.
 *
 * @example
 *   import { shapes } from "@/data/shapes";
 *   import { compileScene } from "@/lib/shapes/compile";
 *   const scene = compileScene([shapes.stack]);
 */
import type { ShapeInput } from "@/lib/shapes/schema";

/** The "A" mark: the brand logo's outline, in its 71 x 75 box. */
const MARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 71 75"><path fill-rule="evenodd" d="M6.4 69.8L31.2 0L39.4 0L64.5 69.8L71 70.7L71 75L46.6 75L46.6 70.7L55.4 69.8L50.1 53.9L18.9 53.9L13.6 69.7L22.5 70.7L22.5 75L0 75L0 70.7L6.4 69.8ZM48.3 48.7L37 15.4L34.2 5.9L31.5 15.7L20.6 48.7L48.3 48.7Z"/></svg>';

/** Code brackets: two chevrons and a slash, drawn as round-ended strokes. */
const BRACKETS_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.905 -0.645 1.81 1.29" fill="none" stroke="#000" stroke-width="0.17" stroke-linecap="round" stroke-linejoin="round"><path d="M-0.42 -0.4L-0.82 0L-0.42 0.4M0.42 -0.4L0.82 0L0.42 0.4M0.16 -0.56L-0.16 0.56"/></svg>';

/**
 * Every named shape. The key is what frontmatter refers to.
 *
 * @example shapes.stack.parts.length // 1
 */
export const shapes = {
  mark: {
    label: "<A />",
    view: "front",
    parts: [{ svg: MARK_SVG, round: 0.008 }],
  },
  brackets: {
    label: "web apps",
    view: "front",
    parts: [{ svg: BRACKETS_SVG, size: 1.52, round: 0.008 }],
  },
  // Three slabs, one above the other.
  stack: {
    label: "full stack",
    view: "iso",
    parts: [{ box: [0.84, 0.16, 0.84], round: 0.03, at: [0, -0.4, 0], repeat: { count: 3, step: [0, 0.4, 0] } }],
  },
  // Three stacked discs, the classic data store.
  store: {
    label: "petabytes",
    view: "above",
    parts: [{ cylinder: [0.51, 0.3], round: 0.03, at: [0, -0.44, 0], repeat: { count: 3, step: [0, 0.44, 0] } }],
  },
  // The frame of a cube, a scaffold.
  frame: {
    label: "dev tooling",
    view: "iso",
    parts: [{ frame: [0.944, 0.944, 0.944], bar: 0.148, round: 0.012 }],
  },
  // A hub with six nodes circling it, three high and three low.
  agents: {
    label: "AI agents",
    view: [25.8, 0],
    parts: [
      { sphere: 0.3 },
      { sphere: 0.17, at: [0.72, -0.22, 0], repeat: { count: 3, around: "y" }, spin: { axis: "y", speed: -23 } },
      { sphere: 0.17, at: [0.36, 0.22, 0.6235], repeat: { count: 3, around: "y" }, spin: { axis: "y", speed: -23 } },
    ],
  },
  // Four bars, each taller than the last.
  bars: {
    label: "performance",
    view: "quarter",
    parts: [
      { box: [0.28, 0.4, 0.4], round: 0.025, at: [-0.57, -0.48, 0] },
      { box: [0.28, 0.78, 0.4], round: 0.025, at: [-0.19, -0.29, 0] },
      { box: [0.28, 1.16, 0.4], round: 0.025, at: [0.19, -0.1, 0] },
      { box: [0.28, 1.54, 0.4], round: 0.025, at: [0.57, 0.09, 0] },
    ],
  },
  // A line chart: four points joined by rods.
  chart: {
    label: "visualizations",
    view: [8, -22],
    parts: [
      { capsule: { from: [-0.62, -0.38, 0], to: [-0.2, 0.06, 0], radius: 0.075 } },
      { capsule: { from: [-0.2, 0.06, 0], to: [0.2, -0.16, 0], radius: 0.075 } },
      { capsule: { from: [0.2, -0.16, 0], to: [0.62, 0.42, 0], radius: 0.075 } },
      { sphere: 0.15, at: [-0.62, -0.38, 0] },
      { sphere: 0.15, at: [-0.2, 0.06, 0] },
      { sphere: 0.15, at: [0.2, -0.16, 0] },
      { sphere: 0.15, at: [0.62, 0.42, 0] },
    ],
  },
} satisfies Record<string, ShapeInput>;

/** Name of a shape in `shapes`, e.g. "stack". */
export type ShapeName = keyof typeof shapes;

/** The names, for validating frontmatter. */
export const shapeNames = Object.keys(shapes) as [ShapeName, ...ShapeName[]];
