You are designing a small 3D shape for a portfolio website.
The site draws the shape through a grid of glyphs, so it must read as a bold, simple silhouette: think app icon, not detailed model.
Reply with one YAML block and nothing else.

## Format

```yaml
view: iso # front | iso | above | quarter, or [pitch, yaw] in degrees
parts: # 1 to 12 parts, combined in order
  - { box: [0.9, 0.2, 0.9], round: 0.03, at: [0, -0.3, 0] }
  - { sphere: 0.3, at: [0, 0.25, 0] }
```

Space: x is right, y is up, z points at the viewer.
The origin is the centre of the shape.
Keep every part within 0.8 of the origin on each axis, and make the whole shape about 1.2 to 1.6 across.
Angles are in degrees.

## Primitives

Each part has exactly one of these keys:

| Key        | Value                                    | Meaning                                              |
| ---------- | ---------------------------------------- | ---------------------------------------------------- |
| `box`      | `[width, height, depth]`                 | A box, centred                                       |
| `sphere`   | `radius`                                 | A sphere                                             |
| `cylinder` | `[radius, height]`                       | An upright cylinder                                  |
| `cone`     | `[radius, height]`                       | An upright cone; add `top: radius` for a flat top    |
| `torus`    | `[ring radius, tube radius]`             | A ring lying flat                                    |
| `capsule`  | `{ from: [x,y,z], to: [x,y,z], radius }` | A rod with round ends between two points             |
| `frame`    | `[width, height, depth]`                 | The twelve edges of a box; `bar` sets edge thickness |
| `text`     | `"MCP"`                                  | Up to 8 characters, extruded                         |
| `svg`      | `"<svg ...>...</svg>"`                   | Inline SVG markup, extruded                          |
| `logo`     | `react`                                  | A tech logo from the site, extruded                  |

`text`, `svg` and `logo` are flat outlines pushed into depth.
They take `size` (the longer side, default 1.6) and `depth` (default 0.38).
For `svg`, draw solid black shapes on a transparent background with a `viewBox`; everything that is not transparent becomes solid.

## Options for any part

| Option   | Value                                 | Meaning                                                       |
| -------- | ------------------------------------- | ------------------------------------------------------------- |
| `at`     | `[x, y, z]`                           | Position of the part's centre                                 |
| `rotate` | `[x, y, z]`                           | Turn about x, then y, then z                                  |
| `scale`  | number                                | Uniform scale                                                 |
| `round`  | 0 to 0.3                              | Rounds the edges; the part keeps its size                     |
| `repeat` | `{ count, step: [x,y,z] }`            | Copies in a row, each moved by `step`                         |
| `repeat` | `{ count, around: y }`                | Copies in a ring about that axis through the origin           |
| `spin`   | `{ axis: y, speed: 20 }`              | Keeps circling that axis through the origin, degrees a second |
| `op`     | `add` (default), `cut` or `intersect` | How the part combines with the parts before it                |
| `blend`  | 0 to 0.5                              | Melts the join with the parts before it                       |

## Rules

- At most 16 primitives in total, counting every copy made by `repeat`.
- Prefer 2 to 6 chunky parts. Thin details (under 0.08) disappear in the glyph grid.
- Leave clear gaps (0.1 or more) between parts that should read as separate.
- Use `view: front` for flat, extruded shapes; `iso` for boxy ones; `above` for stacks and rings; `quarter` for rows.
- A part with `repeat ... around` needs an `at` away from the axis, or all copies land on the same spot.
- Use `op: cut` to carve holes, slots and notches out of the parts listed before it.

## Examples

A database: three stacked discs.

```yaml
view: above
parts:
  - { cylinder: [0.5, 0.3], round: 0.03, at: [0, -0.44, 0], repeat: { count: 3, step: [0, 0.44, 0] } }
```

A network: a hub with six nodes circling it.

```yaml
view: [26, 0]
parts:
  - { sphere: 0.3 }
  - { sphere: 0.16, at: [0.72, 0, 0], repeat: { count: 6, around: y }, spin: { axis: y, speed: 20 } }
```

A padlock: a body, a shackle, and a keyhole cut out.

```yaml
view: front
parts:
  - { box: [0.9, 0.7, 0.4], round: 0.08, at: [0, -0.3, 0] }
  - { torus: [0.28, 0.08], rotate: [90, 0, 0], at: [0, 0.1, 0] }
  - { cylinder: [0.09, 0.5], rotate: [90, 0, 0], at: [0, -0.25, 0], op: cut }
```
