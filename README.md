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

- A static Astro site that keeps v1's personality: "Hi there!", `<Amandeep Singh />`, the envelope resume, the drifting stars and tech logos, the theme palette, and media sliders on every project (the coloured window dot maximises to fullscreen and back).
- A WebGL hero (`src/scripts/signal-field.ts`): a lit 3D object drawn through a hex grid of glyphs in three tones, with a reflection below it. A click morphs it through twelve shapes (the "A" mark, `</>`, a chart, a gear, agents, rising bars, a cube frame, a padlock, linked rings, a stack, a rocket, a speech bubble), and the headline changes with each one; both are set in `src/content/hero.md`. The light follows the cursor and glyphs twinkle and sparkle along its path. Four looks (Shine, Matte, Depth, Flat) are in the theme panel. On phones the shape sits on a stage under the headline and morphs on a tap.
- Shapes as data: a shape is a short list of parts (an SVG, a tech logo, text, or simple solids) in `src/data/shapes.ts` or in an entry's frontmatter, compiled to GLSL at build time. Projects and case studies show their own shape beside the title. A dev-only playground at `/dev/shapes` previews a shape live and hands out a prompt so any LLM can write one.
- Fast on a phone: inlined CSS, optimised and lazy images, and the 3D scene starting only after the page has painted, with shaders compiled off the main thread. `npm run audit` runs Lighthouse on the production build. Tuning for the scene (size, cursor follow, glass, contrast, sharpness, scroll) is in `src/data/scene.ts`.
- A clean home page (the 3D hero and a contact band) with a page for each area: about (with certifications), work, projects, GitHub, writing and the resume. `src/data/site.ts` decides what is a page, what is a home section, and what is hidden; links, the sitemap and `llms.txt` follow.
- "Get in touch" opens a contact panel in place (email with Copy, LinkedIn, GitHub) instead of scrolling to the bottom of the page.
- v1's background (`src/scripts/particles.ts`): stars and tech logos drifting across every page, on tsparticles.
- v1's GitHub views: the contributions calendar with Heatmap, Forest, Garden and Skyline views and year playback (`src/components/github/ContributionCalendar.tsx`, a React island), and the showcase with stats, language mix and pinned repos.
- Five colour themes, the looks of the 3D shape and an Animations switch in the floating palette button. Motion follows the visitor's reduced-motion setting until they flip the switch (`src/lib/motion.ts`).
- Every page is real HTML at first paint, plus machine-readable copies for search engines and AI tools (linked from the page head, not shown to visitors):
  - `/llms.txt` and `/llms-full.txt`.
  - `/resume.json` in the [JSON Resume](https://jsonresume.org/schema) format.
  - schema.org JSON-LD (`Person`, `WebSite`, `Article`) on every page.
  - `/rss.xml`, `/sitemap-index.xml`, a `robots.txt` that allows AI crawlers, and an Open Graph image per page.
- A one-page resume at `/resume` that prints to A4; `npm run resume:pdf` renders it to `public/Amandeep-Singh-Resume.pdf`.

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

Fill in the summary and highlights, drop screenshots into the same folder and list them under `media`, set `featured: true` to show it on the home page, then `npm run dev` to check.
The full guide is in [docs/content.md](docs/content.md).

## Documentation

| Guide                                      | Covers                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| [Managing content](docs/content.md)        | Projects, case studies, media, profile, groups, logos, themes, synced data |
| [Architecture](docs/architecture.md)       | Folder map, routes, data flow, components, styling, conventions            |
| [Hero and motion](docs/hero-and-motion.md) | The WebGL scene, particle background, page animations, Animations switch   |
| [Shapes](docs/shapes.md)                   | Making 3D shapes: the format, the playground, LLM prompt, limits           |
| [Operations](docs/operations.md)           | Commands, syncing data, resume PDF, auditing, deploying, troubleshooting   |

## Deploy

Pushing to `master` builds and publishes the site to GitHub Pages (`.github/workflows/static.yml`).
To refresh GitHub, dev.to and Credly data, run **Sync content** from the Actions tab, or `npm run refresh` locally.

## License

MIT
