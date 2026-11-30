/**
 * Bakes flat outlines (an SVG, a tech logo, a few characters) into distance textures, so the
 * shape shader can extrude them into 3D. Runs in the browser, once per scene.
 *
 * Each outline is drawn to a canvas, scaled so its ink fills the same square, and turned
 * into a signed distance field: every texel holds how far it is from the edge.
 *
 * @example
 *   const layers = await bakeSilhouettes([{ text: "MCP" }, { url: "/logos/react.svg" }]);
 *   // layers.length === 2 * SILHOUETTE_SIZE * SILHOUETTE_SIZE
 */
import { SDF_RANGE, SILHOUETTE_HALF } from "@/scripts/signal-field.shaders";

// ---------------------------------------------------------------------------
// Types and sizes
// ---------------------------------------------------------------------------

/** Where an outline comes from: SVG markup, the URL of an SVG file, or text. */
export type SilhouetteSource = { svg: string } | { url: string } | { text: string };

/** The baked layers, and each outline's half width and half height in scene units. */
export type BakedSilhouettes = { layers: Uint8Array; extents: [halfWidth: number, halfHeight: number][] };

/** Width and height of one baked layer, in texels. */
export const SILHOUETTE_SIZE = 256;

/** World units covered by a layer: the outline's square plus the encoded distance on each side. */
const WORLD = (SILHOUETTE_HALF + SDF_RANGE) * 2;
/** Texels the outline's longer side fills. */
const INK = (SILHOUETTE_SIZE * SILHOUETTE_HALF * 2) / WORLD;
const INFINITY = 1e20;
const TEXT_FONT = '800 160px "Archivo Variable", "Archivo", system-ui, sans-serif';

// ---------------------------------------------------------------------------
// Drawing an outline
// ---------------------------------------------------------------------------

/** Draws the outline somewhere inside the square canvas; the caller finds and refits its ink. */
type Painter = (context: CanvasRenderingContext2D) => void;

/**
 * Makes an SVG safe to draw on a canvas in every browser: Firefox needs a width and height
 * on the root element, which icon files often leave out.
 */
function withSize(markup: string): string {
  const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
  if (svg.nodeName !== "svg") throw new Error("That is not SVG markup: it has no <svg> root element.");
  const box = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const width = box?.[2] || parseFloat(svg.getAttribute("width") ?? "") || SILHOUETTE_SIZE;
  const height = box?.[3] || parseFloat(svg.getAttribute("height") ?? "") || SILHOUETTE_SIZE;
  const fit = 1024 / Math.max(width, height);
  svg.setAttribute("width", String(width * fit));
  svg.setAttribute("height", String(height * fit));
  return new XMLSerializer().serializeToString(svg);
}

async function painterFor(source: SilhouetteSource): Promise<Painter> {
  if ("text" in source) {
    try {
      await document.fonts.load(TEXT_FONT, source.text);
    } catch {}
    return (context) => {
      context.font = TEXT_FONT;
      context.textAlign = "center";
      context.textBaseline = "middle";
      // Small enough that a few characters fit; the ink is refitted to the square afterwards.
      const fit = Math.min(1, (SILHOUETTE_SIZE * 0.9) / context.measureText(source.text).width);
      context.translate(SILHOUETTE_SIZE / 2, SILHOUETTE_SIZE / 2);
      context.scale(fit, fit);
      context.fillText(source.text, 0, 0);
    };
  }
  let markup: string;
  if ("url" in source) {
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`Could not load ${source.url} (${response.status}).`);
    markup = await response.text();
  } else {
    markup = source.svg;
  }
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withSize(markup))}`;
  await image.decode();
  return (context) => {
    const fit = (SILHOUETTE_SIZE * 0.9) / Math.max(image.width, image.height);
    const [width, height] = [image.width * fit, image.height * fit];
    context.drawImage(image, (SILHOUETTE_SIZE - width) / 2, (SILHOUETTE_SIZE - height) / 2, width, height);
  };
}

// ---------------------------------------------------------------------------
// Distance transform
// ---------------------------------------------------------------------------

/**
 * Squared distance transform of one row or column, after Felzenszwalb and Huttenlocher.
 * `grid` holds 0 on the outline and a huge value elsewhere, and is overwritten in place.
 */
function transformLine(
  grid: Float64Array,
  offset: number,
  stride: number,
  length: number,
  f: Float64Array,
  v: Uint16Array,
  z: Float64Array
) {
  v[0] = 0;
  z[0] = -INFINITY;
  z[1] = INFINITY;
  f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q += 1) {
    f[q] = grid[offset + q * stride];
    const q2 = q * q;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INFINITY;
  }
  for (let q = 0, k = 0; q < length; q += 1) {
    while (z[k + 1] < q) k += 1;
    const r = v[k];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

function transform(grid: Float64Array, size: number) {
  const f = new Float64Array(size);
  const v = new Uint16Array(size);
  const z = new Float64Array(size + 1);
  for (let x = 0; x < size; x += 1) transformLine(grid, x, size, size, f, v, z);
  for (let y = 0; y < size; y += 1) transformLine(grid, y * size, 1, size, f, v, z);
}

/**
 * Signed distance from coverage (0..1 per texel), as 8-bit values with 0.5 on the edge.
 * Half-covered texels sit a fraction of a texel from the edge, which keeps curves smooth.
 */
function distanceField(coverage: Float32Array, out: Uint8Array) {
  const size = SILHOUETTE_SIZE;
  const outside = new Float64Array(size * size);
  const inside = new Float64Array(size * size);
  for (let i = 0; i < coverage.length; i += 1) {
    const a = coverage[i];
    const edge = 0.5 - a;
    outside[i] = a >= 1 ? 0 : a <= 0 ? INFINITY : Math.max(0, edge) ** 2;
    inside[i] = a >= 1 ? INFINITY : a <= 0 ? 0 : Math.max(0, -edge) ** 2;
  }
  transform(outside, size);
  transform(inside, size);
  const texel = WORLD / size;
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const distance = (Math.sqrt(outside[i]) - Math.sqrt(inside[i])) * texel;
      // The canvas has y down; the texture has y up.
      out[(size - 1 - y) * size + x] = Math.round(Math.min(1, Math.max(0, (distance / SDF_RANGE) * 0.5 + 0.5)) * 255);
    }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Bakes each outline into one layer of SILHOUETTE_SIZE x SILHOUETTE_SIZE bytes, back to back.
 * With no sources it returns one empty layer, so the texture always exists. `extents` holds
 * each outline's half width and half height in scene units, at full size.
 *
 * @example
 *   const { layers, extents } = await bakeSilhouettes(scene.silhouettes);
 *   gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, SILHOUETTE_SIZE, SILHOUETTE_SIZE, count, 0, gl.RED, gl.UNSIGNED_BYTE, layers);
 */
export async function bakeSilhouettes(sources: SilhouetteSource[]): Promise<BakedSilhouettes> {
  const size = SILHOUETTE_SIZE;
  const area = size * size;
  const layers = new Uint8Array(area * Math.max(1, sources.length)).fill(255);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const alpha = () => context.getImageData(0, 0, size, size).data;
  const extents: BakedSilhouettes["extents"] = [];

  for (const [index, source] of sources.entries()) {
    const paint = await painterFor(source);
    const draw = (matrix?: [number, number, number, number, number, number]) => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, size, size);
      if (matrix) context.setTransform(...matrix);
      context.fillStyle = "#000";
      context.save();
      paint(context);
      context.restore();
    };

    // First pass: find where the ink is.
    draw();
    const pixels = alpha();
    let [left, top, right, bottom] = [size, size, -1, -1];
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1)
        if (pixels[(y * size + x) * 4 + 3] > 24) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
    if (right < 0) throw new Error("An outline came out empty: nothing in it is visible.");

    // Second pass: redraw so the ink is centred and its longer side fills the square.
    const [inkWidth, inkHeight] = [right - left + 1, bottom - top + 1];
    const scale = INK / Math.max(inkWidth, inkHeight);
    const toWorld = (scale * WORLD) / size / 2;
    extents.push([inkWidth * toWorld, inkHeight * toWorld]);
    const [centerX, centerY] = [(left + right + 1) / 2, (top + bottom + 1) / 2];
    draw([scale, 0, 0, scale, size / 2 - centerX * scale, size / 2 - centerY * scale]);
    const refit = alpha();
    const coverage = new Float32Array(area);
    for (let i = 0; i < area; i += 1) coverage[i] = refit[i * 4 + 3] / 255;
    distanceField(coverage, layers.subarray(index * area, (index + 1) * area));
    // Let the browser handle input and paint before the next outline.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { layers, extents };
}
