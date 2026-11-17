/**
 * Hero scene: a lit 3D object drawn through a hex grid of glyphs, in three tones (shade,
 * mid, highlight). A click, or a pause of a few seconds, morphs it into the next shape:
 * the mark, code brackets, a stack, a data store, a scaffold, agents and rising bars.
 *
 * How it draws, every frame:
 *   1. Shape pass: raymarch the current shape (blended with the next one while morphing) and
 *      two lagging ghost copies into a small offscreen buffer, lit by a key light that
 *      follows the cursor, a fill light, shadows and a sweeping shimmer.
 *   2. Halo pass: a soft bloom from the bright parts on dark themes, a soft shadow on light ones.
 *   3. Glyph pass: each grid cell reads the buffer and takes the colour and glyph of its
 *      tone. Cells twinkle, sparkle along the cursor's recent path, scramble during a morph
 *      and fall away like rain on scroll. Below the shape its reflection lies on a glass floor.
 *
 * Four looks share this pipeline (see STYLES): shine, matte, depth and flat.
 *
 * With animations off it renders one still frame of the mark and hides once the hero scrolls
 * away. Once the hero is out of view the render loop stops until it comes back.
 *
 * @example
 *   const { mountSignalField } = await import("@/scripts/signal-field");
 *   const field = await mountSignalField(canvas, { motion: true, style: "shine" });
 *   field?.next();
 *   field?.setStyle("depth");
 */
import type { HeroStyleId } from "@/lib/heroStyle";
import {
  CAMERA,
  FOCAL,
  FULLSCREEN_VERTEX,
  GLYPH_FRAGMENT,
  GLYPHS,
  HAZE_FRAGMENT,
  SDF_RANGE,
  SHAPE_FRAGMENT,
  SHAPES,
  TRAIL_POINTS,
  TRAIL_SECONDS,
  type Shape,
} from "@/scripts/signal-field.shaders";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** How long a morph takes, and how long a shape rests before the next one starts on its own. */
const MORPH_MS = 900;
const AUTO_MS = 9000;

/** Brightness below which a cell is shade, and above which it is highlight. */
const TONE_SPLIT = [0.5, 0.86];

/**
 * The four looks. Light strengths feed the shape shader; the rest switch features.
 *
 *   key, fill, rim, specular, ambient: strength of each light term
 *   shadow: how strongly the shape shadows itself (0 = not at all)
 *   shimmer: the band of light that sweeps across (0 = off)
 *   flat: 1 replaces lighting with one even tone and a bright outline
 *   rest: where the key light sits when the cursor is at the centre
 *   follow: how far the key light moves with the cursor
 */
const STYLES: Record<HeroStyleId, Look> = {
  shine: {
    lights: [0.55, 0.2, 0.16, 0.5, 0.2],
    shadow: 0.55,
    shimmer: 1,
    flat: 0,
    rest: [-0.5, 0.65, 0.7],
    follow: 1,
    ghosts: true,
    reflect: 0.6,
    glow: 0.26,
  },
  matte: {
    lights: [0.6, 0.22, 0.12, 0.1, 0.22],
    shadow: 0.55,
    shimmer: 0,
    flat: 0,
    rest: [-0.5, 0.65, 0.7],
    follow: 1,
    ghosts: true,
    reflect: 0.5,
    glow: 0.16,
  },
  depth: {
    lights: [0.95, 0.1, 0.05, 0.3, 0.16],
    shadow: 1,
    shimmer: 0,
    flat: 0,
    rest: [-0.85, 0.55, 0.4],
    follow: 2.2,
    ghosts: false,
    reflect: 0.9,
    glow: 0.2,
  },
  flat: {
    lights: [0, 0, 0, 0, 0.5],
    shadow: 0,
    shimmer: 0,
    flat: 1,
    rest: [0, 0, 1],
    follow: 0,
    ghosts: false,
    reflect: 0,
    glow: 0.1,
  },
};

type Look = {
  lights: [key: number, fill: number, rim: number, specular: number, ambient: number];
  shadow: number;
  shimmer: number;
  flat: number;
  rest: [number, number, number];
  follow: number;
  ghosts: boolean;
  reflect: number;
  glow: number;
};

// ---------------------------------------------------------------------------
// Shape data
// ---------------------------------------------------------------------------

/** Outline and counter of the "A" mark, in the brand logo's 71 x 75 coordinate box. */
const MARK_OUTER: [number, number][] = [
  [6.4, 69.8],
  [31.2, 0],
  [39.4, 0],
  [64.5, 69.8],
  [71, 70.7],
  [71, 75],
  [46.6, 75],
  [46.6, 70.7],
  [55.4, 69.8],
  [50.1, 53.9],
  [18.9, 53.9],
  [13.6, 69.7],
  [22.5, 70.7],
  [22.5, 75],
  [0, 75],
  [0, 70.7],
];
const MARK_HOLE: [number, number][] = [
  [48.3, 48.7],
  [37, 15.4],
  [34.2, 5.9],
  [31.5, 15.7],
  [20.6, 48.7],
];

/** Mark height in world units; the camera and the other shapes are sized around it. */
const UNIT = 1.6 / 75;
const toWorld = ([x, y]: [number, number]): [number, number] => [(x - 35.5) * UNIT, -(y - 37.5) * UNIT];

/** Distance-field texture: resolution and the world-space box it covers. */
const SDF_SIZE = 192;
const SDF_BOX = [-0.76 - SDF_RANGE, -0.8 - SDF_RANGE, 0.76 + SDF_RANGE, 0.8 + SDF_RANGE];

// ---------------------------------------------------------------------------
// CPU-side builders
// ---------------------------------------------------------------------------

/** Signed distance from a point to a polygon (negative inside), after Inigo Quilez. */
function sdPolygon(px: number, py: number, v: [number, number][]): number {
  let d = (px - v[0][0]) ** 2 + (py - v[0][1]) ** 2;
  let sign = 1;
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i += 1) {
    const ex = v[j][0] - v[i][0];
    const ey = v[j][1] - v[i][1];
    const wx = px - v[i][0];
    const wy = py - v[i][1];
    const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    const bx = wx - ex * t;
    const by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= v[i][1];
    const c2 = py < v[j][1];
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign;
  }
  return sign * Math.sqrt(d);
}

/** Bakes the mark's 2D signed distance into an 8-bit texture (0.5 = on the edge). */
function buildDistanceField(): Uint8Array {
  const outer = MARK_OUTER.map(toWorld);
  const hole = MARK_HOLE.map(toWorld);
  const [minX, minY, maxX, maxY] = SDF_BOX;
  const data = new Uint8Array(SDF_SIZE * SDF_SIZE);
  for (let j = 0; j < SDF_SIZE; j += 1) {
    const y = minY + ((j + 0.5) / SDF_SIZE) * (maxY - minY);
    for (let i = 0; i < SDF_SIZE; i += 1) {
      const x = minX + ((i + 0.5) / SDF_SIZE) * (maxX - minX);
      const d = Math.max(sdPolygon(x, y, outer), -sdPolygon(x, y, hole));
      data[j * SDF_SIZE + i] = Math.round(Math.min(1, Math.max(0, (d / SDF_RANGE) * 0.5 + 0.5)) * 255);
    }
  }
  return data;
}

/**
 * Renders the glyph set into one row of white shapes on transparent cells. Characters get a
 * stroke on top of the fill, so they stay bold at 12px; "hex" and "ring" are drawn.
 */
async function buildGlyphAtlas(): Promise<HTMLCanvasElement> {
  const cell = 96;
  const canvas = document.createElement("canvas");
  canvas.width = cell * GLYPHS.length;
  canvas.height = cell;
  const font = '800 78px "JetBrains Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';
  try {
    await document.fonts.load(font);
  } catch {}
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const hexagon = (x: number, y: number, radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 3) * i + Math.PI / 6;
      ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.closePath();
  };

  GLYPHS.forEach((glyph, index) => {
    const x = index * cell + cell / 2;
    const y = cell / 2;
    if (glyph === "hex") {
      hexagon(x, y, 40);
      ctx.fill();
    } else if (glyph === "ring") {
      ctx.lineWidth = 13;
      hexagon(x, y, 32);
      ctx.stroke();
    } else {
      ctx.lineWidth = 9;
      // "*" sits high in the font; nudge it to the middle of its cell.
      const dy = glyph === "*" ? 16 : 4;
      ctx.fillText(glyph, x, y + dy);
      ctx.strokeText(glyph, x, y + dy);
    }
  });
  return canvas;
}

// ---------------------------------------------------------------------------
// WebGL plumbing
// ---------------------------------------------------------------------------

type Program = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
  return shader;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string, names: string[]): Program {
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
  return { program, u: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
}

function texture(gl: WebGL2RenderingContext, filter: number) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** Column-major 3x3 rotation: pitch about X, then yaw about Y. */
function rotation(pitch: number, yaw: number): number[] {
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // Rx * Ry, matching GLSL mat3 column order.
  return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
}

type Rgb = [number, number, number];

function hexToRgb(value: string): Rgb {
  const hex = value.trim().replace("#", "");
  const n = parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Linear blend of two colours: 0 gives `a`, 1 gives `b`. */
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as Rgb;

/** Rotates a colour's hue by `degrees`, keeping its saturation and lightness. */
function shiftHue([r, g, b]: Rgb, degrees: number): Rgb {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [r, g, b];
  const s = d / (1 - Math.abs(2 * l - 1));
  const base = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const h = (((base * 60 + degrees) % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r1 + m, g1 + m, b1 + m];
}

/** Lets the browser handle input and paint between setup steps, so no single task is long. */
const yieldToMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Handle returned by `mountSignalField`. */
export type SignalField = {
  /** False on software renderers, where the scene only ever shows a still frame. */
  animates: boolean;
  /** Turns animation on or off (off shows a still frame of the mark). */
  setMotion: (on: boolean) => void;
  /** Switches the look: "shine", "matte", "depth" or "flat". */
  setStyle: (style: HeroStyleId) => void;
  /** Morphs to the next shape. Does nothing while animations are off. */
  next: () => void;
  destroy: () => void;
};

/** Options for `mountSignalField`. */
export type SignalFieldOptions = {
  motion: boolean;
  style: HeroStyleId;
  /** Called with the shape a morph is heading to, and once at start with the first one. */
  onShape?: (shape: Shape) => void;
};

/**
 * Starts the scene on `canvas`. Returns null when WebGL2 is unavailable, so the caller
 * keeps its static fallback.
 *
 * @example
 *   const field = await mountSignalField(canvas, { motion: isMotionOn(), style: getHeroStyle() });
 */
export async function mountSignalField(
  canvas: HTMLCanvasElement,
  options: SignalFieldOptions
): Promise<SignalField | null> {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;

  const isSmall = window.matchMedia("(max-width: 720px)").matches;
  const narrow = window.matchMedia("(max-width: 900px)");
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2);
  // Without a GPU (software rendering) every frame would block the main thread,
  // so draw a single still frame there instead of animating.
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  const canAnimate = !/swiftshader|llvmpipe|software|basic render/i.test(renderer);

  // -------------------------------------------------------------------------
  // Setup, in small steps with yields in between (bake, compile, upload)
  // -------------------------------------------------------------------------

  const sdfData = buildDistanceField();
  await yieldToMain();
  const shapeProgram = link(gl, FULLSCREEN_VERTEX, SHAPE_FRAGMENT, [
    "uSdf",
    "uSdfBox",
    "uAspect",
    "uOffset",
    "uScale",
    "uRot",
    "uEcho",
    "uTime",
    "uFrom",
    "uTo",
    "uMorph",
    "uKeyDir",
    "uLightA",
    "uLightB",
  ]);
  await yieldToMain();
  const glyphProgram = link(gl, FULLSCREEN_VERTEX, GLYPH_FRAGMENT, [
    "uShape",
    "uGlyphs",
    "uResolution",
    "uCell",
    "uTime",
    "uIntro",
    "uProgress",
    "uMouse",
    "uTrail",
    "uRipple",
    "uPulse",
    "uTone",
    "uSplit",
    "uGhost",
    "uFloor",
    "uMotion",
  ]);
  await yieldToMain();
  const hazeProgram = link(gl, FULLSCREEN_VERTEX, HAZE_FRAGMENT, ["uShape", "uTexel", "uColor", "uStrength", "uEven"]);

  const emptyVao = gl.createVertexArray();
  const sdfTexture = texture(gl, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SDF_SIZE, SDF_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, sdfData);
  const shapeTexture = texture(gl, gl.LINEAR);
  const framebuffer = gl.createFramebuffer();
  let shapeSize = [1, 1];

  const glyphTexture = texture(gl, gl.LINEAR_MIPMAP_LINEAR);
  let glyphsReady = false;
  void buildGlyphAtlas().then((atlas) => {
    gl.bindTexture(gl.TEXTURE_2D, glyphTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    glyphsReady = true;
    if (!motion) draw(performance.now());
  });

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------

  // Three smoothed pointers: the shape follows the fastest, the ghosts lag behind.
  const pointer = { tx: 0, ty: 0, lags: [0.07, 0.035, 0.016].map((rate) => ({ rate, x: 0, y: 0 })) };
  const mouse = { x: -1e5, y: -1e5 };
  // Ring buffer of recent cursor positions (device pixels) and when each was recorded.
  const trail = Array.from({ length: TRAIL_POINTS }, () => ({ x: 0, y: 0, born: -1e9 }));
  const trailData = new Float32Array(TRAIL_POINTS * 3);
  let trailHead = 0;
  const ripple = { x: 0, y: 0, start: -1 };
  const morph = { from: 0, to: 0, start: -1e9, rested: performance.now() };
  let look = STYLES[options.style] ?? STYLES.shine;
  let progress = 0;
  let targetProgress = 0;
  let motion = options.motion && canAnimate;
  let introStart = performance.now();
  let frame = 0;
  // Ghosts are the first thing to go when frames run long (see loop).
  let fastEnough = true;
  const pace = { last: 0, total: 0, frames: 0 };
  let view = { width: 1, height: 1, aspect: 1, offset: [0, 0], scale: 1, cell: 10, floor: 0, wide: true };
  let colors = { tones: new Float32Array(9), ghost: [0.5, 0.5, 0.5] as Rgb, halo: [1, 1, 1] as Rgb, light: false };

  // Each shape has its own resting view; mid-morph the two views are blended. On top of
  // that the shape sways about its own upright axis and leans towards the pointer.
  const rotations = (t: number, morphed: number) => {
    const from = SHAPES[morph.from].view;
    const to = SHAPES[morph.to].view;
    const pitch = from[0] + (to[0] - from[0]) * morphed;
    const yaw = from[1] + (to[1] - from[1]) * morphed + (motion ? Math.sin(t * 0.35) * 0.22 : 0);
    return pointer.lags.flatMap((lag) => rotation(pitch - lag.y * 0.25, yaw + lag.x * 0.45));
  };

  /** Key light direction: the look's resting position, pulled towards the cursor. */
  const keyDirection = () => {
    const [lead] = pointer.lags;
    const x = look.rest[0] + lead.x * 1.1 * look.follow;
    const y = look.rest[1] + lead.y * 0.7 * look.follow;
    const length = Math.hypot(x, y, look.rest[2]);
    return [x / length, y / length, look.rest[2] / length];
  };

  // -------------------------------------------------------------------------
  // Drawing
  // -------------------------------------------------------------------------

  function draw(now: number) {
    const t = motion ? (now - introStart) / 1000 : 0;
    const intro = motion ? Math.min(1, t / 2.2) : 1;
    const linear = Math.min(1, Math.max(0, (now - morph.start) / MORPH_MS));
    const morphed = linear * linear * (3 - 2 * linear);
    if (linear >= 1 && morph.from !== morph.to) {
      morph.from = morph.to;
      morph.rested = now;
    }
    const [key, fill, rim, specular, ambient] = look.lights;

    // 1. Shape pass into the offscreen buffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, shapeSize[0], shapeSize[1]);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(shapeProgram.program);
    gl.bindVertexArray(emptyVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sdfTexture);
    gl.uniform1i(shapeProgram.u.uSdf, 0);
    gl.uniform4fv(shapeProgram.u.uSdfBox, SDF_BOX);
    gl.uniform1f(shapeProgram.u.uAspect, view.aspect);
    gl.uniform2fv(shapeProgram.u.uOffset, view.offset);
    gl.uniform1f(shapeProgram.u.uScale, view.scale);
    gl.uniformMatrix3fv(shapeProgram.u.uRot, false, rotations(t, morph.from === morph.to ? 1 : morphed));
    gl.uniform1f(shapeProgram.u.uEcho, motion && look.ghosts && fastEnough && !isSmall ? 1 : 0);
    gl.uniform1f(shapeProgram.u.uTime, t);
    gl.uniform1i(shapeProgram.u.uFrom, morph.from);
    gl.uniform1i(shapeProgram.u.uTo, morph.to);
    gl.uniform1f(shapeProgram.u.uMorph, morph.from === morph.to ? 1 : morphed);
    gl.uniform3fv(shapeProgram.u.uKeyDir, keyDirection());
    gl.uniform4f(shapeProgram.u.uLightA, key, fill, rim, specular);
    gl.uniform4f(shapeProgram.u.uLightB, ambient, fastEnough ? look.shadow : 0, motion ? look.shimmer : 0, look.flat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Screen: glow, then glyphs.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, view.width, view.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, shapeTexture);

    // Halo: a glow on dark themes; on light ones a soft shadow that lifts the shape off the page.
    gl.useProgram(hazeProgram.program);
    gl.uniform1i(hazeProgram.u.uShape, 0);
    gl.uniform2f(hazeProgram.u.uTexel, 1 / shapeSize[0], 1 / shapeSize[1]);
    gl.uniform3fv(hazeProgram.u.uColor, colors.halo);
    gl.uniform1f(hazeProgram.u.uStrength, (colors.light ? 0.13 : look.glow) * Math.max(0, 1 - progress * 3));
    gl.uniform1f(hazeProgram.u.uEven, colors.light ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!glyphsReady) return;
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const age = (now - trail[i].born) / 1000;
      trailData.set([trail[i].x, trail[i].y, age < TRAIL_SECONDS ? age : -1], i * 3);
    }
    const u = glyphProgram.u;
    gl.useProgram(glyphProgram.program);
    gl.uniform1i(u.uShape, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glyphTexture);
    gl.uniform1i(u.uGlyphs, 1);
    gl.uniform2f(u.uResolution, view.width, view.height);
    gl.uniform1f(u.uCell, view.cell);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uIntro, intro);
    gl.uniform1f(u.uProgress, progress);
    gl.uniform2f(u.uMouse, mouse.x, mouse.y);
    gl.uniform3fv(u.uTrail, trailData);
    gl.uniform3f(u.uRipple, ripple.x, ripple.y, ripple.start < 0 ? -1 : (now - ripple.start) / 1000);
    gl.uniform1f(u.uPulse, morph.from === morph.to ? 0 : Math.sin(linear * Math.PI));
    gl.uniform3fv(u.uTone, colors.tones);
    gl.uniform2fv(u.uSplit, TONE_SPLIT);
    gl.uniform3fv(u.uGhost, colors.ghost);
    // The glass floor only exists beside the text; behind it (narrow screens) it would be noise.
    gl.uniform2f(u.uFloor, view.floor, view.wide ? look.reflect : 0);
    gl.uniform1f(u.uMotion, motion ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Reads the theme and derives the three tones. On dark themes shade sinks into the page
   * and highlights burn towards white; on light themes shade is the deepest ink and
   * highlights are a pale tint, so lit faces look lit on paper too.
   */
  const applyTheme = () => {
    const styles = getComputedStyle(document.documentElement);
    const signal = hexToRgb(styles.getPropertyValue("--signal") || "#f7e018");
    const text = hexToRgb(styles.getPropertyValue("--text") || "#eceae3");
    const bg = hexToRgb(styles.getPropertyValue("--bg") || "#15161a");
    const light = document.documentElement.dataset.scheme === "light";
    const white: Rgb = [1, 1, 1];
    // A small hue shift per tone (shade a touch warmer, highlight a touch cooler) keeps
    // the three tones from looking like one colour at three opacities.
    const tones = light
      ? [mix(shiftHue(signal, -10), text, 0.4), signal, mix(signal, bg, 0.56)]
      : [mix(bg, shiftHue(signal, -12), 0.5), signal, mix(shiftHue(signal, 8), white, 0.68)];
    colors = {
      tones: new Float32Array(tones.flat()),
      ghost: mix(bg, text, light ? 0.2 : 0.3),
      halo: light ? mix(signal, text, 0.65) : mix(signal, white, 0.25),
      light,
    };
    if (!motion) draw(performance.now());
  };

  const resize = () => {
    const { innerWidth: w, innerHeight: h } = window;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // The shape pass runs at a third of the resolution (a quarter on phones); the glyph grid
    // hides the difference.
    const divisor = isSmall ? 4 : 3;
    shapeSize = [Math.max(1, Math.round(canvas.width / divisor)), Math.max(1, Math.round(canvas.height / divisor))];
    gl.bindTexture(gl.TEXTURE_2D, shapeTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, shapeSize[0], shapeSize[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shapeTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Wide screens: the shape sits right of the text. Narrow screens: it sits behind the text,
    // large and partly off the right edge, dimmed by CSS (see Base.astro).
    const wide = w > 900;
    const offset = wide ? [0.53, -0.02] : [0.5, 0.06];
    const scale = wide ? 0.86 : 0.92;
    // The floor passes just under the shapes: their base, projected to the screen.
    const floorNdc = offset[1] - (0.9 * scale * FOCAL) / CAMERA;
    view = {
      width: canvas.width,
      height: canvas.height,
      aspect: w / h,
      offset,
      scale,
      cell: (isSmall ? 9 : 12) * dpr,
      floor: (floorNdc * 0.5 + 0.5) * canvas.height,
      wide,
    };
    // Resized down to a narrow layout mid-cycle: go back to the mark.
    if (!wide && morph.to !== 0) {
      morph.from = morph.to = 0;
      options.onShape?.(SHAPES[0]);
    }
    if (!motion) draw(performance.now());
  };

  // -------------------------------------------------------------------------
  // Loop and input
  // -------------------------------------------------------------------------

  /** Starts a morph to the next shape; `origin` (device pixels) also sends a ripple from there. */
  const advance = (now: number, origin?: { x: number; y: number }) => {
    // Narrow screens keep the mark: there the scene is a backdrop behind the text.
    if (!motion || narrow.matches) return;
    morph.from = morph.to; // a click mid-morph jumps ahead instead of queueing
    morph.to = (morph.to + 1) % SHAPES.length;
    morph.start = now;
    morph.rested = now;
    if (origin) Object.assign(ripple, origin, { start: now });
    options.onShape?.(SHAPES[morph.to]);
  };

  const loop = (now: number) => {
    // Watch the frame time for the first couple of seconds; a slow GPU drops ghosts and shadows.
    if (fastEnough && pace.frames < 120) {
      if (pace.last && now - pace.last < 250) {
        pace.total += now - pace.last;
        pace.frames += 1;
      }
      if (pace.frames === 120 && pace.total / 120 > 24) fastEnough = false;
    }
    pace.last = now;
    progress += (targetProgress - progress) * 0.08;
    for (const lag of pointer.lags) {
      lag.x += (pointer.tx - lag.x) * lag.rate;
      lag.y += (pointer.ty - lag.y) * lag.rate;
    }
    if (morph.from === morph.to && progress < 0.15 && now - morph.rested > AUTO_MS) advance(now);
    draw(now);
    // Fully scrolled away: nothing is visible, so stop until the hero comes back (see onScroll).
    frame = targetProgress >= 1 && progress > 0.999 ? 0 : requestAnimationFrame(loop);
  };

  const start = () => {
    if (motion && !frame && !document.hidden) frame = requestAnimationFrame(loop);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const onScroll = () => {
    const past = window.scrollY / (window.innerHeight * 0.85);
    if (motion) {
      targetProgress = Math.min(1, past);
      start();
    }
    // Without animation the scene does not rain away; it simply leaves with the hero.
    canvas.classList.toggle("is-hidden", !motion && past > 0.7);
  };
  const onPointer = (event: PointerEvent) => {
    if (!motion) return;
    pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = -((event.clientY / window.innerHeight) * 2 - 1);
    mouse.x = event.clientX * dpr;
    mouse.y = (window.innerHeight - event.clientY) * dpr;
    // Drop a trail point every few cells of travel.
    const last = trail[(trailHead + TRAIL_POINTS - 1) % TRAIL_POINTS];
    if (Math.hypot(mouse.x - last.x, mouse.y - last.y) > view.cell * 2.5) {
      trail[trailHead] = { x: mouse.x, y: mouse.y, born: performance.now() };
      trailHead = (trailHead + 1) % TRAIL_POINTS;
    }
  };
  const onPointerLeave = () => {
    mouse.x = mouse.y = -1e5;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (window.scrollY > window.innerHeight * 0.5) return;
    // Links, buttons, form controls and the settings panel keep their own meaning.
    if ((event.target as Element | null)?.closest?.("a, button, input, select, textarea, summary, label, [popover]"))
      return;
    advance(performance.now(), { x: event.clientX * dpr, y: (window.innerHeight - event.clientY) * dpr });
  };
  const onVisibility = () => {
    if (document.hidden) stop();
    else {
      morph.rested = performance.now();
      start();
    }
  };

  const setMotion = (on: boolean) => {
    motion = on && canAnimate;
    stop();
    if (motion) {
      introStart = performance.now() - 2200; // already assembled; just resume
      morph.rested = performance.now();
    } else {
      progress = targetProgress = 0;
      pointer.tx = pointer.ty = 0;
      for (const lag of pointer.lags) lag.x = lag.y = 0;
      morph.from = morph.to = 0;
      options.onShape?.(SHAPES[0]);
      onPointerLeave();
      draw(performance.now());
    }
    onScroll();
  };

  const setStyle = (style: HeroStyleId) => {
    look = STYLES[style] ?? STYLES.shine;
    if (!motion) draw(performance.now());
  };

  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("visibilitychange", onVisibility);

  resize(); // first: it sizes the offscreen buffer that every draw needs
  applyTheme();
  options.onShape?.(SHAPES[0]);
  onScroll();
  progress = targetProgress;
  if (!motion) draw(performance.now());

  return {
    animates: canAnimate,
    setMotion,
    setStyle,
    next: () => advance(performance.now()),
    destroy: () => {
      stop();
      themeObserver.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
