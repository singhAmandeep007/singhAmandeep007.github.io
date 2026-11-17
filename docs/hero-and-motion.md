# Hero and motion

How the WebGL hero, the particle background and the page animations work, and the settings worth tuning.

## The WebGL hero

`src/scripts/signal-field.ts` draws a lit 3D object through a grid of code glyphs (`· : - = + < > / * { } #`).
It is raw WebGL2 with no libraries.
The canvas is fixed behind the page (`.signal-field` in `src/layouts/Base.astro`), and `src/components/Hero.astro` starts it with `mountSignalField` once the browser is idle after first paint.

### Shapes

The object cycles through four shapes that spell out the headline ("I build web apps that move petabytes, and AI agents that help run them"):

| Shape                          | Label       | Shader function |
| ------------------------------ | ----------- | --------------- |
| The "A" mark                   | `<A />`     | `sdMark`        |
| Code brackets `</>`            | `web apps`  | `sdBrackets`    |
| Three stacked discs            | `petabytes` | `sdStore`       |
| A hub with five nodes in orbit | `AI agents` | `sdAgents`      |

A click anywhere in the hero (outside links and buttons) morphs to the next shape and sends a ripple from the click.
Left alone, the scene moves on by itself every 9 seconds (`AUTO_MS`).
The small cue under the scene (`.morph-cue` in `Hero.astro`) names the current shape and is a real button, so the morph also works from the keyboard.

To add a shape: write its distance function in `SHAPE_FRAGMENT`, add a case to `shapeSd`, and add an entry to `SHAPES`.
Keep it inside the bounding sphere (`BOUND`).

### How a frame is drawn

1. **Shape pass.**
   The current shape is raymarched into a small offscreen buffer (a third of the screen resolution, a quarter on phones).
   While morphing, the distance fields of the old and new shape are blended, so one melts into the other.
   The light direction follows the cursor (`lightDirection`), so highlights sweep across the shape as the pointer moves.
   Two dim "ghost" copies trail off to the right, lagging behind the pointer.
2. **Haze pass** (dark themes only): a soft glow around the shape.
3. **Glyph pass.**
   Each grid cell reads the shape buffer and picks a denser glyph where the shape is brighter.
   Shaded sides sit below the theme colour and highlights burn towards white.
   Glyphs sparkle along the cursor's recent path (the last 12 positions, fading over 0.9 seconds), a share of the cells scramble during a morph, and on scroll the columns fall away like digital rain.

The "A" comes from a 2D distance field of the logo, baked once at start-up by `buildDistanceField`; the other shapes are plain maths in the shader.

### Layout by screen width

| Width            | Position                                                                         | Morphing                 |
| ---------------- | -------------------------------------------------------------------------------- | ------------------------ |
| Wider than 900px | Right of the hero text                                                           | Yes                      |
| 900px or less    | Behind the hero text, large and partly off the right edge, dimmed to 55% opacity | No, it stays on the mark |

The position and size come from `view.offset` and `view.scale` in `resize()`.
The dimming is the `max-width: 900px` rule on `.signal-field` in `src/layouts/Base.astro`.
`Hero.astro` places its static fallback mark to match.

### Performance and fallbacks

- The loop stops once the hero has scrolled out of view and starts again when it comes back.
  It also pauses while the tab is hidden.
- Each shape is skipped early when a ray is far from its bounding sphere.
- If the first 120 frames average more than 24ms, the ghost copies are dropped.
- With Animations off, the scene renders one still frame of the mark, with no cursor effects and no morphing.
  The canvas hides once the hero scrolls away instead of raining.
- On software renderers (SwiftShader, llvmpipe), where every frame would block the main thread, it always renders the still frame.
- Without WebGL2, `mountSignalField` returns `null` and the static SVG mark in `Hero.astro` stays.
- Start-up runs in small steps with `yieldToMain()` between them, so it does not hurt input responsiveness.

### Settings worth tuning

| Setting                           | Where                    | Effect                                                       |
| --------------------------------- | ------------------------ | ------------------------------------------------------------ |
| `SHAPES`                          | top of `signal-field.ts` | The cycle and the labels shown in the cue                    |
| `MORPH_MS`, `AUTO_MS`             | top of `signal-field.ts` | Morph duration, and the rest before the next shape           |
| `TRAIL_POINTS`, `TRAIL_SECONDS`   | top of `signal-field.ts` | How long and how lasting the cursor sparkle is               |
| `GLYPHS`                          | top of `signal-field.ts` | Glyphs from faint to dense                                   |
| `view.offset`, `view.scale`       | `resize()`               | Where the scene sits and how big it is                       |
| `cell`                            | `resize()`               | Glyph grid size (12px, 9px on phones)                        |
| `rotations()`, `lightDirection()` | `mountSignalField`       | How far the shape turns and the light moves with the pointer |
| Theme colours                     | `applyTheme()`           | Reads `--signal` and `--text` from CSS                       |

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

The palette button (`src/components/ThemePanel.astro`) has an Animations switch.
Until a visitor uses it, motion follows their operating system's reduced-motion setting.
Their choice is stored in `localStorage` under `motion`.

`src/lib/motion.ts` is the single source of that state:

```ts
import { isMotionOn, onMotionChange } from "@/lib/motion";

if (isMotionOn()) startSomething();
onMotionChange((on) => (on ? startSomething() : stopSomething()));
```

When adding a new animation, gate CSS on `:root[data-motion="on"]` (or `:global(html[data-motion="on"])` inside a component) and JavaScript on `isMotionOn()`, and make sure the motion-off state still looks finished.
