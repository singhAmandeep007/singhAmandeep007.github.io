/**
 * Glyphs and GLSL for the glyph scene. The runtime that drives them is in signal-field.ts;
 * this file only holds data and shader source.
 *
 * The shapes themselves are not here: they are written as data (src/data/shapes.ts, or
 * frontmatter) and compiled to GLSL by src/lib/shapes/compile.ts. `shapeFragment` splices
 * that GLSL into the shape shader.
 *
 * @example
 *   import { shapeFragment } from "@/scripts/signal-field.shaders";
 *   const source = shapeFragment(scene.glsl);
 */

// ---------------------------------------------------------------------------
// Glyphs and shared sizes
// ---------------------------------------------------------------------------

/**
 * Glyph atlas order. "hex" and "ring" are drawn shapes; the rest are characters.
 * The shader picks from three pools by tone: shade, mid and highlight.
 */
export const GLYPHS = ["hex", "ring", "*", "+", "<", ">", "#"] as const;
const glyphId = (glyph: (typeof GLYPHS)[number]) => GLYPHS.indexOf(glyph).toFixed(1);
const pool = (...glyphs: (typeof GLYPHS)[number][]) => glyphs.map(glyphId).join(", ");

/** Distance range encoded in an outline's distance texture (world units). */
export const SDF_RANGE = 0.25;

/** Half the side of the square an outline (svg, logo, text) is fitted into: the mark is 1.6 tall. */
export const SILHOUETTE_HALF = 0.8;

/** Every shape fits inside a sphere of this radius; rays outside it skip the shape. */
export const BOUND = 1.2;

/** Camera distance and focal length, shared with the runtime to place the glass floor. */
export const CAMERA = 3.4;
export const FOCAL = 2.75;

/** Cursor trail: how many recent positions sparkle, and for how long. */
export const TRAIL_POINTS = 12;
export const TRAIL_SECONDS = 0.9;

// ---------------------------------------------------------------------------
// Vertex shader
// ---------------------------------------------------------------------------

/** One oversized triangle that covers the viewport; no vertex buffer needed. */
export const FULLSCREEN_VERTEX = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Shape pass
// ---------------------------------------------------------------------------

/**
 * The shape shader for a compiled scene. It raymarches the current shape and lights it:
 * red = brightness of the shape, green = brightness of the two ghost copies, alpha = hit.
 *
 * `sceneGlsl` is the output of `compileScene`: one distance function per shape plus
 * `shapeSd(id, p)`. It may use every helper declared above the splice point.
 *
 * @example link(gl, FULLSCREEN_VERTEX, shapeFragment(scene.glsl), uniformNames);
 */
export const shapeFragment = (sceneGlsl: string) => /* glsl */ `#version 300 es
precision highp float;
precision mediump sampler2DArray;
in vec2 vUv;
uniform sampler2DArray uSdf;  // one layer per outline (svg, logo, text)
uniform float uAspect;
uniform vec2 uOffset;
uniform float uScale;
uniform mat3 uRot[3];
uniform float uEcho;      // brightness of the ghost copies; 0 skips them
uniform float uTime;
uniform int uFrom;
uniform int uTo;
uniform float uMorph;     // 0 = uFrom, 1 = uTo
uniform vec3 uKeyDir;     // towards the key light
uniform vec4 uLightA;     // key, fill, rim, specular
uniform vec4 uLightB;     // ambient, shadow strength, shimmer, flat
out vec4 color;

const float CAMERA = ${CAMERA.toFixed(2)};
const float FOCAL = ${FOCAL.toFixed(2)};
const float RANGE = ${SDF_RANGE.toFixed(3)};
const float OUTLINE = ${(SILHOUETTE_HALF + SDF_RANGE).toFixed(3)};  // half the side a layer covers
const float BOUND = ${BOUND.toFixed(2)};  // every shape fits inside a sphere of this radius
// Shadow and surface distances were tuned at the home page's scale; a smaller scene shrinks them.
#define UNIT (uScale / 0.86)
// Ghosts: same-size copies that trail off to the right and back.
const vec3 ECHO_OFFSET[3] = vec3[3](vec3(0.0), vec3(0.26, 0.0, -0.4), vec3(0.52, 0.0, -0.8));

// ---- helpers for the compiled shapes ----

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdBoxFrame(vec3 p, vec3 b, float e) {
  p = abs(p) - b;
  vec3 q = abs(p + e) - e;
  return min(min(
    length(max(vec3(p.x, q.y, q.z), 0.0)) + min(max(p.x, max(q.y, q.z)), 0.0),
    length(max(vec3(q.x, p.y, q.z), 0.0)) + min(max(q.x, max(p.y, q.z)), 0.0)),
    length(max(vec3(q.x, q.y, p.z), 0.0)) + min(max(q.x, max(q.y, p.z)), 0.0));
}

// Upright cone with a flat top: half height h, radius r1 at the base and r2 at the top.
// With r1 == r2 it is a cylinder.
float sdCappedCone(vec3 p, float h, float r1, float r2) {
  vec2 q = vec2(length(p.xz), p.y);
  vec2 k1 = vec2(r2, h);
  vec2 k2 = vec2(r2 - r1, 2.0 * h);
  vec2 ca = vec2(q.x - min(q.x, q.y < 0.0 ? r1 : r2), abs(q.y) - h);
  vec2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / dot(k2, k2), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb)));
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

/** Distance to the outline in one layer of the distance texture. */
float sd2d(vec2 p, float layer) {
  float outside = length(max(abs(p) - OUTLINE, 0.0));
  if (outside > 0.0) return outside + RANGE;
  return (texture(uSdf, vec3(p / (2.0 * OUTLINE) + 0.5, layer)).r * 2.0 - 1.0) * RANGE;
}

/** Smooth minimum: like min(a, b), but the two surfaces melt together over k. */
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

vec2 rot2(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

// ---- shapes, compiled from data (upright and facing the camera; each shape's view turns it) ----

${sceneGlsl}

// ---- scene ----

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

float map(vec3 p, out int id) {
  float d = instanceSd(p, 0);
  id = 0;
  if (uEcho > 0.0) {
    float d1 = instanceSd(p, 1);
    if (d1 < d) { d = d1; id = 1; }
    float d2 = instanceSd(p, 2);
    if (d2 < d) { d = d2; id = 2; }
  }
  return d;
}

/** How much of the key light reaches p: 1 in the open, 0 behind another part of the shape. */
float keyShadow(vec3 p, vec3 n) {
  float lit = 1.0;
  float t = 0.04 * UNIT;
  vec3 origin = p + n * 0.012 * UNIT;
  for (int i = 0; i < 18; i++) {
    float d = instanceSd(origin + uKeyDir * t, 0);
    lit = min(lit, 9.0 * d / t);
    t += clamp(d, 0.025 * UNIT, 0.22 * UNIT);
    if (lit < 0.02 || t > 2.6 * UNIT) break;
  }
  return clamp(lit, 0.0, 1.0);
}

/** Darkens creases, where nearby surface blocks the surrounding light. */
float occlusion(vec3 p, vec3 n) {
  float open = 1.0;
  for (int i = 1; i <= 3; i++) {
    float h = 0.05 * float(i) * UNIT;
    open -= (h - instanceSd(p + n * h, 0)) * 1.3 / (float(i) * UNIT);
  }
  return clamp(open, 0.0, 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0 - uOffset;
  vec3 rd = normalize(vec3(ndc.x * uAspect / FOCAL, ndc.y / FOCAL, -1.0));
  vec3 ro = vec3(0.0, 0.0, CAMERA);
  // A blend of two distance fields is not an exact distance, so step shorter while morphing.
  float stride = uMorph < 1.0 ? 0.8 : 1.0;
  float t = 0.5;
  int id = 0;
  bool hit = false;
  for (int i = 0; i < 90; i++) {
    float d = map(ro + rd * t, id);
    if (d < 0.002 * UNIT) { hit = true; break; }
    t += d * stride;
    if (t > 9.0) break;
  }
  if (!hit) { color = vec4(0.0); return; }

  vec3 p = ro + rd * t;
  vec2 e = vec2(1.0, -1.0) * 0.004 * UNIT;
  vec3 n = normalize(
    e.xyy * instanceSd(p + e.xyy, id) + e.yyx * instanceSd(p + e.yyx, id) +
    e.yxy * instanceSd(p + e.yxy, id) + e.xxx * instanceSd(p + e.xxx, id)
  );

  float key = max(dot(n, uKeyDir), 0.0);
  // The fill light sits opposite the key, low, so shaded faces keep some shape.
  float fill = max(dot(n, normalize(vec3(-uKeyDir.x, -0.25, 0.6))), 0.0);
  float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.5);
  float spec = pow(max(dot(reflect(-uKeyDir, n), -rd), 0.0), 22.0);

  if (id > 0) {
    float ghost = uLightB.x + uLightA.x * key + uLightA.y * fill;
    color = vec4(0.0, clamp(ghost, 0.0, 1.0) * (id == 1 ? 0.5 : 0.26) * uEcho, 0.0, 1.0);
    return;
  }

  float shade = 1.0;
  float open = 1.0;
  if (uLightB.y > 0.0) {
    shade = mix(1.0, keyShadow(p, n), uLightB.y);
    open = mix(1.0, occlusion(p, n), min(1.0, uLightB.y * 1.5));
  }
  float lit = uLightB.x + uLightA.x * key * shade + uLightA.y * fill + uLightA.z * rim + uLightA.w * spec * shade;
  lit *= open;

  // Shimmer: a band of light that sweeps across the shape.
  vec3 q = transpose(uRot[0]) * p / uScale;
  float band = sin(dot(q.xy, vec2(1.7, 1.1)) * 2.0 - uTime * 1.2);
  lit += uLightB.z * 0.38 * smoothstep(0.8, 1.0, band);

  // Flat: one even tone, with the outline picked out.
  lit = mix(lit, 0.5 + 0.35 * smoothstep(0.35, 0.8, rim), uLightB.w);
  color = vec4(clamp(lit, 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Glow pass
// ---------------------------------------------------------------------------

/**
 * Soft halo under the glyphs, from a blurred read of the shape buffer: a glow from its
 * bright parts on dark themes, an even shadow on light ones.
 */
export const HAZE_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uShape;
uniform vec2 uTexel;
uniform vec3 uColor;
uniform float uStrength;
uniform float uEven;   // 1 = every part of the shape counts the same (a soft shadow)
out vec4 color;

void main() {
  float a = 0.0;
  for (int x = -2; x <= 2; x++)
    for (int y = -2; y <= 2; y++) {
      float level = texture(uShape, vUv + vec2(x, y) * uTexel * 2.5).r;
      a += mix(level * level * 1.4, step(0.02, level), uEven);
    }
  a = a / 25.0 * uStrength;
  color = vec4(uColor * a, a);
}
`;

// ---------------------------------------------------------------------------
// Glyph pass
// ---------------------------------------------------------------------------

/**
 * Hex grid of glyphs that reads the shape buffer. Each cell falls into one of three tones
 * (shade, mid, highlight), each with its own colour and glyph pool. Adds the reflection
 * under the shape, soft twinkle, cursor sparkle, click ripple and scroll rain. At page
 * load the cells surface a few at a time, from the glass floor upwards.
 */
export const GLYPH_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uShape;
uniform sampler2D uGlyphs;
uniform vec2 uResolution;
uniform float uCell;
uniform float uTime;
uniform float uIntro;                  // 0..1 as the shape surfaces at page load
uniform float uHeight;                 // height of a full-size shape on screen (pixels)
uniform vec4 uTune;                    // contrast, sharpness, twinkle, rain (see src/data/scene.ts)
uniform float uProgress;
uniform vec2 uMouse;
uniform vec3 uTrail[${TRAIL_POINTS}];  // x, y, age in seconds (negative = unused)
uniform vec3 uRipple;
uniform float uPulse;                  // 0..1..0 across a morph
uniform vec3 uTone[3];                 // shade, mid, highlight
uniform vec2 uSplit;                   // brightness where shade ends, and where highlight starts
uniform vec3 uGhost;                   // colour of the ghost copies
uniform vec3 uFloor;                   // glass floor: y (pixels), reflection strength, how far it reaches (pixels)
uniform float uMotion;
out vec4 color;

const float GLYPHS = ${GLYPHS.length.toFixed(1)};
const float ROW = 0.8660254;           // row height of a hex grid, in cells
const float FILL = 0.9;                // share of a cell a glyph covers
const float POOL[12] = float[12](
  ${pool("*", "+", "*", "ring")},       // shade
  ${pool("<", ">", "hex", "*")},      // mid
  ${pool("hex", "#", "hex", "*")}        // highlight
);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 frag = vUv * uResolution;
  float rowHeight = uCell * ROW;
  float row = floor(frag.y / rowHeight);
  float shift = mod(row, 2.0) * 0.5 * uCell;
  float column = floor((frag.x + shift) / uCell);
  vec2 cell = vec2(column, row);
  vec2 center = vec2((column + 0.5) * uCell - shift, (row + 0.5) * rowHeight);
  vec2 local = (frag - center) / uCell;

  // Scroll: every column falls at its own speed, like digital rain.
  float speed = 0.5 + hash(vec2(column, 3.7)) * 1.7;
  float fall = uProgress * uProgress * speed * uResolution.y * uTune.w;
  vec2 at = center + vec2(0.0, fall);
  vec4 shape = texture(uShape, at / uResolution);

  float tick = floor(uTime * 14.0);
  float noise = hash(cell * 0.731 + fract(tick * 0.1234) * 97.0);
  float seed = hash(cell + 5.3);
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

  // Twinkle: now and then a cell swells to the highlight tone and settles back.
  float beat = uTime * 0.55 + seed * 9.0;
  float twinkle = pow(max(0.0, sin(fract(beat) * 3.14159)), 3.0) * uMotion;
  twinkle *= step(1.0 - 0.1 * uTune.z, hash(cell + floor(beat) * 0.37));

  // Intro: each cell surfaces at its own moment, low ones first; the reflection comes last.
  float rise = clamp((at.y - uFloor.x) / uHeight, 0.0, 1.0);
  float appear = at.y < uFloor.x ? 0.7 + 0.2 * seed : mix(seed, rise, 0.55) * 0.7;
  float shown = smoothstep(appear, appear + 0.08, uIntro);

  float tone;      // 0 shade, 1 mid, 2 highlight
  float alpha;
  vec3 tint;
  bool scramble = false;

  if (shape.r > 0.02) {
    // The shape itself. A little per-cell dither keeps the borders between tones organic.
    float level = shape.r;
    if (uTune.y > 0.0) {
      // Sharpness: push the cell away from the average of its neighbours on the shape, so
      // the step in tone where two faces meet is crisp. Neighbours off the shape do not count.
      vec2 uv = at / uResolution;
      vec2 dx = vec2(uCell, 0.0) / uResolution;
      vec2 dy = vec2(0.0, rowHeight) / uResolution;
      vec4 around = vec4(
        texture(uShape, uv + dx).r, texture(uShape, uv - dx).r,
        texture(uShape, uv + dy).r, texture(uShape, uv - dy).r
      );
      around = mix(vec4(level), around, step(0.02, around));
      level += (level - dot(around, vec4(0.25))) * uTune.y;
    }
    // Contrast: spread the levels around the middle of the mid tone.
    float middle = (uSplit.x + uSplit.y) * 0.5;
    level = middle + (level - middle) * uTune.x + (seed - 0.5) * 0.05;
    level += near * 0.12 + trail * 0.4 + ripple * 0.5 + sparkle * 0.4 + twinkle * 0.55;
    scramble = step(1.0 - uPulse * 0.55, hash(cell * 1.31 + tick * 0.37)) > 0.5;
    if (scramble) level += 0.22;
    tone = level < uSplit.x ? 0.0 : level < uSplit.y ? 1.0 : 2.0;
    tint = uTone[int(tone)];
    // Within a tone, brighter parts are slightly more solid.
    alpha = mix(0.82, 1.0, smoothstep(0.1, 0.9, level)) * shown;
    scramble = scramble || sparkle > 0.5;
  } else if (shape.g > 0.02) {
    // Ghost copies.
    tone = 0.0;
    tint = uGhost;
    alpha = clamp(shape.g * 1.5, 0.0, 0.5) * (0.7 + 0.3 * seed) * shown;
  } else {
    // Empty space: the reflection on the glass floor, or dust from the cursor and ripples.
    float mirror = 0.0;
    float below = uFloor.x - at.y;
    if (uFloor.y > 0.0 && below > 0.0) {
      mirror = texture(uShape, vec2(at.x, uFloor.x + below) / uResolution).r;
      mirror *= uFloor.y * (1.0 - smoothstep(0.0, uFloor.z, below));
      mirror *= 0.75 + 0.25 * sin(center.x / uCell * 0.9 + uTime * 0.8); // the glass is not quite still
    }
    float dust = sparkle * (0.25 + 0.75 * trail) + ripple * 0.32 * step(0.5, hash(cell + 11.0));
    if (mirror > dust) {
      tone = mirror > 0.34 ? 1.0 : 0.0;
      tint = uTone[int(tone)];
      alpha = clamp(mirror * 1.1, 0.0, 0.62) * shown;
    } else {
      tone = 2.0;
      tint = uTone[2];
      alpha = dust;
      scramble = true;
    }
  }
  alpha *= 1.0 - smoothstep(0.3, 0.7, uProgress);
  if (alpha < 0.035) discard;

  // Each cell keeps one glyph from its tone's pool. Just after it surfaces, and during a
  // morph or a sparkle, it flicks through the pool instead.
  bool settled = uIntro >= 1.0 || uIntro > appear + 0.2;
  float pick = settled && !scramble ? hash(cell + 2.1) : noise;
  float glyph = POOL[int(tone) * 4 + int(pick * 3.999)];

  vec2 g = local / FILL + 0.5;
  if (any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(1.0)))) discard;
  // Explicit mip level: implicit derivatives are unreliable after discard.
  float lod = max(0.0, log2(96.0 / (uCell * FILL)));
  float ink = textureLod(uGlyphs, vec2((glyph + g.x) / GLYPHS, 1.0 - g.y), lod).a;
  if (ink < 0.05) discard;

  alpha *= ink;
  color = vec4(tint * alpha, alpha);
}
`;
