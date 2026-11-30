/**
 * The shape format: how a 3D shape for the glyph scene is written down.
 *
 * A shape is a list of parts. Each part is one primitive (a box, a sphere, an extruded SVG
 * and so on) with an optional position, rotation, repeat and spin. Parts are combined in
 * order: added, cut away, or intersected. `compileScene` (compile.ts) turns shapes into GLSL.
 *
 * Units: x is right, y is up, z points at the viewer. Keep everything within about 0.8 of
 * the centre; the "A" mark is 1.6 tall. Angles are in degrees.
 *
 * @example
 *   // Three slabs, one above the other, seen from a corner.
 *   const stack: ShapeInput = {
 *     label: "full stack",
 *     view: "iso",
 *     parts: [{ box: [0.84, 0.16, 0.84], round: 0.03, at: [0, -0.4, 0], repeat: { count: 3, step: [0, 0.4, 0] } }],
 *   };
 *   shapeSchema.parse(stack);
 */
import { z } from "astro/zod";

import { techLogoFiles } from "@/data/techLogos";

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** A length in scene units. */
const size = z.number().positive().max(2.4);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const axis = z.enum(["x", "y", "z"]);

/** Names of the resting views. */
export const VIEW_NAMES = ["front", "iso", "above", "quarter"] as const;

/** The resting views, as [pitch, yaw] in degrees. */
export const VIEWS: Record<(typeof VIEW_NAMES)[number], readonly [number, number]> = {
  /** Facing the camera, turned a little. Best for flat, extruded shapes. */
  front: [3.5, -14],
  /** A corner towards the camera, seen from above. Best for boxy shapes. */
  iso: [35.26, 45],
  /** Straight on, from above. Best for stacks and rings. */
  above: [31.5, 0],
  /** Turned to the side and seen a little from above. */
  quarter: [20.6, -28.6],
};

/** The key that says which primitive a part is. Every part has exactly one. */
export const PRIMITIVES = [
  "box",
  "sphere",
  "cylinder",
  "cone",
  "torus",
  "capsule",
  "frame",
  "svg",
  "logo",
  "text",
  "glsl",
] as const;

/** Primitives that are a flat outline pushed into depth. */
export const SILHOUETTES = ["svg", "logo", "text"] as const;

// ---------------------------------------------------------------------------
// Part
// ---------------------------------------------------------------------------

const part = z
  .strictObject({
    // ---- primitives: exactly one per part ----
    /** Box: [width, height, depth]. */
    box: z.tuple([size, size, size]).optional(),
    /** Sphere: its radius. */
    sphere: size.optional(),
    /** Upright cylinder: [radius, height]. */
    cylinder: z.tuple([size, size]).optional(),
    /** Upright cone: [base radius, height]. `top` gives it a flat top of that radius. */
    cone: z.tuple([size, size]).optional(),
    /** Ring lying flat: [ring radius, tube radius]. */
    torus: z.tuple([size, size]).optional(),
    /** A rod with round ends between two points. */
    capsule: z.strictObject({ from: vec3, to: vec3, radius: size }).optional(),
    /** The twelve edges of a box: [width, height, depth]. `bar` is the edge thickness. */
    frame: z.tuple([size, size, size]).optional(),
    /** Extruded SVG: a file next to index.md ("./icon.svg") or inline markup ("<svg ...>"). */
    svg: z.string().min(1).optional(),
    /** Extruded tech logo: a file name from public/logos, e.g. "react". */
    logo: z.enum(techLogoFiles).optional(),
    /** Extruded text: a few characters, e.g. "MCP". */
    text: z.string().min(1).max(8).optional(),
    /** Raw GLSL: the body of `float f(vec3 p, float t)`, returning a distance. */
    glsl: z.string().min(1).optional(),

    // ---- options for one primitive ----
    /** Cone only: radius of the flat top (default 0, a point). */
    top: z.number().min(0).max(1.2).optional(),
    /** Frame only: thickness of the edges (default 0.12). */
    bar: size.optional(),
    /** svg, logo and text only: the longer side of the outline (default 1.6). */
    size: size.optional(),
    /** svg, logo and text only: how thick the extrusion is (default 0.38). */
    depth: size.optional(),

    // ---- options for every primitive ----
    /** Where the part's centre sits (default the origin). */
    at: vec3.optional(),
    /** Turn about x, then y, then z, in degrees. */
    rotate: vec3.optional(),
    /** Uniform scale. */
    scale: z.number().positive().max(4).optional(),
    /** Rounds the edges by this radius; the part keeps its size. */
    round: z.number().min(0).max(0.3).optional(),
    /** Copies: `step` places them in a row, `around` in a ring about an axis through the origin. */
    repeat: z
      .union([
        z.strictObject({ count: z.int().min(2).max(12), step: vec3 }),
        z.strictObject({ count: z.int().min(2).max(12), around: axis }),
      ])
      .optional(),
    /** Keeps the part circling an axis through the origin, in degrees per second. */
    spin: z.strictObject({ axis, speed: z.number().min(-360).max(360) }).optional(),
    /** How the part joins the parts before it (default "add"). */
    op: z.enum(["add", "cut", "intersect"]).optional(),
    /** Softens the join with the parts before it, by this radius. */
    blend: z.number().min(0).max(0.5).optional(),
  })
  .superRefine((value, context) => {
    const given = PRIMITIVES.filter((key) => value[key] !== undefined);
    if (given.length !== 1) {
      context.addIssue({
        code: "custom",
        message: given.length
          ? `A part is one primitive, but this one has ${given.join(" and ")}. Split it into separate parts.`
          : `A part needs one primitive: ${PRIMITIVES.join(", ")}.`,
      });
      return;
    }
    const only = (key: "top" | "bar" | "size" | "depth", owners: readonly string[]) => {
      if (value[key] !== undefined && !owners.includes(given[0]))
        context.addIssue({ code: "custom", path: [key], message: `"${key}" only applies to ${owners.join(", ")}.` });
    };
    only("top", ["cone"]);
    only("bar", ["frame"]);
    only("size", SILHOUETTES);
    only("depth", SILHOUETTES);
  });

// ---------------------------------------------------------------------------
// Shape
// ---------------------------------------------------------------------------

/**
 * One shape.
 *
 * @example shapeSchema.parse({ view: "iso", parts: [{ frame: [0.94, 0.94, 0.94] }] });
 */
export const shapeSchema = z.strictObject({
  /** Short name shown under the home page scene, e.g. "full stack". */
  label: z.string().max(24).optional(),
  /** Resting view: a name from VIEWS, or [pitch, yaw] in degrees (default "front"). */
  view: z.union([z.enum(VIEW_NAMES), z.tuple([z.number(), z.number()])]).optional(),
  parts: z.array(part).min(1).max(12),
});

/** A shape as written by hand, in frontmatter or in src/data/shapes.ts. */
export type ShapeInput = z.input<typeof shapeSchema>;
/** One part of a shape. */
export type ShapePart = ShapeInput["parts"][number];
