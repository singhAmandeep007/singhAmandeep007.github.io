/**
 * Hero scene: a lit 3D object drawn through a hex grid of code glyphs
 * (". : - + = / < > * { } #"). A click (or a pause of a few seconds) morphs it into the next
 * shape; together the shapes spell out the headline:
 *
 *   - <A />: the mark
 *   - </>: web apps
 *   - three stacked discs: petabytes of data
 *   - a hub with nodes in orbit: AI agents
 *
 * How it draws, every frame:
 *   1. Shape pass: raymarch the current shape (blended with the next one while morphing) and
 *      two lagging ghost copies into a small offscreen buffer. The light follows the cursor,
 *      so highlights sweep across the shape as the pointer moves.
 *   2. Haze pass (dark themes): a soft glow from a blurred read of that buffer.
 *   3. Glyph pass: each grid cell reads the buffer and picks a denser glyph where the shape is
 *      brighter. Glyphs sparkle along the cursor's recent path, a click sends a ripple and
 *      scrambles the shape while it morphs, and on scroll the columns fall away like rain.
 *
 * With animations off it renders one still frame of the mark and hides once the hero scrolls
 * away. Once the hero is out of view the render loop stops until it comes back.
 *
 * @example
 *   const { mountSignalField } = await import("@/scripts/signal-field");
 *   const field = await mountSignalField(canvas, { motion: true, onShape: (shape) => console.log(shape.label) });
 *   field?.next();
 *   field?.setMotion(false);
 */

// ---------------------------------------------------------------------------
// Shape data
// ---------------------------------------------------------------------------

/**
 * The shapes the scene cycles through, in order. `id` matches the switch in the shape shader.
 *
 * @example SHAPES[0].label // "<A />"
 */
export const SHAPES = [
  { id: 0, label: "<A />" },
  { id: 1, label: "web apps" },
  { id: 2, label: "petabytes" },
  { id: 3, label: "AI agents" },
] as const;

/** One entry of `SHAPES`. */
export type Shape = (typeof SHAPES)[number];

/** How long a morph takes, and how long a shape rests before the next one starts on its own. */
const MORPH_MS = 900;
const AUTO_MS = 9000;

/** Cursor trail: how many recent positions sparkle, and for how long. */
const TRAIL_POINTS = 12;
const TRAIL_SECONDS = 0.9;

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

/** Distance-field texture: resolution, world-space box, and the distance range it encodes. */
const SDF_SIZE = 192;
const SDF_RANGE = 0.25;
const SDF_BOX = [-0.76 - SDF_RANGE, -0.8 - SDF_RANGE, 0.76 + SDF_RANGE, 0.8 + SDF_RANGE];

/** Glyphs from faint to dense; brighter cells use glyphs further along. */
const GLYPHS = ["·", ":", "-", "=", "+", "<", ">", "/", "*", "{", "}", "#"];
/** Indices of the glyphs used for cursor dust on empty cells. */
const DUST_GLYPHS = [0, 4, 8];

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

/** Renders the glyph set into one row of white characters on transparent cells. */
async function buildGlyphAtlas(): Promise<HTMLCanvasElement> {
  const cell = 64;
  const canvas = document.createElement("canvas");
  canvas.width = cell * GLYPHS.length;
  canvas.height = cell;
  const font = '800 50px "JetBrains Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';
  try {
    await document.fonts.load(font);
  } catch {}
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  // A stroke on top of the fill thickens the characters, so they hold up at 12px.
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  GLYPHS.forEach((glyph, index) => {
    const x = index * cell + cell / 2;
    if (index === 0) {
      // A drawn dot reads better at small sizes than the font's middle dot.
      ctx.beginPath();
      ctx.arc(x, cell / 2, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillText(glyph, x, cell / 2 + 2);
      ctx.strokeText(glyph, x, cell / 2 + 2);
    }
  });
  return canvas;
}

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------

/** One oversized triangle that covers the viewport; no vertex buffer needed. */
const FULLSCREEN_VERTEX = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

/** Raymarches the current shape (red channel) and two lagging ghosts (green channel). */
const SHAPE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSdf;
uniform vec4 uSdfBox;
uniform float uAspect;
uniform vec2 uOffset;
uniform float uScale;
uniform mat3 uRot[3];
uniform float uEcho;
uniform float uTime;
uniform int uFrom;
uniform int uTo;
uniform float uMorph;     // 0 = uFrom, 1 = uTo
uniform vec3 uLightDir;
out vec4 color;

const float CAMERA = 3.4;
const float FOCAL = 2.75;
const float DEPTH = 0.12;
const float RANGE = ${SDF_RANGE.toFixed(3)};
const float BOUND = 1.2;  // every shape fits inside a sphere of this radius
// Ghosts: same-size copies that trail off to the right and back.
const vec3 ECHO_OFFSET[3] = vec3[3](vec3(0.0), vec3(0.24, 0.0, -0.4), vec3(0.48, 0.0, -0.8));

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r;
}

/** Turns a 2D distance into a slab of the given half depth. */
float extrude(float d, float z, float depth) {
  vec2 w = vec2(d, abs(z) - depth);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0));
}

/** Leans the top of a shape towards the camera so its upper faces show. */
vec3 lean(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y + s * p.z, -s * p.y + c * p.z);
}

float sd2d(vec2 p) {
  vec2 size = uSdfBox.zw - uSdfBox.xy;
  vec2 q = abs(p - (uSdfBox.xy + uSdfBox.zw) * 0.5) - size * 0.5;
  float outside = length(max(q, 0.0));
  if (outside > 0.0) return outside + RANGE;
  return (texture(uSdf, (p - uSdfBox.xy) / size).r * 2.0 - 1.0) * RANGE;
}

// <A />: the mark, extruded.
float sdMark(vec3 p) {
  return extrude(sd2d(p.xy), p.z, DEPTH) - 0.008;
}

// </>: two chevrons and a slash, extruded.
float sdBrackets(vec3 p) {
  p /= 0.84;
  vec2 q = vec2(abs(p.x), p.y);
  float chevron = min(
    sdSegment(q, vec2(0.42, 0.4), vec2(0.82, 0.0)),
    sdSegment(q, vec2(0.82, 0.0), vec2(0.42, -0.4))
  );
  float slash = sdSegment(p.xy, vec2(0.16, 0.56), vec2(-0.16, -0.56));
  return (extrude(min(chevron, slash) - 0.075, p.z, DEPTH / 0.84) - 0.008) * 0.84;
}

// Petabytes: three stacked discs, the classic data store.
float sdStore(vec3 p) {
  p = lean(p, 0.72);
  p.y -= 0.46 * clamp(round(p.y / 0.46), -1.0, 1.0);
  vec2 w = vec2(length(p.xz) - 0.4, abs(p.y) - 0.085);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.03;
}

// AI agents: a hub with five nodes in orbit, each linked back to it.
float sdAgents(vec3 p) {
  p = lean(p, 1.15);
  float d = length(p) - 0.3;
  for (int i = 0; i < 5; i++) {
    float a = float(i) * 1.2566 + uTime * 0.45;
    vec3 c = vec3(cos(a), 0.0, sin(a)) * 0.64;
    d = min(d, length(p - c) - 0.14);
    d = min(d, sdCapsule(p, vec3(0.0), c, 0.045));
  }
  return d;
}

float shapeSd(int id, vec3 p) {
  if (id == 1) return sdBrackets(p);
  if (id == 2) return sdStore(p);
  if (id == 3) return sdAgents(p);
  return sdMark(p);
}

float instanceSd(vec3 p, int i) {
  float s = uScale;
  vec3 q = transpose(uRot[i]) * (p - ECHO_OFFSET[i] * s) / s;
  // Far from the shape, its bounding sphere is a cheap and safe distance.
  float bound = length(q) - BOUND;
  if (bound > 0.35) return bound * s;
  float d;
  if (i == 0 && uMorph < 1.0) {
    // Blend the two distance fields; the shape swells a little mid-morph.
    d = mix(shapeSd(uFrom, q), shapeSd(uTo, q), uMorph) - 0.035 * sin(uMorph * 3.14159);
  } else {
    d = shapeSd(uMorph < 0.5 ? uFrom : uTo, q);
  }
  return d * s;
}

float map(vec3 p, out float id) {
  float d = instanceSd(p, 0);
  id = 0.0;
  if (uEcho > 0.0) {
    float d1 = instanceSd(p, 1);
    if (d1 < d) { d = d1; id = 1.0; }
    float d2 = instanceSd(p, 2);
    if (d2 < d) { d = d2; id = 2.0; }
  }
  return d;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0 - uOffset;
  vec3 rd = normalize(vec3(ndc.x * uAspect / FOCAL, ndc.y / FOCAL, -1.0));
  vec3 ro = vec3(0.0, 0.0, CAMERA);
  // A blend of two distance fields is not an exact distance, so step shorter while morphing.
  float stride = uMorph < 1.0 ? 0.8 : 1.0;
  float t = 0.5;
  float id = -1.0;
  bool hit = false;
  for (int i = 0; i < 90; i++) {
    float k;
    float d = map(ro + rd * t, k);
    if (d < 0.002) { hit = true; id = k; break; }
    t += d * stride;
    if (t > 9.0) break;
  }
  if (!hit) { color = vec4(0.0); return; }

  vec3 p = ro + rd * t;
  vec2 e = vec2(1.0, -1.0) * 0.004;
  float k;
  vec3 n = normalize(
    e.xyy * map(p + e.xyy, k) + e.yyx * map(p + e.yyx, k) + e.yxy * map(p + e.yxy, k) + e.xxx * map(p + e.xxx, k)
  );
  float diffuse = max(dot(n, uLightDir), 0.0);
  float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.5);
  float spec = pow(max(dot(reflect(-uLightDir, n), -rd), 0.0), 20.0);
  float intensity = 0.25 + 0.5 * diffuse + 0.25 * rim + 0.5 * spec;
  if (id < 0.5) {
    // Object-space position: light falls off towards the base, and a sheen band sweeps across.
    vec3 q = transpose(uRot[0]) * p / uScale;
    intensity *= mix(0.72, 1.08, smoothstep(-0.8, 0.8, q.y + q.x * 0.25));
    float band = sin(dot(q.xy, vec2(1.7, 1.1)) * 2.2 - uTime * 1.3);
    intensity += 0.3 * smoothstep(0.82, 1.0, band);
  }
  intensity = clamp(intensity, 0.0, 1.0);
  color = id < 0.5 ? vec4(intensity, 0.0, 0.0, 1.0) : vec4(0.0, intensity * (id < 1.5 ? 0.42 : 0.22), 0.0, 1.0);
}
`;

/** Soft glow under the glyphs, from a blurred read of the shape buffer. */
const HAZE_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uShape;
uniform vec2 uTexel;
uniform vec3 uColorA;
uniform float uStrength;
out vec4 color;

void main() {
  float a = 0.0;
  for (int x = -2; x <= 2; x++)
    for (int y = -2; y <= 2; y++) a += texture(uShape, vUv + vec2(x, y) * uTexel * 2.5).r;
  a = a / 25.0 * uStrength;
  color = vec4(uColorA * a, a);
}
`;

/** Hex grid of glyphs that reads the shape buffer; cursor sparkle, click ripple, scroll rain. */
const GLYPH_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uShape;
uniform sampler2D uGlyphs;
uniform vec2 uResolution;
uniform float uCell;
uniform float uTime;
uniform float uIntro;
uniform float uProgress;
uniform vec2 uMouse;
uniform vec3 uTrail[${TRAIL_POINTS}];  // x, y, age in seconds (negative = unused)
uniform vec3 uRipple;
uniform float uPulse;                  // 0..1..0 across a morph
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uLight;
uniform float uMotion;
out vec4 color;

const float GLYPHS = ${GLYPHS.length.toFixed(1)};
const float DUST[3] = float[3](${DUST_GLYPHS.map((g) => g.toFixed(1)).join(", ")});

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 frag = vUv * uResolution;
  float row = floor(frag.y / uCell);
  float shift = mod(row, 2.0) * 0.5 * uCell;
  float column = floor((frag.x + shift) / uCell);
  vec2 cell = vec2(column, row);
  vec2 local = vec2(fract((frag.x + shift) / uCell), fract(frag.y / uCell));
  vec2 center = vec2((column + 0.5) * uCell - shift, (row + 0.5) * uCell);

  // Scroll: every column falls at its own speed, like digital rain.
  float speed = 0.5 + hash(vec2(column, 3.7)) * 1.7;
  float fall = uProgress * uProgress * speed * uResolution.y;
  vec4 shape = texture(uShape, (center + vec2(0.0, fall)) / uResolution);
  float level = max(shape.r, shape.g);
  bool echo = shape.g > shape.r;

  float tick = floor(uTime * 14.0);
  float noise = hash(cell * 0.731 + fract(tick * 0.1234) * 97.0);
  float live = uMotion * (1.0 - smoothstep(0.1, 0.35, uProgress)); // cursor effects only while the hero is in view

  // Cursor: a soft light under the pointer, and sparkle along the path it just took.
  float near = (1.0 - smoothstep(0.0, uCell * 16.0, length(center - uMouse))) * live;
  float trail = 0.0;
  for (int i = 0; i < ${TRAIL_POINTS}; i++) {
    vec3 point = uTrail[i];
    if (point.z < 0.0) continue;
    float life = 1.0 - point.z / ${TRAIL_SECONDS.toFixed(2)};
    if (life <= 0.0) continue;
    trail = max(trail, (1.0 - smoothstep(0.0, uCell * 8.0, length(center - point.xy))) * life * life);
  }
  trail *= live;
  float sparkle = step(1.0 - (0.04 * near + 0.5 * trail), noise);

  float ripple = 0.0;
  if (uRipple.z >= 0.0) {
    float band = abs(length(center - uRipple.xy) - uRipple.z * uCell * 95.0);
    ripple = (1.0 - smoothstep(0.0, uCell * 6.0, band)) * (1.0 - smoothstep(0.0, 1.5, uRipple.z));
  }

  float scramble = 0.0;
  float lit;
  float glyph;
  if (level > 0.02) {
    // Morphing: a share of the shape's cells flick through random glyphs.
    scramble = step(1.0 - uPulse * 0.55, hash(cell * 1.31 + tick * 0.37));
    lit = level + near * 0.14 + trail * 0.3 + ripple * 0.55 + sparkle * 0.45 + scramble * 0.25;
    lit += step(0.9975, hash(cell + floor(uTime * 3.0) * 0.17)) * 0.5 * uMotion; // idle twinkle
    glyph = floor(clamp(lit, 0.0, 1.0) * (GLYPHS - 1.0) + 0.5);
  } else {
    // Empty cells only show as dust: sparks on the cursor's path, or a passing ripple.
    lit = sparkle * (0.25 + 0.75 * trail) + ripple * 0.32 * step(0.5, hash(cell + 11.0));
    glyph = DUST[int(hash(cell + tick * 0.61) * 2.999)];
  }
  lit *= 1.0 - smoothstep(0.3, 0.7, uProgress);
  if (lit < 0.035) discard;

  // Intro: cells flicker through random glyphs, then settle at their own moment.
  bool settled = uIntro - 0.15 > hash(cell + 5.3) * 0.8;
  if (!settled || scramble > 0.5 || (sparkle > 0.5 && level > 0.02)) glyph = floor(noise * GLYPHS);
  if (echo) glyph = min(glyph, 5.0);

  vec2 g = (local - 0.5) / 0.92 + 0.5;
  if (any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(1.0)))) discard;
  // Explicit mip level: implicit derivatives are unreliable after discard.
  float lod = max(0.0, log2(64.0 / (uCell * 0.92)));
  float ink = textureLod(uGlyphs, vec2((glyph + g.x) / GLYPHS, 1.0 - g.y), lod).a;
  if (ink < 0.05) discard;

  // Three tones: shaded sides sit below the theme colour, highlights burn towards white.
  vec3 tone = uColorA * mix(mix(0.62, 1.0, smoothstep(0.12, 0.55, lit)), 1.0, uLight);
  tone = mix(tone, vec3(1.0), (1.0 - uLight) * 0.85 * smoothstep(0.78, 1.2, lit));
  vec3 tint = echo ? uColorB : tone;
  float alpha = ink * clamp(echo ? lit * 0.85 : 0.32 + lit, 0.0, 1.0);
  color = vec4(tint * alpha, alpha);
}
`;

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

function hexToRgb(value: string): [number, number, number] {
  const hex = value.trim().replace("#", "");
  const n = parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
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
  /** Morphs to the next shape. Does nothing while animations are off. */
  next: () => void;
  destroy: () => void;
};

/** Options for `mountSignalField`. */
export type SignalFieldOptions = {
  motion: boolean;
  /** Called with the shape a morph is heading to, and once at start with the first one. */
  onShape?: (shape: Shape) => void;
};

/**
 * Starts the scene on `canvas`. Returns null when WebGL2 is unavailable, so the caller
 * keeps its static fallback.
 *
 * @example
 *   const field = await mountSignalField(canvas, { motion: isMotionOn() });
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
    "uLightDir",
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
    "uColorA",
    "uColorB",
    "uLight",
    "uMotion",
  ]);
  await yieldToMain();
  const hazeProgram = link(gl, FULLSCREEN_VERTEX, HAZE_FRAGMENT, ["uShape", "uTexel", "uColorA", "uStrength"]);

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
  let progress = 0;
  let targetProgress = 0;
  let motion = options.motion && canAnimate;
  let introStart = performance.now();
  let frame = 0;
  // Ghosts are the first thing to go when frames run long (see loop).
  let echoes = !isSmall;
  const pace = { last: 0, total: 0, frames: 0 };
  let view = { width: 1, height: 1, aspect: 1, offset: [0, 0], scale: 1, cell: 10 };
  let colors = { a: [1, 0.88, 0.1], b: [0.93, 0.92, 0.89], light: false };

  const rotations = (t: number) => {
    const idle = motion ? Math.sin(t * 0.35) * 0.22 : 0.28;
    return pointer.lags.flatMap((lag) => rotation(-lag.y * 0.3, lag.x * 0.5 + idle));
  };

  /** Light direction: up and to the left at rest, pulled towards the cursor. */
  const lightDirection = () => {
    const [lead] = pointer.lags;
    const x = -0.45 + lead.x * 1.1;
    const y = 0.65 + lead.y * 0.7;
    const length = Math.hypot(x, y, 0.75);
    return [x / length, y / length, 0.75 / length];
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
    gl.uniformMatrix3fv(shapeProgram.u.uRot, false, rotations(t));
    gl.uniform1f(shapeProgram.u.uEcho, motion && echoes ? 1 : 0);
    gl.uniform1f(shapeProgram.u.uTime, t);
    gl.uniform1i(shapeProgram.u.uFrom, morph.from);
    gl.uniform1i(shapeProgram.u.uTo, morph.to);
    gl.uniform1f(shapeProgram.u.uMorph, morph.from === morph.to ? 1 : morphed);
    gl.uniform3fv(shapeProgram.u.uLightDir, lightDirection());
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Screen: haze, then glyphs.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, view.width, view.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, shapeTexture);

    if (!colors.light) {
      gl.useProgram(hazeProgram.program);
      gl.uniform1i(hazeProgram.u.uShape, 0);
      gl.uniform2f(hazeProgram.u.uTexel, 1 / shapeSize[0], 1 / shapeSize[1]);
      gl.uniform3fv(hazeProgram.u.uColorA, colors.a);
      gl.uniform1f(hazeProgram.u.uStrength, 0.2 * Math.max(0, 1 - progress * 3));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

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
    gl.uniform3fv(u.uColorA, colors.a);
    gl.uniform3fv(u.uColorB, colors.b);
    gl.uniform1f(u.uLight, colors.light ? 1 : 0);
    gl.uniform1f(u.uMotion, motion ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const applyTheme = () => {
    const styles = getComputedStyle(document.documentElement);
    colors = {
      a: hexToRgb(styles.getPropertyValue("--signal") || "#f7e018"),
      b: hexToRgb(styles.getPropertyValue("--text") || "#eceae3"),
      light: document.documentElement.dataset.scheme === "light",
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
    view = {
      width: canvas.width,
      height: canvas.height,
      aspect: w / h,
      offset: wide ? [0.53, -0.03] : [0.5, 0.06],
      scale: wide ? 0.9 : 0.92,
      cell: (isSmall ? 9 : 12) * dpr,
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
    // Watch the frame time for the first couple of seconds; a slow GPU drops the ghosts.
    if (echoes && pace.frames < 120) {
      if (pace.last && now - pace.last < 250) {
        pace.total += now - pace.last;
        pace.frames += 1;
      }
      if (pace.frames === 120 && pace.total / 120 > 24) echoes = false;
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
    // Links, buttons and form controls keep their own meaning.
    if ((event.target as Element | null)?.closest?.("a, button, input, select, textarea, summary, [role='dialog']"))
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
