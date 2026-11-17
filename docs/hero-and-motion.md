# Hero and motion

How the WebGL hero, the particle background and the page animations work, and the settings worth tuning.

## The WebGL hero

The hero draws a lit 3D object through a hex grid of glyphs, in three tones: shade, mid and highlight.
It is raw WebGL2 with no libraries, in two files:

- `src/scripts/signal-field.shaders.ts`: the shapes, the glyph list and the GLSL.
- `src/scripts/signal-field.ts`: the runtime (`mountSignalField`), the four looks (`STYLES`) and the theme colours.

The canvas is fixed behind the page (`.signal-field` in `src/layouts/Base.astro`), and `src/components/Hero.astro` starts it once the browser is idle after first paint.

### Shapes

The object cycles through seven shapes (`SHAPES`):

| Shape                         | Label         | Shader function | Resting view    |
| ----------------------------- | ------------- | --------------- | --------------- |
| The "A" mark                  | `<A />`       | `sdMark`        | Turned a little |
| Code brackets `</>`           | `web apps`    | `sdBrackets`    | Turned a little |
| Three slabs                   | `full stack`  | `sdStack`       | Isometric       |
| Three stacked discs           | `petabytes`   | `sdStore`       | From above      |
| The frame of a cube           | `dev tooling` | `sdFrame`       | Isometric       |
| A hub with six nodes circling | `AI agents`   | `sdAgents`      | From above      |
| Four rising bars              | `performance` | `sdBars`        | Three-quarter   |

A click anywhere in the hero (outside links, buttons and the settings panel) morphs to the next shape and sends a ripple from the click.
Left alone, the scene moves on by itself every 9 seconds (`AUTO_MS`).
The small cue under the scene (`.morph-cue` in `Hero.astro`) names the current shape and is a real button, so the morph also works from the keyboard.

To add a shape: write its distance function in `SHAPE_FRAGMENT` (upright, facing the camera, inside the bounding sphere `BOUND`), add a case to `shapeSd`, and add an entry to `SHAPES` with a label and a resting `view` (pitch and yaw).

### Looks

The theme panel offers four looks under "Hero animation" (`HERO_STYLES` in `src/lib/heroStyle.ts`), remembered per browser.
Each is a preset in `STYLES` in `signal-field.ts`:

| Look  | What it does                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------- |
| Shine | The default. Soft key and fill lights, light self-shadowing, and a band of light that sweeps across.                |
| Matte | The same lighting without the sweep and with almost no gloss.                                                       |
| Depth | One hard light from the side, full self-shadowing, a stronger reflection, and the light follows the cursor further. |
| Flat  | No lighting: one even tone with a brighter outline. No ghosts or reflection.                                        |

A preset sets the strength of each light term (`lights`), `shadow`, `shimmer`, `flat`, where the key light rests (`rest`), how far it follows the cursor (`follow`), and whether ghosts, the reflection and the glow are on.

### How a frame is drawn

1. **Shape pass.**
   The current shape is raymarched into a small offscreen buffer (a third of the screen resolution, a quarter on phones).
   While morphing, the distance fields and resting views of the old and new shape are blended, so one melts into the other.
   Lighting is a key light that follows the cursor (`keyDirection`), a fill light opposite it, a rim, a specular highlight, soft self-shadows (`keyShadow`) and crease darkening (`occlusion`).
   Two dim "ghost" copies trail off to the right, lagging behind the pointer.
2. **Halo pass.**
   A blurred read of that buffer: a glow from the bright parts on dark themes, a soft shadow on light ones so the shape lifts off the page.
3. **Glyph pass.**
   Each grid cell reads the buffer and falls into one of three tones by brightness (`TONE_SPLIT`).
   A tone has its own colour and its own pool of glyphs (`POOL` in `GLYPH_FRAGMENT`); every cell is filled, so the shape reads as a solid.
   Cells twinkle (now and then one swells to the highlight tone and settles back), sparkle along the cursor's recent path, scramble during a morph, and fall away like rain on scroll.
   Below the shape, a mirrored and faded read of the buffer is its reflection on a glass floor.

The "A" comes from a 2D distance field of the logo, baked once at start-up by `buildDistanceField`; the other shapes are plain maths in the shader.
The glyphs (`GLYPHS`: a hexagon, a ring and `* + < > #`) are drawn once into a texture by `buildGlyphAtlas`.

### Colours

`applyTheme` in `signal-field.ts` derives everything from the theme's three colours (`--signal`, `--bg`, `--text`):

- Dark themes: shade sinks towards the page, mid is the theme colour, highlight burns towards white.
- Light themes: shade is the deepest ink, mid is the theme colour, highlight is a pale tint, so lit faces look lit on paper.
- Shade and highlight get a small hue shift, so the tones do not look like one colour at three opacities.

### Layout by screen width

| Width            | Position                                                                         | Morphing, ghosts, reflection |
| ---------------- | -------------------------------------------------------------------------------- | ---------------------------- |
| Wider than 900px | Right of the hero text                                                           | Yes                          |
| 900px or less    | Behind the hero text, large and partly off the right edge, dimmed to 45% opacity | No, it stays on the mark     |

The position and size come from `offset` and `scale` in `resize()`, which also places the glass floor.
The dimming is the `max-width: 900px` rule on `.signal-field` in `src/layouts/Base.astro`.
`Hero.astro` places its static fallback mark to match.

### Performance and fallbacks

- The loop stops once the hero has scrolled out of view and starts again when it comes back.
  It also pauses while the tab is hidden.
- Each shape is skipped early when a ray is far from its bounding sphere.
- If the first 120 frames average more than 24ms, the ghost copies and self-shadows are dropped.
- With Animations off, the scene renders one still frame of the mark, with no cursor effects and no morphing.
  The canvas hides once the hero scrolls away instead of raining.
- On software renderers (SwiftShader, llvmpipe), where every frame would block the main thread, it always renders the still frame.
- Without WebGL2, `mountSignalField` returns `null` and the static SVG mark in `Hero.astro` stays.
- Start-up runs in small steps with `yieldToMain()` between them, so it does not hurt input responsiveness.

### Settings worth tuning

| Setting                         | Where                     | Effect                                                                  |
| ------------------------------- | ------------------------- | ----------------------------------------------------------------------- |
| `SHAPES`                        | `signal-field.shaders.ts` | The cycle, the cue labels and each shape's resting view                 |
| `GLYPHS`, `POOL`                | `signal-field.shaders.ts` | Which glyphs exist, and which each tone uses                            |
| `TRAIL_POINTS`, `TRAIL_SECONDS` | `signal-field.shaders.ts` | How long and how lasting the cursor sparkle is                          |
| `STYLES`                        | `signal-field.ts`         | The lighting and features of each look                                  |
| `TONE_SPLIT`                    | `signal-field.ts`         | Where shade ends and highlight starts                                   |
| `MORPH_MS`, `AUTO_MS`           | `signal-field.ts`         | Morph duration, and the rest before the next shape                      |
| `offset`, `scale`, `cell`       | `resize()`                | Where the scene sits, its size, and the grid size (12px, 9px on phones) |
| `rotations()`                   | `mountSignalField`        | Idle sway, and how far the shape leans towards the pointer              |
| Tone colours                    | `applyTheme()`            | How shade, mid and highlight derive from the theme                      |

## The particle background

`src/scripts/particles.ts` ports v1's tsparticles setup: small stars drifting right, plus a faint group of tech logos (from `techLogoFiles`) drifting a little faster.
Colours follow the theme, phones get fewer particles, and with Animations off the particles freeze in place.
`src/components/Background.astro` mounts it on every page.

## Page animations

All of these run only when `<html data-motion="on">`:

- Scroll reveals and parallax: CSS scroll-driven animations on `[data-reveal]` and `[data-parallax]` (`src/styles/global.css`).
- The two marquee rows (`src/components/Marquee.astro`), which pause on hover.
- The waving hand and the scroll cue in the hero.
- The envelope's gentle shake until it is first opened.

## The Animations switch

The palette button (`src/components/ThemePanel.astro`) has an Animations switch, next to the themes and the hero looks.
Until a visitor uses it, motion follows their operating system's reduced-motion setting.
Their choice is stored in `localStorage` under `motion`.

`src/lib/motion.ts` is the single source of that state:

```ts
import { isMotionOn, onMotionChange } from "@/lib/motion";

if (isMotionOn()) startSomething();
onMotionChange((on) => (on ? startSomething() : stopSomething()));
```

When adding a new animation, gate CSS on `:root[data-motion="on"]` (or `:global(html[data-motion="on"])` inside a component) and JavaScript on `isMotionOn()`, and make sure the motion-off state still looks finished.
