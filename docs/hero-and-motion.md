# Hero and motion

How the WebGL scene, the particle background and the page animations work, and the settings worth tuning.

## The WebGL scene

The scene draws a lit 3D object through a hex grid of glyphs, in three tones: shade, mid and highlight.
The home page hero cycles through twelve moments, each a shape with its own headline; a project page shows its own shape beside the title.
It is raw WebGL2 with no libraries:

- `src/scripts/signal-field.shaders.ts`: the glyph list and the GLSL (`shapeFragment`, `GLYPH_FRAGMENT`).
- `src/scripts/signal-field.ts`: the runtime (`mountSignalField`), the four looks (`STYLES`) and the theme colours.
- `src/scripts/silhouette.ts`: bakes SVG, logo and text outlines into distance textures (`bakeSilhouettes`).
- `src/scripts/scene.ts`: starts the scene on a page (`startScene`).

The shapes themselves are data, compiled to GLSL when the site builds.
[Shapes](shapes.md) covers the format, the playground and how to add one.

The canvas is fixed behind the page (`.signal-field` in `src/layouts/Base.astro`), and the page starts it once the browser is idle after first paint: `src/components/Hero.astro` on the home page, `src/components/SceneAnchor.astro` on detail pages.

### Shapes

The home page's shapes, their order and the headline for each come from `src/content/hero.md` (see [Managing content](content.md#home-page-hero)).
The named shapes it uses are in `src/data/shapes.ts`:

| Shape                         | Label               | Name in `shapes` | Resting view    |
| ----------------------------- | ------------------- | ---------------- | --------------- |
| The "A" mark                  | `<A />`             | `mark`           | Turned a little |
| Code brackets `</>`           | `web apps`          | `brackets`       | Turned a little |
| Three slabs                   | `full stack`        | `stack`          | Isometric       |
| Three stacked discs           | `petabytes`         | `store`          | From above      |
| The frame of a cube           | `dev tooling`       | `frame`          | Isometric       |
| A hub with six nodes circling | `AI agents`         | `agents`         | From above      |
| Four rising bars              | `performance`       | `bars`           | Three-quarter   |
| A line chart                  | `visualizations`    | `chart`          | Turned a little |
| A turning gear                | `automation`        | `gear`           | Turned a little |
| A padlock                     | `security`          | `padlock`        | Turned a little |
| Three linked rings            | `collaboration`     | `rings`          | Turned a little |
| A rocket                      | `end to end`        | `rocket`         | Three-quarter   |
| A speech bubble               | `knowledge sharing` | `bubble`         | Turned a little |

A click anywhere in the hero (outside links, buttons and the settings panel) morphs to the next shape and sends a ripple from the click.
Left alone, the scene moves on by itself every 9 seconds (`morph.rest` in `src/data/scene.ts`).
The small cue under the scene (`.morph-cue` in `Hero.astro`) names the current shape; it is a label, not a control.

The headline under the name changes with each morph.
All headlines are in the page, stacked in one grid cell, so the hero is as tall as the longest one and never jumps; the active one fades in as the morph starts (`onShape` in `Hero.astro`).
Only the first is exposed to screen readers and search engines.

A page with a single shape (a project) does not morph; a click there only sends the ripple.

### Looks

The theme panel offers four looks under "3D shape" (`HERO_STYLES` in `src/lib/heroStyle.ts`), remembered per browser and used on every page that has a shape.
Each is a preset in `STYLES` in `signal-field.ts`:

| Look  | What it does                                                                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| Shine | Soft key and fill lights, light self-shadowing, and a band of light that sweeps across.                                          |
| Matte | The same lighting without the sweep and with almost no gloss.                                                                    |
| Depth | The default. One hard light from the side, full self-shadowing, a stronger reflection, and the light follows the cursor further. |
| Flat  | No lighting: one even tone with a brighter outline. No ghosts or reflection.                                                     |

A preset sets the strength of each light term (`lights`), `shadow`, `shimmer`, `flat`, where the key light rests (`rest`), how far it follows the cursor (`follow`), and whether ghosts, the reflection and the glow are on.

### How a frame is drawn

1. **Shape pass.**
   The current shape is raymarched into a small offscreen buffer (a third of the screen resolution, half for the smaller staged and detail-page scenes).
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

The "A" and the brackets are SVG outlines, baked into distance textures at start-up by `bakeSilhouettes` and extruded in the shader; the other hero shapes are solids, compiled to plain maths.
The glass floor sits just under each shape's lowest point, and moves with it during a morph.
The glyphs (`GLYPHS`: a hexagon, a ring and `* + < > #`) are drawn once into a texture by `buildGlyphAtlas`.

### Colours

`applyTheme` in `signal-field.ts` derives everything from the theme's three colours (`--signal`, `--bg`, `--text`):

- Dark themes: shade sinks towards the page, mid is the theme colour, highlight burns towards white.
- Light themes: shade is the deepest ink, mid is the theme colour, highlight is a pale tint, so lit faces look lit on paper.
- Shade and highlight get a small hue shift, so the tones do not look like one colour at three opacities.

### Layout

On the home page:

| Width            | Position                                                     | Morphing | Ghosts | Reflection |
| ---------------- | ------------------------------------------------------------ | -------- | ------ | ---------- |
| Wider than 900px | Right of the hero text                                       | Yes      | Yes    | Yes        |
| 900px or less    | On a stage under the headline, with the shape's name beneath | Yes      | No     | Yes        |

On wide screens the position and size come from `offset` and `scale` in `resize()`.
On narrow screens `Hero.astro` passes its `.stage` element as the `stage` option, and the shape is fitted to it: centred 40% of the way down (`STAGE_CENTER`) and filling 80% of its shorter side (`STAGE_FILL`), with the rest below for the reflection.
So each headline sits right above its shape, and a tap on the stage morphs to the next one; taps on the text around it do not.
The hero text does not drift with the parallax there, so it stays aligned with the stage.

Morphs start on a `click`, not a `pointerdown`, because on touch screens a pointerdown also starts every scroll.

On a project page the scene is fitted to an element instead: `mountSignalField` takes an `anchor`, centres the shape on it and sizes it to the anchor's shorter side (`ANCHOR_FILL`).
`src/components/SceneAnchor.astro` is that element.
It is as tall as the title block and sits at its right on wide screens, where `src/layouts/Page.astro` keeps the title and lede clear of it; on narrow screens it sits behind the title, dimmed like the home page.
An anchored scene has a finer glyph grid (9px) and no ghost copies.

### Scrolling

By default the canvas belongs to the top of the page (`.in-page` in `Base.astro`): the shape stays whole where it is and scrolls away with the text.
`scroll.mode` in `src/data/scene.ts` can instead keep the canvas on screen while the shape falls apart, column by column ("rain"), or fades out ("fade"), over `scroll.distance`.

### Start-up

The scene must never slow the page down or flash something that then changes.

1. `startScene` (`src/scripts/scene.ts`) waits for `whenSettled` (`src/lib/settled.ts`): the page has loaded, painted twice, and the browser is idle.
   Starting WebGL earlier makes the graphics process compile shaders while it should be painting the page.
2. The three shader programs compile at the same time, off the main thread where the browser supports `KHR_parallel_shader_compile` (`link` in `signal-field.ts`).
   No program is asked for its status until every program in flight reports done, because any other question to the GPU waits for all queued work.
3. Outlines are baked and the glyph atlas is drawn while the shaders compile, yielding to the browser between outlines.
4. Nothing is drawn until all of that is ready.
   Then the shape surfaces cell by cell, from the glass floor upwards, with the reflection last (`uIntro` in `GLYPH_FRAGMENT`, length `intro` in `src/data/scene.ts`).
   The glow grows with it.
5. Ghost copies start hidden and fade in only once frames are known to be smooth (below).

If the scene cannot start, there is no fallback image: the hero's text stands on its own.

### Performance and fallbacks

- The loop stops once the hero has scrolled out of view and starts again when it comes back.
  It also pauses while the tab is hidden.
- Each shape is skipped early when a ray is far from its bounding sphere.
- Frame times are averaged in windows of 45 frames (`PACE_FRAMES`).
  After the first smooth window the ghost copies fade in; after two slow windows in a row (over `SLOW_FRAME_MS`) ghosts and self-shadows fade out, and stay off for the rest of the browser session.
- With Animations off (the default when the device asks for reduced motion), there is no frame loop, cursor effect or morph.
  The scene draws one still frame per shape and steps to the next on a tap or after the rest period (`scheduleStill` in `signal-field.ts`), so the headline still follows; the timer only runs while the hero is on screen.
  The still frame always belongs to the top of the page, so it scrolls away with it.
- On software renderers (SwiftShader, llvmpipe), where every frame would block the main thread, it always works this way.
- Without WebGL2, `mountSignalField` returns `null` and the page has no scene.

Raw WebGL2 is deliberate.
The runtime is 28 KB (about 10 KB gzipped) and loads only after the page has painted; three.js or a similar library would add 150 KB or more for a full-screen triangle and three shaders.

### Settings

The main numbers live in one file, `src/data/scene.ts`.
Change a value, save, and the dev server reloads.

| Setting                          | Effect                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `size.home`, `size.page`         | Size of the shape on the home page, and beside a detail page's title                               |
| `cell`                           | Glyph size in CSS pixels on the home page, detail pages and phones                                 |
| `follow.turn`                    | How far the shape turns towards the cursor; it always turns about its own centre                   |
| `follow.speed`                   | How quickly it catches up with the cursor                                                          |
| `follow.light`                   | How far the light moves with the cursor                                                            |
| `sway`                           | The slow side-to-side turn when nothing else moves the shape                                       |
| `glass.reflection`               | Strength of the reflection on the glass floor                                                      |
| `glass.depth`                    | How far down the reflection reaches                                                                |
| `contrast`                       | Spread between shade and highlight                                                                 |
| `sharpness`                      | Tighter corners on every shape (compile time) and a crisper step in tone where faces meet (shader) |
| `glow`                           | The light around the shape on dark themes, the soft shadow under it on light ones                  |
| `twinkle`                        | How often a cell flashes to the highlight tone                                                     |
| `scroll.mode`, `scroll.distance` | Stay in the page and scroll away (default), or fall apart ("rain") or fade on scroll               |
| `morph.duration`, `morph.rest`   | How long a morph takes, and how long a shape rests before the next                                 |
| `intro`                          | How long the shape takes to surface at page load                                                   |

Deeper settings, for when the file above is not enough:

| Setting                         | Where                     | Effect                                                                  |
| ------------------------------- | ------------------------- | ----------------------------------------------------------------------- |
| `src/content/hero.md`           | content                   | The home page cycle and its headlines                                   |
| `shapes`                        | `src/data/shapes.ts`      | The named shapes, their cue labels and resting views                    |
| `STYLES`                        | `signal-field.ts`         | The lighting and features of each look                                  |
| `TONE_SPLIT`                    | `signal-field.ts`         | Where shade ends and highlight starts                                   |
| `ANCHOR_FILL`, `FLOOR_GAP`      | `signal-field.ts`         | How much of its anchor a shape fills, and the gap above the glass floor |
| `GLYPHS`, `POOL`                | `signal-field.shaders.ts` | Which glyphs exist, and which each tone uses                            |
| `TRAIL_POINTS`, `TRAIL_SECONDS` | `signal-field.shaders.ts` | How long and how lasting the cursor sparkle is                          |
| Tone colours                    | `applyTheme()`            | How shade, mid and highlight derive from the theme                      |

## The particle background

`src/scripts/particles.ts` ports v1's tsparticles setup: small stars drifting right, plus a faint group of tech logos (from `techLogoFiles`) drifting a little faster.
Colours follow the theme, phones get fewer particles, and with Animations off the particles freeze in place.
Like the scene, it starts only once the page has settled (`whenSettled`).
`src/components/Background.astro` mounts it on every page.

## Page animations

All of these run only when `<html data-motion="on">`:

- Scroll reveals and parallax: CSS scroll-driven animations on `[data-reveal]` and `[data-parallax]` (`src/styles/global.css`).
- The two marquee rows (`src/components/Marquee.astro`), which pause on hover.
- The waving hand and the scroll cue in the hero.
- The envelope's gentle shake until it is first opened.

## The Animations switch

The palette button (`src/components/ThemePanel.astro`) has an Animations switch, next to the themes and the looks of the 3D shape.
Until a visitor uses it, motion follows their operating system's reduced-motion setting.
Their choice is stored in `localStorage` under `motion`.

`src/lib/motion.ts` is the single source of that state:

```ts
import { isMotionOn, onMotionChange } from "@/lib/motion";

if (isMotionOn()) startSomething();
onMotionChange((on) => (on ? startSomething() : stopSomething()));
```

When adding a new animation, gate CSS on `:root[data-motion="on"]` (or `:global(html[data-motion="on"])` inside a component) and JavaScript on `isMotionOn()`, and make sure the motion-off state still looks finished.
