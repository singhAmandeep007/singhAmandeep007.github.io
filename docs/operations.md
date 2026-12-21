# Operations

Running the site locally, syncing data, regenerating the resume PDF and deploying.

## Local setup

```sh
nvm use          # Node 22.23.2 from .nvmrc (Astro 7 needs 22.22 or newer)
npm install
npm run dev      # http://localhost:4321
```

Astro 7 runs `dev` and `preview` as background servers.
Stop them with `npx astro dev stop` or `npx astro preview stop`.

While `dev` is running, `http://localhost:4321/dev/shapes` is the shape playground: write a 3D shape and see it live.
It is not part of the built site.
See [Shapes](shapes.md).

## Commands

| Command                         | What it does                                                             |
| ------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                   | Development server with hot reload                                       |
| `npm run build`                 | Static site in `dist/`                                                   |
| `npm run preview`               | Serve `dist/` locally                                                    |
| `npm run lint`                  | Prettier check plus `astro check` (types and templates)                  |
| `npm run format`                | Format every file with Prettier                                          |
| `npm run new -- project <repo>` | Scaffold a project, pre-filled from GitHub (`--no-repo` to skip)         |
| `npm run sync`                  | Pull GitHub, dev.to and Credly data (or name sources: `-- github devto`) |
| `npm run resume:pdf`            | Private build, then print `/resume` to `.private/` (never committed)     |
| `npm run art`                   | Draw project card art (`-- <slug>` for one); needs Chrome                |
| `npm run audit`                 | Build, then run Lighthouse on key pages for phone and desktop            |

## Syncing data

`scripts/sync.ts` pulls third-party data into `src/data/synced/`:

| Source   | File          | Contents                                                                            |
| -------- | ------------- | ----------------------------------------------------------------------------------- |
| `github` | `github.json` | Every public repo (stars, homepage, last push), merged PRs to repos with 100+ stars |
| `devto`  | `devto.json`  | Published articles with reaction, comment and view counts                           |
| `credly` | `credly.json` | Badges and the profile link                                                         |

Sync runs weekly and on demand, never during a build: builds never depend on third-party APIs, and every change shows up as a commit you can review.
A file is only rewritten when its data actually changed.

### Locally

```sh
npm run sync                # everything
npm run sync -- devto       # one source
```

The GitHub token comes from the `GITHUB_TOKEN` (or `GH_TOKEN`) environment variable, or from your GitHub CLI login (`gh auth token`) when that is unset (`getGithubToken` in `scripts/github.ts`).
It is only used by the scripts and is never bundled into the site.
Credly needs no token.
dev.to needs one only for page views.

### Page views

dev.to gives view counts only to the article's author, through an API key.

1. Create a key on dev.to: Settings, then Extensions, then "DEV Community API Keys".
2. Save it as a repository secret, and paste it at the prompt:

   ```sh
   gh secret set DEVTO_API_KEY
   ```

3. Run **Sync content** from the Actions tab.

The key has no read-only mode: it can also publish and edit posts, so keep it only in the secret.
Only the sync step reads it, and the counts it fetches are committed to `devto.json`, so they are public.
Without the key, a sync keeps the view counts already saved.
If dev.to rejects the key, the run fails and commits nothing: create a new key and set the secret again.

### From GitHub

`.github/workflows/sync.yml` runs every Monday at 03:30 UTC (09:00 IST) on `master`.
It syncs everything, commits whatever changed as `chore(content): sync portfolio data`, and deploys; a week with no changes commits and deploys nothing.

To get a change live sooner, for example right after you publish a post: Actions, then **Sync content**, then **Run workflow**.
Optionally list sources, space-separated; blank syncs everything.
A manual run always deploys.

GitHub pauses scheduled workflows in a repository with no activity for 60 days; re-enable it from the Actions tab if that happens.

## Resume PDF

The resume is private ([Managing content: the resume](content.md#the-resume)).
`scripts/resume-pdf.ts` makes a private build that includes `/resume` (`RESUME_BUILD=1`) into `.private/resume-build`, serves it with `astro preview`, prints `/resume` with Chrome as an A4 page, and writes `.private/Amandeep-Singh-Resume.pdf`.
The published site never contains the page or the PDF.

It uses your installed Google Chrome through playwright-core.
Set `PDF_BROWSER_CHANNEL` to use another channel, for example `chromium`.

Regenerate it whenever `src/data/profile.ts`, its selected projects or certifications change, then upload it.

## Deploying

Pushing to `master` runs `.github/workflows/static.yml`, which installs, builds and publishes `dist/` to GitHub Pages.
It needs no secrets.
It can also be run by hand from the Actions tab, and the sync workflow calls it after committing.

The site is served at `https://singhamandeep007.github.io/`, set as `site` in `astro.config.mjs`.

## Auditing performance and quality

`scripts/audit.ts` runs Lighthouse against the production build, for a phone and a desktop, and prints one table plus every scored audit that did not pass.

```sh
npm run audit                                  # build, then audit the default pages
npm run audit -- /writing                      # one page
npm run audit -- --only mobile --no-build      # reuse dist/, phone only
npm run audit -- --hints                       # also list unscored advice ("insights")
npm run audit -- --min 95                      # fail below 95 in any category
npm run audit -- --url http://localhost:4321   # a server that is already running
```

Full HTML and JSON reports land in `reports/lighthouse/<date>_<time>/`, which is not committed.
Open the HTML file for Lighthouse's own report.

Notes:

- Audit the build, not the dev server.
  The dev server serves unminified code, Vite's client and Astro's toolbar, so its scores are much lower and say little about the live site.
- The phone run simulates a mid-range phone (four times slower CPU, slow 4G), so it is the one to watch.
- Scores move a few points between runs; compare trends, not single numbers.
- On macOS the audit gives Chrome the real GPU, so the 3D scene runs as visitors see it.

What keeps the scores high:

| Practice                                                                    | Where                                           |
| --------------------------------------------------------------------------- | ----------------------------------------------- |
| All CSS inlined into each page, so first paint needs no extra request       | `build.inlineStylesheets` in `astro.config.mjs` |
| Decorative scripts (scene, particles) start only after the page settles     | `whenSettled` in `src/lib/settled.ts`           |
| Shaders compile off the main thread                                         | `link` in `src/scripts/signal-field.ts`         |
| Card art is one small image per project, tinted by CSS                      | `scripts/art.ts`, `ProjectCard.astro`           |
| The first on-screen image loads eagerly with high priority; the rest lazily | `priority` on `ArticleCards`                    |
| dev.to covers come in four widths                                           | `ArticleCards.astro`                            |

## Before committing

1. `npm run lint` passes.
2. `npm run build` succeeds (this also validates every content file, and that each project has card art).
3. Changed pages look right at desktop and phone widths, in a dark and a light theme, with Animations on and off.
4. For changes that could affect loading (images, scripts, the scene), `npm run audit` scores stay at or above where they were.
5. If resume content changed, `npm run resume:pdf` has been run and the PDF uploaded.

## Security notes

- Never commit tokens or `.env` files.
  The site needs none at build time.
- The GitHub token used by `npm run sync` stays on your machine or in the Actions runner.
- v1 shipped a GitHub token inside its JavaScript bundle.
  That token must stay revoked, and the old `VITE_APP_GITHUB_TOKEN` repository secret should be deleted.

## Troubleshooting

| Symptom                                               | Fix                                                                          |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| Build fails naming a content file and field           | Fix that field; the message says what was expected                           |
| Build fails with `has no card art`                    | Run `npm run art -- <slug>` and commit `art.webp`                            |
| `npm run sync` fails on GitHub                        | Run `gh auth login`, or set `GITHUB_TOKEN`                                   |
| `npm run resume:pdf` or `npm run art` finds no Chrome | Install Google Chrome, or set `PDF_BROWSER_CHANNEL` or `ART_BROWSER_CHANNEL` |
| Hero looks static                                     | Animations are off (OS reduced motion); flip the switch in the palette panel |
| Dev server shows stale errors or old pages            | `npx astro dev stop`, delete `node_modules/.vite`, start again               |
| Dev server ignores a field just added to the schema   | `npx astro dev stop`, delete `.astro/data-store.json`, start again           |
| `npm run art` says `The shape in ... is not valid`    | Fix the shape; the message says what is wrong ([Shapes](shapes.md))          |
