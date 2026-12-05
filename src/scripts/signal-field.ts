/**
 * The glyph scene: a lit 3D object drawn through a hex grid of glyphs, in three tones (shade,
 * mid, highlight). It draws whatever shapes it is given as a compiled scene (see
 * src/lib/shapes/compile.ts): the home page cycles through those in src/content/hero.md, and
 * the dev-only playground and card art pages draw one. With several shapes, a click or a pause of a few seconds morphs to the
 * next one.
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
 * Four looks share this pipeline (see STYLES): shine, matte, depth and flat. The numbers
 * worth tuning (size, cursor follow, glass, contrast, sharpness, scroll) are in
 * src/data/scene.ts.
 *
 * Start-up never blocks the page: shaders compile off the main thread, nothing is drawn
 * until everything is ready, and then the shape surfaces a few cells at a time.
 *
 * The canvas belongs to the top of the page and scrolls away with it (`scroll.mode` "stay"),
 * or stays on screen while the shape rains or fades away ("rain", "fade"). With animations
 * off it draws still frames and steps between shapes, and scrolls away with the page. Once
 * the scene is out of view the render loop stops until it comes back.
 *
 * @example
 *   const { mountSignalField } = await import("@/scripts/signal-field");
 *   const field = await mountSignalField(canvas, { scene, motion: true, style: "shine" });
 *   field?.setStyle("depth");
 */
import { sceneSettings as settings } from "@/data/scene";
import type { HeroStyleId } from "@/lib/heroStyle";
import type { CompiledScene, SceneShape } from "@/lib/shapes/compile";
import {
  CAMERA,
  FOCAL,
  FULLSCREEN_VERTEX,
  GLYPH_FRAGMENT,
  GLYPHS,
  HAZE_FRAGMENT,
  shapeFragment,
  TRAIL_POINTS,
  TRAIL_SECONDS,
} from "@/scripts/signal-field.shaders";
import { bakeSilhouettes, SILHOUETTE_SIZE } from "@/scripts/silhouette";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** Brightness below which a cell is shade, and above which it is highlight. */
const TONE_SPLIT = [0.5, 0.86];

/** Share of the viewport height a full-size shape (1.6 tall, like the mark) covers at scale 1. */
const UNIT_HEIGHT = (1.6 * FOCAL) / CAMERA / 2;
/**
 * On narrow screens the home page fits the scene to a stage under the headline (`stage`
 * option): the shape is centred this far down the stage and fills this share of its shorter
 * side, leaving the rest below for its reflection.
 */
const STAGE_CENTER = 0.4;
const STAGE_FILL = 0.8;
/** Share of an anchor's shorter side that a full-size shape fills. */
const ANCHOR_FILL = 0.9;
/** Space between a shape's lowest point and the glass floor under it, in scene units. */
const FLOOR_GAP = 0.06;

/**
 * Ghost copies and self-shadows are the costly extras. Frame times are averaged over
 * windows of PACE_FRAMES; the first smooth window lets the ghosts fade in, and two slow
 * windows in a row switch both extras off for the rest of the browser session.
 */
const PACE_FRAMES = 45;
const SLOW_FRAME_MS = 26;
const LITE_KEY = "scene-lite";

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
// CPU-side builders
// ---------------------------------------------------------------------------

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

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Programs still compiling, per context (see `link`). */
const compiling = new WeakMap<WebGL2RenderingContext, Set<WebGLProgram>>();

/**
 * Compiles and links a program without blocking the page. Browsers with the
 * KHR_parallel_shader_compile extension build it on another thread, and this waits by
 * polling; elsewhere asking for the link status simply waits, as it always did.
 * Rejects with the compiler's message when the source is wrong.
 *
 * Any question to the GPU other than "are you done?" waits for all queued work, including
 * other programs still compiling. So a program waits until every program in flight reports
 * done before it asks for its own status and uniforms.
 */
async function link(gl: WebGL2RenderingContext, vertex: string, fragment: string, names: string[]): Promise<Program> {
  const program = gl.createProgram()!;
  const shaders = [[gl.VERTEX_SHADER, vertex] as const, [gl.FRAGMENT_SHADER, fragment] as const].map(
    ([type, source]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    }
  );
  gl.linkProgram(program);

  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  if (parallel) {
    const pending = compiling.get(gl) ?? new Set<WebGLProgram>();
    compiling.set(gl, pending.add(program));
    const done = (other: WebGLProgram) => gl.getProgramParameter(other, parallel.COMPLETION_STATUS_KHR) as boolean;
    while (![...pending].every(done)) await pause(16);
    pending.delete(program);
  }

  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  const log = linked
    ? ""
    : shaders.map((shader) => gl.getShaderInfoLog(shader)).join("") || gl.getProgramInfoLog(program);
  // Once linked the program keeps what it needs; the shader objects can go.
  for (const shader of shaders) gl.deleteShader(shader);
  if (!linked) {
    gl.deleteProgram(program);
    throw new Error(log || "The shader did not link.");
  }
  return { program, u: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
}

/** Whether this browser session already found the costly extras too slow. */
function readLite(): boolean {
  try {
    return sessionStorage.getItem(LITE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberLite(): void {
  try {
    sessionStorage.setItem(LITE_KEY, "1");
  } catch {}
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

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Handle returned by `mountSignalField`. */
export type SignalField = {
  /** False on software renderers, where the scene only ever shows a still frame. */
  animates: boolean;
  /** Turns animation on or off (off shows a still frame of the first shape). */
  setMotion: (on: boolean) => void;
  /** Switches the look: "shine", "matte", "depth" or "flat". */
  setStyle: (style: HeroStyleId) => void;
  /** Swaps in another compiled scene. Rejects, keeping the current one, when its GLSL does not compile. */
  setScene: (scene: CompiledScene) => Promise<void>;
  destroy: () => void;
};

/** Options for `mountSignalField`. */
export type SignalFieldOptions = {
  /** The shapes to draw, from `compileScene`. */
  scene: CompiledScene;
  motion: boolean;
  style: HeroStyleId;
  /**
   * An element the scene is fitted to: centred on it and sized to its shorter side.
   * Without one the scene uses the home page layout, right of the hero text.
   */
  anchor?: Element | null;
  /**
   * On narrow screens (900px and less), an element to fit the scene into instead of the home
   * layout, with room below the shape for its reflection. Taps on it morph the shape.
   */
  stage?: Element | null;
  /** Called with the shape a morph is heading to and its index, and once at start with the first one. */
  onShape?: (shape: SceneShape, index: number) => void;
};

/**
 * Starts the scene on `canvas`. Returns null when WebGL2 is unavailable, so the caller
 * shows no scene.
 *
 * @example
 *   const field = await mountSignalField(canvas, { scene, motion: isMotionOn(), style: getHeroStyle() });
 */
export async function mountSignalField(
  canvas: HTMLCanvasElement,
  options: SignalFieldOptions
): Promise<SignalField | null> {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;

  const anchor = options.anchor ?? null;
  const stage = options.stage ?? null;
  const stay = settings.scroll.mode === "stay";
  const isSmall = window.matchMedia("(max-width: 720px)").matches;
  const narrow = window.matchMedia("(max-width: 900px)");
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2);
  // Without a GPU (software rendering) every frame would block the main thread,
  // so draw a single still frame there instead of animating.
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  const canAnimate = !/swiftshader|llvmpipe|software|basic render/i.test(renderer);

  // -------------------------------------------------------------------------
  // Setup: the three programs compile side by side while the outlines and glyphs are drawn
  // -------------------------------------------------------------------------

  const glyphLinking = link(gl, FULLSCREEN_VERTEX, GLYPH_FRAGMENT, [
    "uShape",
    "uGlyphs",
    "uResolution",
    "uCell",
    "uTime",
    "uIntro",
    "uHeight",
    "uTune",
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
  const hazeLinking = link(gl, FULLSCREEN_VERTEX, HAZE_FRAGMENT, ["uShape", "uTexel", "uColor", "uStrength", "uEven"]);

  const SHAPE_UNIFORMS = [
    "uSdf",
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
  ];
  // Outline layers (svg, logo, text) live in a texture array that stays bound to unit 2.
  const sdfTexture = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, sdfTexture);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, name, value);
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  /**
   * Bakes a scene's outlines and compiles its shader. Throws before touching GL state if
   * either fails. `bases` is each shape's lowest point, where the glass floor goes.
   */
  const buildScene = async (next: CompiledScene): Promise<{ program: Program; bases: number[] }> => {
    const linking = link(gl, FULLSCREEN_VERTEX, shapeFragment(next.glsl), SHAPE_UNIFORMS);
    linking.catch(() => {}); // reported by the await below; this only stops an "unhandled" warning if baking fails first
    const { layers, extents } = await bakeSilhouettes(next.silhouettes);
    const program = await linking;
    const count = Math.max(1, next.silhouettes.length);
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      gl.R8,
      SILHOUETTE_SIZE,
      SILHOUETTE_SIZE,
      count,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      layers
    );
    gl.activeTexture(gl.TEXTURE0);
    // Outline parts are measured from their baked ink, which rarely fills its square.
    const bases = next.shapes.map((shape) =>
      Math.min(
        shape.base,
        ...shape.outlines.map(({ layer, scale, depth, row }) => {
          const [halfWidth, halfHeight] = extents[layer];
          return (
            row[3] -
            Math.abs(row[0]) * halfWidth * scale -
            Math.abs(row[1]) * halfHeight * scale -
            Math.abs(row[2]) * depth
          );
        })
      )
    );
    return { program, bases };
  };
  let scene = options.scene;
  let { program: shapeProgram, bases } = await buildScene(scene);
  const [glyphProgram, hazeProgram, atlas] = await Promise.all([glyphLinking, hazeLinking, buildGlyphAtlas()]);

  const emptyVao = gl.createVertexArray();
  const shapeTexture = texture(gl, gl.LINEAR);
  const framebuffer = gl.createFramebuffer();
  let shapeSize = [1, 1];

  const glyphTexture = texture(gl, gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------

  // Three smoothed pointers: the shape follows the fastest, the ghosts lag behind.
  const pointer = {
    tx: 0,
    ty: 0,
    lags: [0.07, 0.035, 0.016].map((rate) => ({ rate: Math.min(1, rate * settings.follow.speed), x: 0, y: 0 })),
  };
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
  // The costly extras (see PACE_FRAMES): ghosts start hidden and fade in once frames are
  // known to be smooth, so nothing ever appears and then vanishes.
  let lite = readLite();
  const pace = { last: 0, total: 0, frames: 0, smooth: 0, slow: 0 };
  const extras = { ghosts: 0, shadow: lite ? 0 : 1 };
  let view = {
    width: 1,
    height: 1,
    aspect: 1,
    offset: [0, 0],
    scale: 1,
    cell: 10,
    reach: 0, // how far the reflection reaches below the glass floor, in device pixels
    span: 1, // scroll distance after which the scene is out of view
    reflect: true, // whether the glass floor shows a reflection
    framed: false, // fitted to an element (playground anchor, mobile stage) rather than the home layout
  };
  let colors = { tones: new Float32Array(9), ghost: [0.5, 0.5, 0.5] as Rgb, halo: [1, 1, 1] as Rgb, light: false };

  // Each shape has its own resting view; mid-morph the two views are blended. On top of
  // that the shape sways about its own upright axis and leans towards the pointer.
  const rotations = (t: number, morphed: number) => {
    const from = scene.shapes[morph.from].view;
    const to = scene.shapes[morph.to].view;
    const pitch = from[0] + (to[0] - from[0]) * morphed;
    const yaw = from[1] + (to[1] - from[1]) * morphed + (motion ? Math.sin(t * 0.35) * 0.22 * settings.sway : 0);
    const turn = settings.follow.turn;
    return pointer.lags.flatMap((lag) => rotation(pitch - lag.y * 0.25 * turn, yaw + lag.x * 0.45 * turn));
  };

  /** Key light direction: the look's resting position, pulled towards the cursor. */
  const keyDirection = () => {
    const [lead] = pointer.lags;
    const follow = look.follow * settings.follow.light;
    const x = look.rest[0] + lead.x * 1.1 * follow;
    const y = look.rest[1] + lead.y * 0.7 * follow;
    const length = Math.hypot(x, y, look.rest[2]);
    return [x / length, y / length, look.rest[2] / length];
  };

  // -------------------------------------------------------------------------
  // Drawing
  // -------------------------------------------------------------------------

  function draw(now: number) {
    const t = motion ? (now - introStart) / 1000 : 0;
    const intro = motion && settings.intro > 0 ? Math.min(1, (now - introStart) / settings.intro) : 1;
    const linear = Math.min(1, Math.max(0, (now - morph.start) / settings.morph.duration));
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
    gl.uniform1i(shapeProgram.u.uSdf, 2);
    gl.uniform1f(shapeProgram.u.uAspect, view.aspect);
    gl.uniform2fv(shapeProgram.u.uOffset, view.offset);
    gl.uniform1f(shapeProgram.u.uScale, view.scale);
    gl.uniformMatrix3fv(shapeProgram.u.uRot, false, rotations(t, morph.from === morph.to ? 1 : morphed));
    gl.uniform1f(shapeProgram.u.uEcho, extras.ghosts > 0.01 ? extras.ghosts : 0);
    gl.uniform1f(shapeProgram.u.uTime, t);
    gl.uniform1i(shapeProgram.u.uFrom, morph.from);
    gl.uniform1i(shapeProgram.u.uTo, morph.to);
    gl.uniform1f(shapeProgram.u.uMorph, morph.from === morph.to ? 1 : morphed);
    gl.uniform3fv(shapeProgram.u.uKeyDir, keyDirection());
    gl.uniform4f(shapeProgram.u.uLightA, key, fill, rim, specular);
    gl.uniform4f(shapeProgram.u.uLightB, ambient, look.shadow * extras.shadow, motion ? look.shimmer : 0, look.flat);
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
    // The halo grows with the shape as it surfaces, and leaves first on scroll.
    // How far the shape has rained or faded away; it never does while it stays in the page.
    const leaving = stay ? 0 : progress;
    const halo = (colors.light ? 0.13 : look.glow) * settings.glow * intro * intro * Math.max(0, 1 - leaving * 3);
    gl.uniform1f(hazeProgram.u.uStrength, halo);
    gl.uniform1f(hazeProgram.u.uEven, colors.light ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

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
    gl.uniform1f(u.uHeight, view.scale * UNIT_HEIGHT * view.height);
    gl.uniform4f(
      u.uTune,
      settings.contrast,
      settings.sharpness * 1.4,
      settings.twinkle,
      settings.scroll.mode === "rain" ? 1 : 0
    );
    gl.uniform1f(u.uProgress, leaving);
    gl.uniform2f(u.uMouse, mouse.x, mouse.y);
    gl.uniform3fv(u.uTrail, trailData);
    gl.uniform3f(u.uRipple, ripple.x, ripple.y, ripple.start < 0 ? -1 : (now - ripple.start) / 1000);
    gl.uniform1f(u.uPulse, morph.from === morph.to ? 0 : Math.sin(linear * Math.PI));
    gl.uniform3fv(u.uTone, colors.tones);
    gl.uniform2fv(u.uSplit, TONE_SPLIT);
    gl.uniform3fv(u.uGhost, colors.ghost);
    // The glass floor passes just under the shape's lowest point, projected to the screen. It
    // only exists where the shape has room below it: beside the text, or on the mobile stage.
    const base = bases[morph.from] + (bases[morph.to] - bases[morph.from]) * (morph.from === morph.to ? 1 : morphed);
    const floorNdc = view.offset[1] + ((base - FLOOR_GAP) * view.scale * FOCAL) / CAMERA;
    const reflection = view.reflect ? Math.min(1.2, look.reflect * settings.glass.reflection) : 0;
    gl.uniform3f(u.uFloor, (floorNdc * 0.5 + 0.5) * view.height, reflection, view.reach);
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
    // The page's width without a scrollbar, so an in-page canvas never makes it scroll sideways.
    const [w, h] = [document.documentElement.clientWidth, window.innerHeight];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // CSS 100vh is the tallest mobile viewport; match the height actually drawn instead.
    canvas.style.height = `${h}px`;
    // The shape pass runs at a third of the resolution; the glyph grid hides the difference.
    // An anchored or staged scene is smaller on screen, so it gets a finer buffer.
    const staged = !anchor && narrow.matches && stage !== null;
    const fitted = anchor ?? (staged ? stage : null);
    const divisor = fitted ? 2 : 3;
    shapeSize = [Math.max(1, Math.round(canvas.width / divisor)), Math.max(1, Math.round(canvas.height / divisor))];
    gl.bindTexture(gl.TEXTURE_2D, shapeTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, shapeSize[0], shapeSize[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shapeTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Wide screens: the shape sits right of the text. Narrow screens: on the stage under the
    // headline, or (with no stage) behind the text, large and dimmed by CSS (see Base.astro).
    const wide = w > 900;
    let offset = wide ? [0.53, -0.02] : [0.5, 0.06];
    let scale = (wide ? 0.86 : 0.92) * settings.size.home;
    // In "stay" mode the loop can stop once the whole canvas has scrolled off.
    let span = stay ? h : h * settings.scroll.distance;
    if (fitted) {
      // Fit the scene to the element: a full-size shape filling most of its shorter side.
      // The element's place at the top of the page counts, not where it is now.
      const box = fitted.getBoundingClientRect();
      const top = box.top + window.scrollY;
      const [center, fill, size] = staged
        ? [STAGE_CENTER, STAGE_FILL, settings.size.home]
        : [0.5, ANCHOR_FILL, settings.size.page];
      offset = [((box.left + box.width / 2) / w) * 2 - 1, 1 - ((top + box.height * center) / h) * 2];
      scale = (fill * size * Math.min(box.width, box.height)) / (h * UNIT_HEIGHT);
      if (!stay) span = Math.max(1, (top + box.height) * settings.scroll.distance);
    }
    view = {
      width: canvas.width,
      height: canvas.height,
      aspect: w / h,
      offset,
      scale,
      cell: (isSmall ? settings.cell.phone : fitted ? settings.cell.page : settings.cell.home) * dpr,
      reach: 0.48 * settings.glass.depth * scale * UNIT_HEIGHT * canvas.height,
      span,
      reflect: wide || staged,
      framed: fitted !== null,
    };
    if (!motion) draw(performance.now());
  };

  // -------------------------------------------------------------------------
  // Loop and input
  // -------------------------------------------------------------------------

  /**
   * Starts a morph to the next shape; `origin` (device pixels) also sends a ripple from there.
   * With animations off there is no morph: the next shape is drawn at once, so taps and the
   * timer still step through the shapes and keep the headline in step.
   */
  const advance = (now: number, origin?: { x: number; y: number }) => {
    if (!motion) {
      if (scene.shapes.length < 2) return;
      morph.from = morph.to = (morph.to + 1) % scene.shapes.length;
      options.onShape?.(scene.shapes[morph.to], morph.to);
      draw(now);
      scheduleStill();
      return;
    }
    if (origin) Object.assign(ripple, origin, { start: now });
    morph.rested = now;
    if (scene.shapes.length < 2) return; // nothing to morph to; the click still ripples
    morph.from = morph.to; // a click mid-morph jumps ahead instead of queueing
    morph.to = (morph.to + 1) % scene.shapes.length;
    morph.start = now;
    options.onShape?.(scene.shapes[morph.to], morph.to);
  };

  const loop = (now: number) => {
    // Watch the frame time in windows (see PACE_FRAMES).
    if (!lite && pace.last && now - pace.last < 250) {
      pace.total += now - pace.last;
      pace.frames += 1;
      if (pace.frames === PACE_FRAMES) {
        const slow = pace.total / PACE_FRAMES > SLOW_FRAME_MS;
        pace.smooth += slow ? 0 : 1;
        pace.slow = slow ? pace.slow + 1 : 0;
        pace.total = pace.frames = 0;
        if (pace.slow === 2) {
          lite = true;
          rememberLite();
        }
      }
    }
    pace.last = now;
    const wantGhosts = look.ghosts && !lite && pace.smooth > 0 && !isSmall && !view.framed;
    extras.ghosts += ((wantGhosts ? 1 : 0) - extras.ghosts) * 0.035;
    extras.shadow += ((lite ? 0 : 1) - extras.shadow) * 0.035;
    progress += (targetProgress - progress) * 0.08;
    for (const lag of pointer.lags) {
      lag.x += (pointer.tx - lag.x) * lag.rate;
      lag.y += (pointer.ty - lag.y) * lag.rate;
    }
    if (morph.from === morph.to && progress < 0.15 && now - morph.rested > settings.morph.rest) advance(now);
    draw(now);
    // Fully scrolled away: nothing is visible, so stop until the hero comes back (see onScroll).
    frame = targetProgress >= 1 && progress > 0.999 ? 0 : requestAnimationFrame(loop);
  };

  const start = () => {
    if (motion && !frame && !document.hidden) frame = requestAnimationFrame(loop);
  };

  // With animations off, a plain timer steps to the next shape every rest period instead of
  // the frame loop, and only while the scene is on screen and the tab is visible.
  let still = 0;
  const scheduleStill = () => {
    window.clearTimeout(still);
    still = motion || scene.shapes.length < 2 ? 0 : window.setTimeout(stillTick, settings.morph.rest);
  };
  const stillTick = () => {
    if (!document.hidden && window.scrollY < view.span) advance(performance.now());
    else scheduleStill();
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const onScroll = () => {
    if (!motion) return;
    targetProgress = Math.min(1, window.scrollY / view.span);
    start();
  };
  /** Whether the canvas belongs to the top of the page (and scrolls with it) rather than the screen. */
  const inPage = () => stay || !motion;
  const placeCanvas = () => canvas.classList.toggle("in-page", inPage());
  /** A pointer position in the canvas's device pixels, y up, wherever the canvas is. */
  const toCanvas = (event: MouseEvent) => ({
    x: event.clientX * dpr,
    y: canvas.height - (event.clientY + (inPage() ? window.scrollY : 0)) * dpr,
  });
  const onPointer = (event: PointerEvent) => {
    if (!motion) return;
    pointer.tx = (event.clientX / document.documentElement.clientWidth) * 2 - 1;
    pointer.ty = -((event.clientY / window.innerHeight) * 2 - 1);
    Object.assign(mouse, toCanvas(event));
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
  // A click, not a pointerdown: on touch screens a pointerdown also starts every scroll.
  const onClick = (event: MouseEvent) => {
    if (window.scrollY > view.span * 0.6) return;
    const target = event.target as Element | null;
    // Links, buttons, form controls and the settings panel keep their own meaning.
    if (target?.closest?.("a, button, input, select, textarea, summary, label, [popover]")) return;
    // On the mobile stage only taps on the shape morph it, not taps on the text around it.
    if (narrow.matches && stage && !anchor && !stage.contains(target)) return;
    advance(performance.now(), toCanvas(event));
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
      introStart = performance.now() - settings.intro; // already surfaced; just resume
      morph.rested = performance.now();
    } else {
      extras.ghosts = 0;
      progress = targetProgress = 0;
      pointer.tx = pointer.ty = 0;
      for (const lag of pointer.lags) lag.x = lag.y = 0;
      morph.from = morph.to = 0;
      options.onShape?.(scene.shapes[0], 0);
      onPointerLeave();
      draw(performance.now());
    }
    scheduleStill();
    placeCanvas();
    onScroll();
  };

  const setStyle = (style: HeroStyleId) => {
    look = STYLES[style] ?? STYLES.shine;
    if (!motion) draw(performance.now());
  };

  const setScene = async (next: CompiledScene) => {
    const built = await buildScene(next);
    gl.deleteProgram(shapeProgram.program);
    shapeProgram = built.program;
    bases = built.bases;
    scene = next;
    morph.from = morph.to = 0;
    morph.rested = performance.now();
    options.onShape?.(scene.shapes[0], 0);
    if (!motion) draw(performance.now());
    scheduleStill();
  };

  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // The anchor can change size without the window doing so (fonts loading, a layout breakpoint).
  const fitTarget = anchor ?? stage;
  const anchorObserver = fitTarget ? new ResizeObserver(() => resize()) : null;
  if (fitTarget) anchorObserver?.observe(fitTarget);
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("click", onClick);
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("visibilitychange", onVisibility);

  introStart = performance.now(); // the shape starts to surface now, with the first frame
  resize(); // first: it sizes the offscreen buffer that every draw needs
  applyTheme();
  options.onShape?.(scene.shapes[0], 0);
  placeCanvas();
  onScroll();
  progress = targetProgress;
  if (!motion) draw(performance.now());
  scheduleStill();

  return {
    animates: canAnimate,
    setMotion,
    setStyle,
    setScene,
    destroy: () => {
      stop();
      window.clearTimeout(still);
      themeObserver.disconnect();
      anchorObserver?.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("click", onClick);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
