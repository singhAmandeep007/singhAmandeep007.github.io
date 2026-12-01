/**
 * Turns shapes (see schema.ts) into what the glyph scene needs: GLSL distance functions,
 * each shape's label and resting view, and the outlines to bake into textures.
 *
 * It runs at build time, in page frontmatter, so no compiler code ships to visitors. The
 * dev-only playground (src/dev/shapes.astro) runs it in the browser for live previews.
 *
 * @example
 *   import { compileScene } from "@/lib/shapes/compile";
 *   const scene = compileScene([{ view: "iso", parts: [{ frame: [0.94, 0.94, 0.94] }] }]);
 *   // <Base scene={scene}> ... </Base>
 */
import { sceneSettings } from "@/data/scene";
import { shapeSchema, SILHOUETTES, VIEWS, type ShapeInput, type ShapePart } from "@/lib/shapes/schema";
import { BOUND, SILHOUETTE_HALF } from "@/scripts/signal-field.shaders";
import type { SilhouetteSource } from "@/scripts/silhouette";

// ---------------------------------------------------------------------------
// Types and limits
// ---------------------------------------------------------------------------

/** One compiled shape: what the runtime needs besides the GLSL. */
export type SceneShape = {
  label: string;
  /** Resting view, in radians. */
  view: [pitch: number, yaw: number];
  /**
   * Height of the shape's lowest point at its resting view; the glass floor sits just under
   * it. Leaves out the parts in `outlines`, and is NO_BASE when there are no others.
   */
  base: number;
  /** Outline parts, whose real size is only known once they are baked in the browser. */
  outlines: OutlineBase[];
};

/**
 * What the runtime needs to find the lowest point of one outline part, given the half
 * width and half height of its ink: `row` maps a point of the part to its height.
 */
export type OutlineBase = {
  layer: number;
  /** Scale from the baked outline to the part, and half the part's depth. */
  scale: number;
  depth: number;
  row: [x: number, y: number, z: number, offset: number];
};

/** `base` of a shape made only of outline parts. */
export const NO_BASE = 99;

/** Everything the runtime needs to draw a list of shapes. Plain JSON, so it can sit in the page. */
export type CompiledScene = {
  /** One distance function per shape plus `shapeSd`, spliced into the shape shader. */
  glsl: string;
  shapes: SceneShape[];
  /** Outlines for svg, logo and text parts; each becomes one layer of a distance texture. */
  silhouettes: SilhouetteSource[];
};

/** Reads an SVG file named in a part ("./icon.svg") and returns its markup. */
export type ReadSvg = (path: string) => string;

/** Most primitives one shape may evaluate, counting repeats. Each one costs frame time. */
export const MAX_PRIMITIVES = 16;

/** Sharper scenes get tighter corners: at full sharpness a part keeps 40% of its `round`. */
const ROUNDING = 1 - 0.6 * Math.min(1, Math.max(0, sceneSettings.sharpness));
const DEFAULT_DEPTH = 0.38;
const DEFAULT_BAR = 0.12;
const DEGREES = Math.PI / 180;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

type Vec3 = readonly [number, number, number];

/** A number as a GLSL float literal. */
const f = (value: number): string => {
  const text = String(Number(value.toFixed(5)));
  return /[.e]/.test(text) ? text : `${text}.0`;
};
/** A number short enough to sit in the page's JSON. */
const tidy = (value: number) => Number(value.toFixed(4));
const vec = (values: readonly number[]) => `vec${values.length}(${values.map(f).join(", ")})`;

/** Row-major rotation: about x, then y, then z (degrees). */
function rotationMatrix([x, y, z]: Vec3): number[][] {
  const [cx, sx, cy, sy, cz, sz] = [x, y, z].flatMap((angle) => [Math.cos(angle * DEGREES), Math.sin(angle * DEGREES)]);
  return [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}

/** The two coordinates a right-handed turn about `axis` mixes, as a GLSL swizzle. */
const PLANE = { x: "yz", y: "zx", z: "xy" } as const;

/** The outline key of a part (svg, logo or text), if it has one. */
const silhouetteOf = (part: ShapePart) => SILHOUETTES.find((key) => part[key] !== undefined);

// ---------------------------------------------------------------------------
// Measuring a shape
// ---------------------------------------------------------------------------

/** A part reduced to points on its surface, each padded by `radius`. */
type Extent = { points: Vec3[]; radius: number };

const RIM = 16;
/** Points around a circle of the given radius at height y, in the xz plane. */
const rim = (radius: number, y: number): Vec3[] =>
  Array.from({ length: RIM }, (_, i) => {
    const angle = (i / RIM) * 2 * Math.PI;
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius] as const;
  });
const corners = ([x, y, z]: Vec3): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z] as const);

/** The primitive on its own, before scale, rotation and position. */
function primitiveExtent(part: ShapePart): Extent {
  if (part.box) return { points: corners([part.box[0] / 2, part.box[1] / 2, part.box[2] / 2]), radius: 0 };
  if (part.frame) return { points: corners([part.frame[0] / 2, part.frame[1] / 2, part.frame[2] / 2]), radius: 0 };
  if (part.sphere) return { points: [[0, 0, 0]], radius: part.sphere };
  if (part.cylinder || part.cone) {
    const [radius, height] = (part.cylinder ?? part.cone)!;
    const top = part.cylinder ? radius : (part.top ?? 0);
    return { points: [...rim(radius, -height / 2), ...rim(top, height / 2)], radius: 0 };
  }
  if (part.torus) return { points: rim(part.torus[0], 0), radius: part.torus[1] };
  if (part.capsule) return { points: [part.capsule.from, part.capsule.to], radius: part.capsule.radius };
  if (silhouetteOf(part)) {
    const half = (part.size ?? SILHOUETTE_HALF * 2) / 2;
    return { points: corners([half, half, (part.depth ?? DEFAULT_DEPTH) / 2]), radius: 0 };
  }
  return { points: [[0, 0, 0]], radius: 0.8 }; // raw GLSL: its size is unknown, so assume a typical one
}

const turned = (matrix: number[][], [x, y, z]: Vec3): Vec3 =>
  matrix.map((row) => row[0] * x + row[1] * y + row[2] * z) as unknown as Vec3;
const aboutAxis = (axis: "x" | "y" | "z", degrees: number) =>
  rotationMatrix([axis === "x" ? degrees : 0, axis === "y" ? degrees : 0, axis === "z" ? degrees : 0]);

/** Where a part's surface can be, in the shape's own space, over all its copies and its spin. */
function extent(part: ShapePart): Extent {
  const { points, radius } = primitiveExtent(part);
  const scale = part.scale ?? 1;
  const turn = rotationMatrix(part.rotate ?? [0, 0, 0]);
  const at = part.at ?? [0, 0, 0];
  let placed = points.map((point) => {
    const [x, y, z] = turned(turn, [point[0] * scale, point[1] * scale, point[2] * scale]);
    return [x + at[0], y + at[1], z + at[2]] as Vec3;
  });
  const repeat = part.repeat;
  if (repeat && "step" in repeat)
    placed = Array.from({ length: repeat.count }, (_, i) =>
      placed.map(([x, y, z]) => [x + repeat.step[0] * i, y + repeat.step[1] * i, z + repeat.step[2] * i] as Vec3)
    ).flat();
  if (repeat && "around" in repeat)
    placed = Array.from({ length: repeat.count }, (_, i) => {
      const ring = aboutAxis(repeat.around, (360 / repeat.count) * i);
      return placed.map((point) => turned(ring, point));
    }).flat();
  // A spinning part passes through every angle; a handful of them is close enough.
  const spin = part.spin;
  if (spin)
    placed = Array.from({ length: 12 }, (_, i) => {
      const orbit = aboutAxis(spin.axis, 30 * i);
      return placed.map((point) => turned(orbit, point));
    }).flat();
  return { points: placed, radius: radius * scale };
}

// ---------------------------------------------------------------------------
// GLSL for one part
// ---------------------------------------------------------------------------

type Context = {
  /** Name prefix for this part's helper functions, e.g. "s2p0". */
  name: string;
  /** Returns the texture layer for an outline, adding it when new. */
  layer: (source: SilhouetteSource) => number;
  readSvg?: ReadSvg;
  /** Extra functions (raw GLSL parts) to emit before the shape function. */
  functions: string[];
};

/** The distance from local point `r` to the part's primitive, as a GLSL expression. */
function primitive(part: ShapePart, context: Context): string {
  const round = (part.round ?? 0) * ROUNDING;
  if (part.box) return `sdRoundBox(r, ${vec(part.box.map((side) => side / 2))}, ${f(round)})`;
  if (part.sphere) return `length(r) - ${f(part.sphere)}`;
  if (part.cylinder || part.cone) {
    const [radius, height] = (part.cylinder ?? part.cone)!;
    const top = part.cylinder ? radius : (part.top ?? 0);
    const body = `sdCappedCone(r, ${f(height / 2 - round)}, ${f(Math.max(radius - round, 0))}, ${f(Math.max(top - round, 0))})`;
    return round ? `${body} - ${f(round)}` : body;
  }
  if (part.torus) return `length(vec2(length(r.xz) - ${f(part.torus[0])}, r.y)) - ${f(part.torus[1])}`;
  if (part.capsule)
    return `sdCapsule(r, ${vec(part.capsule.from)}, ${vec(part.capsule.to)}, ${f(part.capsule.radius)})`;
  if (part.frame) {
    const bar = Math.max((part.bar ?? DEFAULT_BAR) / 2 - round, 0.004);
    return `sdBoxFrame(r, ${vec(part.frame.map((side) => side / 2 - round))}, ${f(bar)}) - ${f(round)}`;
  }
  if (part.glsl) {
    const body = /\breturn\b/.test(part.glsl) ? part.glsl : `return ${part.glsl.replace(/;\s*$/, "")};`;
    context.functions.push(`float ${context.name}(vec3 p, float t) {\n  ${body}\n}`);
    return `${context.name}(r, uTime)`;
  }
  // An outline pushed into depth. The texture holds it at full size; `size` scales it.
  const key = silhouetteOf(part)!;
  const value = part[key]!;
  const source: SilhouetteSource =
    key === "text"
      ? { text: value }
      : key === "logo"
        ? { url: `/logos/${value}.svg` }
        : { svg: value.trimStart().startsWith("<") ? value : readLocalSvg(value, context) };
  const scale = (part.size ?? SILHOUETTE_HALF * 2) / (SILHOUETTE_HALF * 2);
  const depth = (part.depth ?? DEFAULT_DEPTH) / 2;
  return `extrude(sd2d(r.xy / ${f(scale)}, ${f(context.layer(source))}) * ${f(scale)} + ${f(round)}, r.z, ${f(depth - round)}) - ${f(round)}`;
}

function readLocalSvg(path: string, context: Context): string {
  if (!context.readSvg) throw new Error(`"svg: ${path}" names a file, which only works in a project's frontmatter.`);
  return context.readSvg(path);
}

/** One block of the shape function: move `p` into the part's space, measure, and combine into `d`. */
function partBlock(part: ShapePart, context: Context): string {
  const lines = ["    vec3 r = q;"];
  if (part.repeat && "around" in part.repeat) {
    const plane = PLANE[part.repeat.around];
    lines.push(`    r.${plane} = rot2(r.${plane}, -float(i) * ${f((2 * Math.PI) / part.repeat.count)});`);
  }
  if (part.repeat && "step" in part.repeat) lines.push(`    r -= ${vec(part.repeat.step)} * float(i);`);
  if (part.at) lines.push(`    r -= ${vec(part.at)};`);
  if (part.rotate) {
    // The inverse of a rotation is its transpose; GLSL matrices are listed by column.
    const turn = rotationMatrix(part.rotate);
    lines.push(`    r = mat3(${turn.flat().map(f).join(", ")}) * r;`);
  }
  const scale = part.scale ?? 1;
  if (scale !== 1) lines.push(`    r /= ${f(scale)};`);
  const distance = scale !== 1 ? `(${primitive(part, context)}) * ${f(scale)}` : primitive(part, context);

  const measure = part.repeat
    ? [
        "    float e = 1e3;",
        `    for (int i = 0; i < ${part.repeat.count}; i++) {`,
        ...lines.map((line) => `  ${line}`),
        `      e = min(e, ${distance});`,
        "    }",
      ]
    : [...lines, `    float e = ${distance};`];

  const blend = part.blend ? f(part.blend) : null;
  const combine =
    part.op === "cut"
      ? blend
        ? `d = -smin(-d, e, ${blend});`
        : "d = max(d, -e);"
      : part.op === "intersect"
        ? blend
          ? `d = -smin(-d, -e, ${blend});`
          : "d = max(d, e);"
        : blend
          ? `d = smin(d, e, ${blend});`
          : "d = min(d, e);";

  const spin = part.spin
    ? [`    q.${PLANE[part.spin.axis]} = rot2(q.${PLANE[part.spin.axis]}, ${f(-part.spin.speed * DEGREES)} * uTime);`]
    : [];
  return ["  {", "    vec3 q = p;", ...spin, ...measure, `    ${combine}`, "  }"].join("\n");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Compiles shapes into a scene. Throws with a readable message when a shape is invalid,
 * too large for the scene, or too costly to draw.
 *
 * @example
 *   const scene = compileScene([{ parts: [{ text: "MCP", size: 1.4 }] }]);
 *   scene.shapes[0].view; // [pitch, yaw] in radians
 */
export function compileScene(inputs: ShapeInput[], readSvg?: ReadSvg): CompiledScene {
  if (inputs.length === 0) throw new Error("A scene needs at least one shape.");
  const silhouettes: SilhouetteSource[] = [];
  const keys: string[] = [];
  const layer = (source: SilhouetteSource) => {
    const key = JSON.stringify(source);
    if (!keys.includes(key)) {
      keys.push(key);
      silhouettes.push(source);
    }
    return keys.indexOf(key);
  };

  const functions: string[] = [];
  const shapes = inputs.map((input, index): SceneShape => {
    const shape = shapeSchema.parse(input);
    const name = shape.label ? `"${shape.label}"` : `shape ${index + 1}`;

    const primitives = shape.parts.reduce((total, part) => total + (part.repeat?.count ?? 1), 0);
    if (primitives > MAX_PRIMITIVES)
      throw new Error(`${name} draws ${primitives} primitives counting repeats; the limit is ${MAX_PRIMITIVES}.`);
    const [pitch, yaw] = (typeof shape.view === "string" ? VIEWS[shape.view] : (shape.view ?? VIEWS.front)).map(
      (angle) => angle * DEGREES
    );
    // Height of a point once the shape is turned to its resting view (pitch about x, yaw about y).
    const height = ([x, y, z]: Vec3) =>
      Math.sin(pitch) * Math.sin(yaw) * x + Math.cos(pitch) * y - Math.sin(pitch) * Math.cos(yaw) * z;
    let base = NO_BASE;
    const outlines: OutlineBase[] = [];
    const blocks: string[] = [];
    shape.parts.forEach((part, i) => {
      const { points, radius } = extent(part);
      const far = Math.max(...points.map((point) => Math.hypot(...point))) + radius;
      if (far > BOUND)
        throw new Error(
          `${name}, part ${i + 1} reaches ${far.toFixed(2)} from the centre; the scene ends at ${BOUND}. Make it smaller or move it in.`
        );
      let outlineLayer = -1;
      const useLayer = (source: SilhouetteSource) => (outlineLayer = layer(source));
      blocks.push(partBlock(part, { name: `s${index}p${i}`, layer: useLayer, readSvg, functions }));
      // Parts that cut material away do not add to the shape, so they cannot be its lowest point.
      if (part.op === "cut") return;
      if (silhouetteOf(part) && !part.repeat && !part.spin) {
        // The outline's ink rarely fills its square, so the runtime measures it (see OutlineBase).
        const turn = rotationMatrix(part.rotate ?? [0, 0, 0]);
        const scale = part.scale ?? 1;
        // Height gained per unit along each of the part's own axes.
        const row = [0, 1, 2].map((axis) => height([turn[0][axis], turn[1][axis], turn[2][axis]]));
        outlines.push({
          layer: outlineLayer,
          scale: tidy((scale * (part.size ?? SILHOUETTE_HALF * 2)) / (SILHOUETTE_HALF * 2)),
          depth: tidy((scale * (part.depth ?? DEFAULT_DEPTH)) / 2),
          row: [tidy(row[0]), tidy(row[1]), tidy(row[2]), tidy(height(part.at ?? [0, 0, 0]))],
        });
      } else base = Math.min(base, ...points.map((point) => height(point) - radius));
    });

    functions.push(`float shape${index}(vec3 p) {\n  float d = 1e3;\n${blocks.join("\n")}\n  return d;\n}`);

    return { label: shape.label ?? "", view: [tidy(pitch), tidy(yaw)], base: tidy(base), outlines };
  });

  const cases = shapes.slice(1).map((_, i) => `  if (id == ${i + 1}) return shape${i + 1}(p);`);
  functions.push(
    `float shapeSd(int id, vec3 p) {\n${cases.join("\n")}${cases.length ? "\n" : ""}  return shape0(p);\n}`
  );
  return { glsl: functions.join("\n\n"), shapes, silhouettes };
}
