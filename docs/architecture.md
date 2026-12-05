# Architecture

How the site is put together: what renders where, how data flows into pages, and the conventions to keep.

## Principles

- **Static first.**
  Every page is plain HTML at first paint.
  JavaScript only adds motion and small interactions, and the page works without it.
- **One source of truth.**
  Content lives in `src/content/` and `src/data/`.
  Pages, `llms.txt`, JSON-LD, Open Graph images and the private resume all read from it.
- **No third-party calls at build or run time.**
  GitHub, dev.to and Credly data is synced weekly (or on demand) into `src/data/synced/` and committed.
  No API tokens reach the browser, and there are no trackers.
- **Fast first.**
  All CSS is inlined, images are sized and lazy, and decorative scripts start only after the page has painted.
  `npm run audit` checks it ([Operations](operations.md#auditing-performance-and-quality)).
- **Motion is optional.**
  Every animation is gated on `html[data-motion="on"]`, which follows the visitor's reduced-motion setting until they flip the Animations switch.

## Stack

| Piece      | Choice                                                    |
| ---------- | --------------------------------------------------------- |
| Framework  | Astro 7, static output, Node 22 (pinned in `.nvmrc`)      |
| 3D scene   | Raw WebGL2 (`src/scripts/signal-field.ts`), no library    |
| Background | tsparticles 4 (`src/scripts/particles.ts`)                |
| Fonts      | Archivo and JetBrains Mono, self-hosted via Fontsource    |
| Card art   | Drawn from 3D shapes by Chrome, committed (`npm run art`) |
| OG images  | satori + resvg at build time                              |
| Resume PDF | Chrome via playwright-core, from a private build (local)  |
| Hosting    | GitHub Pages via GitHub Actions                           |

## Folder map

```text
src/
  content.config.ts      Schemas for the projects and hero collections
  content/
    projects/<slug>/     index.md, the shape's SVG and art.webp for each project
    hero.md              The home page's shapes and the headline for each
  data/
    profile.ts           Identity, experience, education, skills
    tags.ts              Every project tag, in filter order
    themes.ts            Colour themes for the palette panel
    shapes.ts            Named 3D shapes, used by hero.md and by entries
    scene.ts             Tuning for the 3D scene: size, cursor follow, glass, contrast, sharpness, scroll
    site.ts              The resume link
    techLogos.ts         Logo files, labels and spellings
    synced/              github.json, devto.json, credly.json (written by npm run sync)
  lib/
    portfolio.ts         Typed accessors over content and synced data
    schema.ts            schema.org JSON-LD builders
    llms.ts              llms.txt and llms-full.txt builder
    motion.ts            Animations on/off state
    settled.ts           Waits until the page has loaded and painted, for decorative scripts
    heroStyle.ts         Chosen look of the 3D shape (shine, matte, depth, flat)
    shapes/schema.ts     The shape format (Zod schema)
    shapes/compile.ts    Shapes to GLSL, at build time
    richText.ts          Inline Markdown in content strings: HTML for pages, plain text elsewhere
  layouts/
    Base.astro           <html>, head, theme bootstrap, background, nav, footer
    Page.astro           Shared page header (title, lede)
  components/            Sections and widgets (see below)
  scripts/
    signal-field.ts      WebGL scene: runtime, looks and theme colours
    signal-field.shaders.ts  WebGL scene: glyphs and GLSL
    silhouette.ts        Bakes SVG, logo and text outlines into distance textures
    scene.ts             Starts the scene on a page
    particles.ts         Particle background
  dev/
    shapes.astro         Shape playground, served at /dev/shapes in development only
    art.astro            One project's shape on its own, for scripts/art.ts (development only)
  pages/                 Routes (see below)
  styles/global.css      Tokens, themes, base styles, scroll animations
scripts/
  sync.ts                Pull GitHub, dev.to and Credly data
  github.ts              GitHub GraphQL client and token lookup
  new.ts                 Scaffold a project
  templates/             Templates used by new.ts
  resume-pdf.ts          Print the local /resume to .private/ (never committed)
  art.ts                 Draw each project's shape as card art (npm run art)
  audit.ts               Lighthouse audit of the production build (npm run audit)
public/
  logos/                 Tech logo SVGs
.github/workflows/
  static.yml             Build and deploy to GitHub Pages
  sync.yml               Weekly or manual sync, commit and deploy
docs/                    This documentation
```

## Routes

| Route                         | Source                           | Notes                                                                                   |
| ----------------------------- | -------------------------------- | --------------------------------------------------------------------------------------- |
| `/`                           | `src/pages/index.astro`          | Hero, work experience, projects, marquee, resume (with a link), certifications, contact |
| `/writing`                    | `src/pages/writing.astro`        | dev.to articles                                                                         |
| `/llms.txt`, `/llms-full.txt` | `src/pages/llms*.txt.ts`         | Plain-text summaries for AI tools                                                       |
| `/rss.xml`                    | `src/pages/rss.xml.ts`           | Articles feed                                                                           |
| `/robots.txt`                 | `src/pages/robots.txt.ts`        | Allows search and AI crawlers, points at the sitemap                                    |
| `/og/**.png`                  | `src/pages/og/[...route].png.ts` | 1200x630 link previews for home and writing                                             |
| `/sitemap-index.xml`          | `@astrojs/sitemap`               | Generated                                                                               |

v1 and v2 addresses redirect (`redirects` in `astro.config.mjs`): `/about` to the work section, `/projects` to the carousel, `/projects/<slug>` to that project's card, `/github` to the contact band.
The printable resume lives in `src/local/resume.astro` and is only ever served locally (`localResume` in `astro.config.mjs`).

## Data flow

```text
src/content/**/index.md ─┐
src/data/*.ts ───────────┼─> src/lib/portfolio.ts ─> pages, components
src/data/synced/*.json ──┘          │
                                    ├─> src/lib/llms.ts   ─> /llms.txt, /llms-full.txt
                                    ├─> src/lib/schema.ts ─> JSON-LD in every page head
                                    └─> rss.xml, og images
```

`src/lib/portfolio.ts` is the only place that joins content with synced data:

- `getProjects()` merges each project file with its GitHub repo (stars, last push, code and demo links) and its card art, and fails the build when the art is missing.
- `resolveScene()` compiles a project's `shape` into a scene, for the card art, and names the project when the shape is invalid.
- `getArticles()`, `getBadges()` and `getOpenSourceContributions()` shape the synced JSON for the pages and `llms.txt`.

Content schemas in `src/content.config.ts` validate every field at build time.
A typo fails the build with the file and field named, so bad content never ships.

## Components

| Component                             | Used on                     | What it does                                                            |
| ------------------------------------- | --------------------------- | ----------------------------------------------------------------------- |
| `Nav.astro`                           | every page                  | Name, section links and Writing; collapses into a menu below 900px      |
| `Hero.astro`                          | home                        | "Hi there!" intro, a headline per shape; starts the scene and morph cue |
| `Experience.astro`                    | home                        | Work timeline: title, one-line summary and stack for each role          |
| `Projects.astro`, `ProjectCard.astro` | home                        | Tag filter and the carousel of glass cards (see below)                  |
| `Marquee.astro`                       | home                        | Two rows of skills scrolling in opposite directions                     |
| `Resume.astro`, `Envelope.astro`      | home                        | The resume envelope, once `site.resume.url` is set                      |
| `Credentials.astro`                   | home                        | Certifications, each linking to its Credly badge                        |
| `ContactBand.astro`                   | home                        | "Let's connect" call to action                                          |
| `ArticleCards.astro`                  | `/writing`                  | dev.to article cards                                                    |
| `StackList.astro`                     | work section, project cards | A stack with logos; single-colour logos take the text colour            |
| `Email.astro`                         | contact band, footer, panel | An email address that wraps after its "@" on narrow screens             |
| `ContactPanel.astro`                  | every page                  | "Get in touch" panel: email (with Copy), LinkedIn, GitHub, in place     |
| `ThemePanel.astro`                    | every page                  | Floating palette button: themes, 3D shape looks and Animations switch   |
| `Background.astro`                    | every page                  | Hosts the particle background                                           |

### The projects carousel

`Projects.astro` is a native horizontal scroller with snap points, so touch, trackpads and browsers without JavaScript need nothing else.
Its script adds:

- Dragging with a mouse: snapping is off during a drag, and a release settles on the card it was heading for.
- Arrow buttons, and Left, Right, Home and End while the carousel has focus.
- The tag filter, which hides cards and announces how many are shown.
- The last card, "Earlier work", which reveals projects marked `earlier`.
  With a filter on, it counts only earlier projects that match.
- Links to a card (`/#project-<slug>`), which clear the filter and reveal earlier work when needed.

Cards are glass: a translucent pane with `backdrop-filter` over soft lights in the theme colour (`.stage::before`).
An ancestor with a mask, filter or opacity would cut the cards off from that backdrop, so none has one.
Cards dim towards the edges with a scroll-driven animation of their opacity only, because scaling a card would move its snap point.

### Card art

`npm run art` (`scripts/art.ts`) opens `/dev/art` in Chrome, which draws a project's shape with the site's own scene in three greys.
The script splits the greys into three masks, stacked in one `art.webp` next to the project's `index.md`.
The card fills each mask with one of the theme's tones (`--tone-shade`, `--tone-mid`, `--tone-high` in `global.css`), so one image suits every theme.

## 3D shapes

Shapes are data: a list of parts in `src/data/shapes.ts` or in an entry's frontmatter.
`compileScene` (`src/lib/shapes/compile.ts`) turns them into GLSL in page frontmatter, at build time, and the layout embeds the result as JSON.
In the browser only the runtime runs; the compiler and the schema never ship.
The one page that compiles in the browser is the shape playground (`src/dev/shapes.astro`), which `astro.config.mjs` adds as a route in development only.
[Shapes](shapes.md) has the details.

## Styling

`src/styles/global.css` holds the design tokens.
Each theme sets three inputs (`--signal`, `--bg`, `--text`) and everything else is derived with `color-mix`, so all themes stay consistent.
The `--glass-*` variables style the translucent panes, and `--color-primary-light-*` the envelope's paper.

Type sizes use a fluid scale (`--step--1` to `--step-5`), and layout uses `--gutter`, `--section` and `--max`.
Components use scoped `<style>` blocks; `:global(...)` appears only where a style must reach slotted or injected markup, or a child component's root (such as `StackList`).

## Theme and motion bootstrap

An inline script in the head of `src/layouts/Base.astro` runs before first paint.
It sets `data-theme`, `data-scheme` and `data-motion` on `<html>` from `localStorage` (keys in `STORAGE_KEYS`, `src/data/themes.ts`), so there is no flash of the wrong theme.

`src/lib/motion.ts` exposes `isMotionOn()`, `setMotion()` and `onMotionChange()`.
The hero, the particles and the CSS animations all listen to it, so the Animations switch takes effect immediately.

Scroll reveals and parallax use CSS scroll-driven animations (`animation-timeline: view()`), on `[data-reveal]` and `[data-parallax]` elements.
Browsers without support simply show the content in place.

## Machine-readable outputs

The site is built to be read by search engines and AI tools as well as people, without showing anything extra to visitors:

- `llms.txt` and `llms-full.txt` summarise the profile, work, projects and writing in Markdown.
- Every page carries schema.org JSON-LD: a `Person` and `WebSite` graph.
- Every page has an Open Graph image, a canonical URL and an RSS link.

These are linked from the page head only.

## Conventions

- Never use the em dash character anywhere in the repo.
- Every exported function, type and module has a doc comment with an `@example`.
- Files over about 150 lines are grouped under section header comments.
- `npm run lint` (Prettier and `astro check`) must pass before committing.
- Commits follow Conventional Commits (`feat(projects): ...`, `fix(hero): ...`).
- UI changes are checked at desktop and phone widths, in a dark and a light theme, with Animations on and off.
