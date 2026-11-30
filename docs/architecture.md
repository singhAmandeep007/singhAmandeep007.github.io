# Architecture

How the site is put together: what renders where, how data flows into pages, and the conventions to keep.

## Principles

- **Static first.**
  Every page is plain HTML at first paint.
  JavaScript only adds motion and small interactions, and the page works without it.
- **One source of truth.**
  Content lives in `src/content/` and `src/data/`.
  Pages, the resume PDF, `llms.txt`, `resume.json`, JSON-LD and Open Graph images all read from it.
- **No third-party calls at build or run time.**
  GitHub, dev.to and Credly data is synced on demand into `src/data/synced/` and committed.
  No API tokens reach the browser, and there are no trackers.
- **Fast first.**
  All CSS is inlined, images are sized and lazy, and decorative scripts start only after the page has painted.
  `npm run audit` checks it ([Operations](operations.md#auditing-performance-and-quality)).
- **Motion is optional.**
  Every animation is gated on `html[data-motion="on"]`, which follows the visitor's reduced-motion setting until they flip the Animations switch.

## Stack

| Piece              | Choice                                                    |
| ------------------ | --------------------------------------------------------- |
| Framework          | Astro 7, static output, Node 22 (pinned in `.nvmrc`)      |
| Interactive island | React 19, only for the contributions calendar             |
| 3D scene           | Raw WebGL2 (`src/scripts/signal-field.ts`), no library    |
| Background         | tsparticles 4 (`src/scripts/particles.ts`)                |
| Fonts              | Archivo and JetBrains Mono, self-hosted via Fontsource    |
| Images             | `astro:assets` (responsive WebP for local media)          |
| OG images          | satori + resvg at build time                              |
| Resume PDF         | Chrome via playwright-core, from the built `/resume` page |
| Hosting            | GitHub Pages via GitHub Actions                           |

## Folder map

```text
src/
  content.config.ts      Schemas for the projects and work collections
  content/
    projects/<slug>/     index.md + media for each project
    work/<slug>/         index.md + media for each case study
    hero.md              The home page's shapes and the headline for each
  data/
    profile.ts           Identity, experience, education, skills
    groups.ts            Project groups and their headings
    themes.ts            Colour themes for the palette panel
    shapes.ts            Named 3D shapes, used by hero.md and by entries
    scene.ts             Tuning for the 3D scene: size, cursor follow, glass, contrast, sharpness, scroll
    site.ts              What the site shows: sections and pages on or off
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
  layouts/
    Base.astro           <html>, head, theme bootstrap, background, nav, footer
    Page.astro           Shared page header (kicker, title, lede)
    DetailLayout.astro   Project and case study pages
  components/            Sections and widgets (see below)
  scripts/
    signal-field.ts      WebGL scene: runtime, looks and theme colours
    signal-field.shaders.ts  WebGL scene: glyphs and GLSL
    silhouette.ts        Bakes SVG, logo and text outlines into distance textures
    scene.ts             Starts the scene on a page
    particles.ts         Particle background
  dev/
    shapes.astro         Shape playground, served at /dev/shapes in development only
  pages/                 Routes that always exist (see below)
  routes/                Pages that can be turned off in data/site.ts (see below)
  styles/global.css      Tokens, themes, base styles, scroll animations
scripts/
  sync.ts                Pull GitHub, dev.to and Credly data
  github.ts              GitHub GraphQL client and token lookup
  new.ts                 Scaffold a project or case study
  templates/             Templates used by new.ts
  resume-pdf.ts          Render /resume to public/Amandeep-Singh-Resume.pdf
  audit.ts               Lighthouse audit of the production build (npm run audit)
public/
  logos/                 Tech logo SVGs
  Amandeep-Singh-Resume.pdf
.github/workflows/
  static.yml             Build and deploy to GitHub Pages
  sync.yml               Manual sync, PDF, commit and deploy
docs/                    This documentation
```

## Routes

| Route                         | Source                             | Notes                                                                                  |
| ----------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------- |
| `/`                           | `src/pages/index.astro`            | Hero and contact; any area whose `home` switch is on in `src/data/site.ts`             |
| `/about`                      | `src/routes/about.astro`           | Story, facts, envelope resume, skills marquee                                          |
| `/github`                     | `src/routes/github.astro`          | Contributions calendar, profile, numbers, languages, pinned repos, merged upstream PRs |
| `/certifications`             | `src/routes/certifications.astro`  | Certifications from Credly                                                             |
| `/projects`                   | `src/routes/projects/index.astro`  | All projects by group, with a tag filter                                               |
| `/projects/<slug>`            | `src/routes/projects/[slug].astro` | One page per project folder, with its 3D shape if it has one                           |
| `/work`                       | `src/routes/work/index.astro`      | Case study list                                                                        |
| `/work/<slug>`                | `src/routes/work/[slug].astro`     | One page per case study folder, with its 3D shape if it has one                        |
| `/writing`                    | `src/routes/writing.astro`         | dev.to articles                                                                        |
| `/resume`                     | `src/routes/resume.astro`          | One-page resume that prints to A4                                                      |
| `/resume.json`                | `src/routes/resume.json.ts`        | JSON Resume format                                                                     |
| `/llms.txt`, `/llms-full.txt` | `src/pages/llms*.txt.ts`           | Plain-text summaries for AI tools                                                      |
| `/rss.xml`                    | `src/routes/rss.xml.ts`            | Articles feed                                                                          |
| `/robots.txt`                 | `src/pages/robots.txt.ts`          | Allows search and AI crawlers, points at the sitemap                                   |
| `/og/**.png`                  | `src/pages/og/[...route].png.ts`   | 1200x630 link previews for home, listing pages, projects and case studies              |
| `/sitemap-index.xml`          | `@astrojs/sitemap`                 | Generated                                                                              |

Pages that can be turned off (about, work, projects, GitHub, writing, certifications, resume and their feeds) live in `src/routes/`, not `src/pages/`.
`optionalPages` in `astro.config.mjs` adds each one only when it is on in `src/data/site.ts`, so a page that is off is never built, linked or listed in the sitemap.

## Data flow

```text
src/content/**/index.md ─┐
src/data/*.ts ───────────┼─> src/lib/portfolio.ts ─> pages, components
src/data/synced/*.json ──┘          │
                                    ├─> src/lib/llms.ts   ─> /llms.txt, /llms-full.txt
                                    ├─> src/lib/schema.ts ─> JSON-LD in every page head
                                    └─> resume.json, rss.xml, og images
```

`src/lib/portfolio.ts` is the only place that joins content with synced data:

- `getProjects()` merges each project file with its GitHub repo (stars, language, last push, code and demo links) and resolves its media.
- `resolveMedia()` turns `./file` media paths into optimised assets and fails the build when a file is missing.
- `resolveScene()` compiles an entry's `shape` into the scene for its page and fails the build when the shape is invalid.
- `getArticles()`, `getBadges()`, `getGithubShowcase()`, `getContributionCalendars()` and `getOpenSourceContributions()` shape the synced JSON for the page sections.

Content schemas in `src/content.config.ts` validate every field at build time.
A typo fails the build with the file and field named, so bad content never ships.

## Components

Each area's component is also used on the home page when that area's `home` switch is on.

| Component                         | Used on                    | What it does                                                               |
| --------------------------------- | -------------------------- | -------------------------------------------------------------------------- |
| `Nav.astro`                       | every page                 | Home and section links; collapses into a menu below 900px                  |
| `Hero.astro`                      | home                       | "Hi there!" intro, a headline per shape; starts the scene and morph cue    |
| `SceneAnchor.astro`               | detail pages               | Marks where the page's 3D shape sits and starts the scene there            |
| `About.astro` + `Envelope.astro`  | `/about`                   | Story, facts and the envelope resume (opens and closes)                    |
| `Marquee.astro`                   | `/about`                   | Two rows of skills scrolling in opposite directions                        |
| `WorkList.astro`                  | `/work`                    | Case study list                                                            |
| `ProjectRows.astro`               | `/projects`                | Alternating rows of media slider and project details                       |
| `MediaSlider.astro`               | project rows, detail pages | Browser-window slider; the coloured dot toggles fullscreen                 |
| `github/GithubActivity.astro`     | `/github`                  | Calendar, showcase and merged upstream PRs, part by part                   |
| `github/ContributionCalendar.tsx` | `/github`                  | React island: heatmap, forest, garden and skyline views with year playback |
| `github/GithubShowcase.astro`     | `/github`                  | Profile card, numbers, language mix and pinned repos                       |
| `ArticleCards.astro`              | `/writing`                 | dev.to article cards                                                       |
| `Credentials.astro`               | `/certifications`          | Certifications, each linking to its Credly badge                           |
| `ContactBand.astro`               | home, detail pages         | "Let's connect" call to action                                             |
| `ContactPanel.astro`              | every page                 | "Get in touch" panel: email (with Copy), LinkedIn, GitHub, in place        |
| `ThemePanel.astro`                | every page                 | Floating palette button: themes, 3D shape looks and Animations switch      |
| `Background.astro`                | every page                 | Hosts the particle background                                              |
| `RevealText.astro`                | various                    | Word-by-word reveal                                                        |

## 3D shapes

Shapes are data: a list of parts in `src/data/shapes.ts` or in an entry's frontmatter.
`compileScene` (`src/lib/shapes/compile.ts`) turns them into GLSL in page frontmatter, at build time, and the layout embeds the result as JSON.
In the browser only the runtime runs; the compiler and the schema never ship.
The one page that compiles in the browser is the shape playground (`src/dev/shapes.astro`), which `astro.config.mjs` adds as a route in development only.
[Shapes](shapes.md) has the details.

## Styling

`src/styles/global.css` holds the design tokens.
Each theme sets three inputs (`--signal`, `--bg`, `--text`) and everything else is derived with `color-mix`, so all themes stay consistent.
The `--color-*` variables keep the names the v1 calendar and envelope expect.

Type sizes use a fluid scale (`--step--1` to `--step-5`), and layout uses `--gutter`, `--section` and `--max`.
Components use scoped `<style>` blocks; `:global(...)` appears only where a style must reach slotted or injected markup.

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
- `resume.json` follows the JSON Resume schema.
- Every page carries schema.org JSON-LD: a `Person` and `WebSite` graph, plus `Article` nodes on detail pages.
- Every page has an Open Graph image, a canonical URL and an RSS link.

These are linked from the page head only.

## Conventions

- Never use the em dash character anywhere in the repo.
- Every exported function, type and module has a doc comment with an `@example`.
- Files over about 150 lines are grouped under section header comments.
- `npm run lint` (Prettier and `astro check`) must pass before committing.
- Commits follow Conventional Commits (`feat(projects): ...`, `fix(hero): ...`).
- UI changes are checked at desktop and phone widths, in a dark and a light theme, with Animations on and off.
