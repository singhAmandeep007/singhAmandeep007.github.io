# Shapes

How to make a 3D shape for the glyph scene, and put it on the home page, a project or a case study.

A shape is data, not shader code.
You describe it as a short list of parts, and the site compiles that into the scene.
There are three ways to describe a part, from easiest to most flexible: an outline (an SVG, a tech logo or text), simple solids, or raw GLSL.

## The quick way

1. Run `npm run dev` and open `http://localhost:4321/dev/shapes`.
   This is the shape playground; it only exists in development.
2. Pick a shape under "Start from", or write your own in the editor.
   The preview updates as you type, and the status line tells you what is wrong when something is.
3. Use the palette button to check it in a light and a dark theme, in each look, and with Animations off.
4. Press "Copy for frontmatter" and paste the result into the `index.md` of a project or case study.

The shape appears beside the title of that entry's page.

## Letting an LLM write it

In the playground, type what you want under "Describe the shape" and press "Copy prompt".
Paste the prompt into any LLM, then paste the YAML it returns into the editor.
The prompt is `docs/shape-prompt.md`: it holds the whole format, the limits and three examples, so the model needs nothing else.

Treat the result as a first draft and adjust it in the playground.
Models are good at the structure and weaker at proportions.

## Where shapes live

| Where                                              | What it is for                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| `shape:` in `src/content/projects/<slug>/index.md` | The shape on that project's page                                          |
| `shape:` in `src/content/work/<slug>/index.md`     | The shape on that case study's page                                       |
| `shapes` in `src/data/shapes.ts`                   | Named shapes that any entry can reuse                                     |
| `moments` in `src/content/hero.md`                 | The shapes the home page cycles through, in order, each with its headline |

In frontmatter, `shape` is either the name of a shape from `src/data/shapes.ts` or a shape written out:

```yaml
# A named shape.
shape: agents
```

```yaml
# A shape written out.
shape:
  view: iso
  parts:
    - { frame: [1.1, 1.1, 1.1], bar: 0.1, round: 0.01 }
    - { box: [0.5, 0.5, 0.5], round: 0.04 }
```

An entry without `shape` simply has no shape on its page.

To add a shape to the home page, add a moment to `src/content/hero.md` with the shape (by name, or written out) and its headline.
The shape's `label`, or the moment's own `label`, is the text shown under the scene.

## The format

A shape has an optional `label`, an optional `view` and a list of `parts`.
The schema is `shapeSchema` in `src/lib/shapes/schema.ts`.

### Space and units

- x is right, y is up, z points at the viewer.
- The origin is the centre of the shape.
- Keep parts within about 0.8 of the origin; the "A" mark is 1.6 tall.
- Angles are in degrees.

### View

`view` is how the shape rests: a name, or `[pitch, yaw]` in degrees.

| View      | Looks like                                   | Good for              |
| --------- | -------------------------------------------- | --------------------- |
| `front`   | Facing you, turned a little (the default)    | Flat, extruded shapes |
| `iso`     | A corner towards you, seen from above        | Boxy shapes           |
| `above`   | Straight on, seen from above                 | Stacks and rings      |
| `quarter` | Turned to the side, seen a little from above | Rows of things        |

On top of the resting view the scene sways gently and leans towards the cursor.

### Outlines: SVG, logo, text

An outline is a flat silhouette pushed into depth.
This is how the "A" mark is made, and it is the easiest way to get a recognisable shape.

```yaml
parts:
  - { svg: ./paw.svg, size: 1.5, depth: 0.34, round: 0.03 }
```

| Key    | Value                                                                                 |
| ------ | ------------------------------------------------------------------------------------- |
| `svg`  | A file next to the entry's `index.md` (`./paw.svg`), or inline markup (`"<svg ...>"`) |
| `logo` | A file name from `public/logos`, without `.svg`, for example `react`                  |
| `text` | Up to 8 characters, for example `MCP`                                                 |

Options: `size` is the longer side of the outline (default 1.6), and `depth` is how thick it is (default 0.38).

For an SVG, everything that is not transparent becomes solid, whatever its colour.
So draw solid shapes on a transparent background and give the file a `viewBox`.
A logo that is a filled square with a letter knocked out in white comes out as a plain square; pick one with a clear silhouette.
Strokes work too, as long as they are thick enough to survive the glyph grid.

### Solids

| Key        | Value                                    | What it is                                                    |
| ---------- | ---------------------------------------- | ------------------------------------------------------------- |
| `box`      | `[width, height, depth]`                 | A box                                                         |
| `sphere`   | `radius`                                 | A sphere                                                      |
| `cylinder` | `[radius, height]`                       | An upright cylinder                                           |
| `cone`     | `[radius, height]`                       | An upright cone; `top: radius` gives it a flat top            |
| `torus`    | `[ring radius, tube radius]`             | A ring lying flat                                             |
| `capsule`  | `{ from: [x,y,z], to: [x,y,z], radius }` | A rod with round ends between two points                      |
| `frame`    | `[width, height, depth]`                 | The twelve edges of a box; `bar` is the edge thickness (0.12) |

### Options for any part

| Option   | Value                                 | What it does                                                     |
| -------- | ------------------------------------- | ---------------------------------------------------------------- |
| `at`     | `[x, y, z]`                           | Moves the part's centre                                          |
| `rotate` | `[x, y, z]`                           | Turns it about x, then y, then z                                 |
| `scale`  | number                                | Scales it uniformly                                              |
| `round`  | 0 to 0.3                              | Rounds its edges; the part keeps its size                        |
| `repeat` | `{ count, step: [x, y, z] }`          | Copies in a row, each moved by `step`                            |
| `repeat` | `{ count, around: y }`                | Copies in a ring about that axis through the origin              |
| `spin`   | `{ axis: y, speed: 20 }`              | Keeps it circling that axis through the origin, degrees a second |
| `op`     | `add` (default), `cut` or `intersect` | How it combines with the parts before it                         |
| `blend`  | 0 to 0.5                              | Melts the join with the parts before it                          |

Parts combine in the order they are listed.
`cut` carves the part out of everything before it, which is how you make holes and notches.
`intersect` keeps only where the part and everything before it overlap.

A part in a ring (`repeat ... around`) needs an `at` away from the axis; otherwise every copy lands on the same spot.
With Animations off, spinning parts hold still at their starting position.

### Raw GLSL

For anything the solids cannot do, a part can be a distance function:

```yaml
parts:
  - { glsl: "return length(p) - 0.55 + 0.06 * sin(p.x * 14.0 + t * 2.0);" }
```

The value is the body of `float f(vec3 p, float t)`: `p` is the point, `t` is time in seconds, and it returns the distance to the surface.
The helpers in `shapeFragment` (`src/scripts/signal-field.shaders.ts`) are available, for example `sdRoundBox` and `smin`.
The compiler cannot measure a raw part, so it assumes a typical size; keep it within 0.8 of the origin yourself.

## Limits

These are checked when the site builds, and live in the playground.
A shape that breaks one fails the build with a message naming the entry.

| Limit                                | Why                                                                   |
| ------------------------------------ | --------------------------------------------------------------------- |
| 12 parts                             | Keeps shapes simple enough to read through the glyph grid             |
| 16 primitives, counting repeats      | Each one is evaluated for every pixel, every frame (`MAX_PRIMITIVES`) |
| Nothing further than 1.2 from centre | The scene skips everything outside that sphere (`BOUND`)              |

## Designing a good shape

- Think app icon, not model: two to six chunky parts read best.
- Details thinner than about 0.08 vanish in the glyph grid.
- Leave gaps of 0.1 or more between parts that should read as separate.
- Rounded edges (`round: 0.02` to `0.05`) catch the light and make solids look finished.
  `sharpness` in `src/data/scene.ts` tightens every `round` (at 1, a part keeps 40% of it), so write the rounding you would want with no sharpening.
- Check the Depth look: its hard light shows whether the shape reads as 3D.
- Check a light theme: there the shape is dark ink on a pale page.

## How it works

1. `compileScene` in `src/lib/shapes/compile.ts` validates each shape, checks the limits, and writes one GLSL distance function per shape.
   It runs at build time, in page frontmatter, so none of it ships to visitors.
2. The layout (`src/layouts/Base.astro`) puts the result in the page as JSON, next to the scene's canvas.
3. In the browser, `startScene` in `src/scripts/scene.ts` reads it and starts the runtime (`mountSignalField` in `src/scripts/signal-field.ts`).
4. Outlines are baked into distance textures by `bakeSilhouettes` in `src/scripts/silhouette.ts`, and the shader extrudes them.
5. The glass floor sits just under each shape's lowest point, which the compiler works out from the parts (outlines are measured after baking).

On a project or case study page, `src/components/SceneAnchor.astro` marks where the shape goes: beside the title on wide screens, behind it and dimmed on narrow ones.
`resolveScene` in `src/lib/portfolio.ts` turns an entry's `shape` into its scene.

## Troubleshooting

| Symptom                                         | Fix                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| "reaches 1.4 from the centre"                   | Make the part smaller, or move it towards the origin                        |
| "draws 24 primitives counting repeats"          | Lower a `repeat` count or remove parts                                      |
| "A part is one primitive, but this one has ..." | Split it into two parts                                                     |
| "An outline came out empty"                     | The SVG has nothing visible: check its `viewBox` and that shapes are filled |
| An SVG logo comes out as a plain square         | Its background is filled; use a version with a transparent background       |
| The shape looks like a blob                     | Parts are too thin or too close together; simplify                          |
