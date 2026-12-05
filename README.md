<h1 align="center">
  <a href="https://singhamandeep007.github.io/">Amandeep Singh</a>
</h1>
<p align="center">
  Portfolio of a full-stack engineer building AI agents and the web apps they run beside.<br />
  Astro, raw WebGL, tsparticles, no trackers. Hosted on GitHub Pages.
</p>
<p align="center">
  <a href="https://github.com/singhAmandeep007/singhAmandeep007.github.io/actions/workflows/static.yml">
    <img src="https://github.com/singhAmandeep007/singhAmandeep007.github.io/actions/workflows/static.yml/badge.svg" alt="Deploy status" />
  </a>
</p>

## What is in here

- A static Astro site that keeps v1's personality: "Hi there!", `<Amandeep Singh />`, the envelope resume, the drifting stars and tech logos, and the theme palette.
- A WebGL hero (`src/scripts/signal-field.ts`): a lit 3D object drawn through a hex grid of glyphs in three tones, with a reflection below it. A click morphs it through twelve shapes (the "A" mark, `</>`, a chart, a gear, agents, rising bars, a cube frame, a padlock, linked rings, a stack, a rocket, a speech bubble), and the headline changes with each one; both are set in `src/content/hero.md`. The light follows the cursor and glyphs twinkle and sparkle along its path. Four looks (Shine, Matte, Depth, Flat) are in the theme panel. On phones the shape sits on a stage under the headline and morphs on a tap.
- Shapes as data: a shape is a short list of parts (an SVG, a tech logo, text, or simple solids) in `src/data/shapes.ts` or in an entry's frontmatter, compiled to GLSL at build time. Each project's shape becomes the glyph art on its card. A dev-only playground at `/dev/shapes` previews a shape live and hands out a prompt so any LLM can write one.
- Fast on a phone: inlined CSS, optimised and lazy images, and the 3D scene starting only after the page has painted, with shaders compiled off the main thread. `npm run audit` runs Lighthouse on the production build. Tuning for the scene (size, cursor follow, glass, contrast, sharpness, scroll) is in `src/data/scene.ts`.
- Two pages: home (hero, work experience, projects, certifications and contact) and writing. `src/data/site.ts` holds the resume link; without one the resume section is left out.
- "Get in touch" opens a contact panel in place (email with Copy, LinkedIn, GitHub) instead of scrolling to the bottom of the page.
- v1's background (`src/scripts/particles.ts`): stars and tech logos drifting across every page, on tsparticles.
- Projects as a carousel of glass cards (`src/components/Projects.astro`): native scroll-snap with drag, swipe, arrows and keyboard, a tag filter driven by one registry (`src/data/tags.ts`), and glyph art drawn from each project's 3D shape (`npm run art`).
- Five colour themes, the looks of the 3D shape and an Animations switch in the floating palette button. Motion follows the visitor's reduced-motion setting until they flip the switch (`src/lib/motion.ts`).
- Every page is real HTML at first paint, plus machine-readable copies for search engines and AI tools (linked from the page head, not shown to visitors):
  - `/llms.txt` and `/llms-full.txt`.
  - schema.org JSON-LD (`Person`, `WebSite`) on every page.
  - `/rss.xml`, `/sitemap-index.xml`, a `robots.txt` that allows AI crawlers, and an Open Graph image per page.
- A private resume: `npm run resume:pdf` prints it to `.private/` (never committed or published); upload it and set `site.resume.url`.

## Run it

```sh
nvm use          # Node 22.23.2 from .nvmrc
npm install
npm run dev      # http://localhost:4321
npm run lint     # prettier + astro check
npm run build    # static output in dist/
```

## Add a project in one minute

```sh
npm run new -- project my-repo   # creates src/content/projects/my-repo/index.md, pre-filled from GitHub
```

Fill in the summary, tags and shape, run `npm run art -- my-repo` for the card art, then `npm run dev` to check.
The full guide is in [docs/content.md](docs/content.md).

## Documentation

| Guide                                      | Covers                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| [Managing content](docs/content.md)        | Projects, tags, card art, profile, rich text, resume, logos, themes, sync |
| [Architecture](docs/architecture.md)       | Folder map, routes, data flow, components, styling, conventions           |
| [Hero and motion](docs/hero-and-motion.md) | The WebGL scene, particle background, page animations, Animations switch  |
| [Shapes](docs/shapes.md)                   | Making 3D shapes: the format, the playground, LLM prompt, limits          |
| [Operations](docs/operations.md)           | Commands, syncing data, resume PDF, auditing, deploying, troubleshooting  |

## Deploy

Pushing to `master` builds and publishes the site to GitHub Pages (`.github/workflows/static.yml`).
To refresh GitHub, dev.to and Credly data, run **Sync content** from the Actions tab, or `npm run sync` locally.

## License

MIT
