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

## Commands

| Command                         | What it does                                                             |
| ------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                   | Development server with hot reload                                       |
| `npm run build`                 | Static site in `dist/`                                                   |
| `npm run preview`               | Serve `dist/` locally                                                    |
| `npm run lint`                  | Prettier check plus `astro check` (types and templates)                  |
| `npm run format`                | Format every file with Prettier                                          |
| `npm run new -- project <repo>` | Scaffold a project, pre-filled from GitHub (`--no-repo` to skip)         |
| `npm run new -- work <slug>`    | Scaffold a case study                                                    |
| `npm run sync`                  | Pull GitHub, dev.to and Credly data (or name sources: `-- github devto`) |
| `npm run resume:pdf`            | Build, then render `/resume` to `public/Amandeep-Singh-Resume.pdf`       |
| `npm run refresh`               | `sync` then `resume:pdf`                                                 |

## Syncing data

`scripts/sync.ts` pulls third-party data into `src/data/synced/`:

| Source   | File          | Contents                                                                                                                           |
| -------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `github` | `github.json` | Profile stats, pinned repos, language mix, every public repo, merged PRs to repos with 100+ stars, contribution calendars per year |
| `devto`  | `devto.json`  | Published articles                                                                                                                 |
| `credly` | `credly.json` | Badges and the profile link                                                                                                        |

Sync is manual on purpose: nothing changes unless you ask, builds never depend on third-party APIs, and every change shows up as a reviewable diff.
A file is only rewritten when its data actually changed.

### Locally

```sh
npm run sync                # everything
npm run sync -- devto       # one source
npm run refresh             # sync, then regenerate the resume PDF
```

The GitHub token comes from the `GITHUB_TOKEN` (or `GH_TOKEN`) environment variable, or from your GitHub CLI login (`gh auth token`) when that is unset (`getGithubToken` in `scripts/github.ts`).
It is only used by the scripts and is never bundled into the site.
dev.to and Credly need no token.

### From GitHub

Actions, then **Sync content**, then **Run workflow** (`.github/workflows/sync.yml`).
Optionally list sources, space-separated; blank syncs everything.
The workflow syncs, regenerates the resume PDF, commits whatever changed as `chore(content): sync portfolio data`, and then deploys.

Run it after you publish a post, earn a certification, or change a repository you feature.

## Resume PDF

`scripts/resume-pdf.ts` builds the site, serves `dist/` with `astro preview`, prints `/resume` with Chrome as an A4 page, and writes the PDF to `public/` (for the next build) and `dist/` (for the current one).
The web resume and the PDF are the same page, so they cannot drift apart.

It uses your installed Google Chrome through playwright-core.
Set `PDF_BROWSER_CHANNEL` to use another channel, for example `chromium`.

Regenerate it whenever `src/data/profile.ts`, featured projects or certifications change.

## Deploying

Pushing to `master` runs `.github/workflows/static.yml`, which installs, builds and publishes `dist/` to GitHub Pages.
It needs no secrets.
It can also be run by hand from the Actions tab, and the sync workflow calls it after committing.

The site is served at `https://singhamandeep007.github.io/`, set as `site` in `astro.config.mjs`.

## Before committing

1. `npm run lint` passes.
2. `npm run build` succeeds (this also validates every content file and media path).
3. Changed pages look right at desktop and phone widths, in a dark and a light theme, with Animations on and off.
4. If resume content changed, `npm run resume:pdf` has been run.

## Security notes

- Never commit tokens or `.env` files.
  The site needs none at build time.
- The GitHub token used by `npm run sync` stays on your machine or in the Actions runner.
- v1 shipped a GitHub token inside its JavaScript bundle.
  That token must stay revoked, and the old `VITE_APP_GITHUB_TOKEN` repository secret should be deleted.

## Troubleshooting

| Symptom                                                | Fix                                                                          |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Build fails naming a content file and field            | Fix that field; the message says what was expected                           |
| Build fails with `lists "./x", but ... does not exist` | Add the media file next to `index.md`, or fix the path                       |
| `npm run sync` fails on GitHub                         | Run `gh auth login`, or set `GITHUB_TOKEN`                                   |
| `npm run resume:pdf` cannot find Chrome                | Install Google Chrome, or set `PDF_BROWSER_CHANNEL`                          |
| Hero looks static                                      | Animations are off (OS reduced motion); flip the switch in the palette panel |
| Dev server shows stale React errors                    | `npx astro dev stop`, delete `node_modules/.vite`, start again               |
